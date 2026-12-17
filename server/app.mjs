import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { createAccounts } from './contas.mjs';
import { openDb } from './db.mjs';
import { fail, HttpError } from './erros.mjs';
import { createRecords } from './registos.mjs';

const MINUTE = 60_000;
// Sem caracteres que se confundem em papel (0/O, 1/I/L).
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const IMAGE_NAME = /^[a-f0-9]{24}\.(jpg|png|webp)$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

function imageType(buf) {
  if (buf.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

const slugify = (text) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'projeto';

export function createApp({
  dataDir = null,
  dbPath = dataDir && join(dataDir, 'votacao.db'),
  dbUrl = '',
  dbToken = '',
  adminPassword = '',
  distDir = null,
  trustProxy = false,
  secure = false,
  votesPerIpHour = 300,
}) {
  const configured = Boolean(dbUrl || dbPath);
  const dist = distDir && resolve(distDir);

  // A base de dados abre no primeiro pedido. Se falhar, o pedido seguinte tenta de novo.
  let db;
  let secret;
  let opening = null;
  const ready = () => {
    opening ??= (async () => {
      const opened = await openDb({ path: dbPath, url: dbUrl, token: dbToken });
      secret = (await opened.get("SELECT valor FROM definicoes WHERE chave = 'segredo'")).valor;
      db = opened;
    })().catch((error) => {
      opening = null;
      throw error;
    });
    return opening;
  };

  const settings = async () =>
    Object.fromEntries((await db.all("SELECT chave, valor FROM definicoes WHERE chave <> 'segredo'")).map((d) => [d.chave, d.valor]));
  const setIf = (key, value, from) => [
    "UPDATE definicoes SET valor = ? WHERE chave = ? AND EXISTS (SELECT 1 FROM definicoes WHERE chave = 'estado' AND valor = ?)",
    String(value), key, from,
  ];
  const sign = (text) => createHmac('sha256', secret).update(text).digest('hex');
  const same = (a, b) => {
    const [x, y] = [a, b].map((v) => createHash('sha256').update(String(v)).digest());
    return timingSafeEqual(x, y);
  };
  // Limites por janela de tempo, na base de dados: no Vercel há várias cópias do servidor.
  const limiter = (name, max, windowMs) => {
    const id = (key) => `${name}:${sign(`l:${key}`)}`;
    return {
      blocked: async (key) =>
        Boolean(await db.get('SELECT 1 FROM limites WHERE chave = ? AND ate > ? AND n >= ?', id(key), Date.now(), max)),
      hit: (key) => {
        const now = Date.now();
        return db.batch([
          ['DELETE FROM limites WHERE ate <= ?', now],
          ['INSERT INTO limites (chave, n, ate) VALUES (?, 1, ?) ON CONFLICT (chave) DO UPDATE SET n = n + 1', id(key), now + windowMs],
        ]);
      },
    };
  };
  const codeFails = limiter('codigo', 100, 10 * MINUTE);
  const ipVotes = limiter('votos', votesPerIpHour, 60 * MINUTE);
  const accounts = createAccounts({ database: () => db, masterKey: adminPassword, same, limiter });
  const records = createRecords({ database: () => db, limiter, imageName: IMAGE_NAME });

  /* ---------------------------- pedidos ---------------------------- */

  const ipOf = (req) =>
    (trustProxy && req.headers['x-forwarded-for']?.split(',').at(-1).trim()) || req.socket?.remoteAddress || '';

  const cookiesOf = (req) =>
    Object.fromEntries((req.headers.cookie ?? '').split(';').map((c) => c.trim().split('=')).filter((c) => c.length === 2));

  const cookie = (res, name, value, maxAge, sameSite) =>
    res.appendHeader('Set-Cookie',
      `${name}=${value}; Path=/; HttpOnly; SameSite=${sameSite}; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);

  const signed = (value) => {
    const i = value?.lastIndexOf('.') ?? -1;
    return i > 0 && same(value.slice(i + 1), sign(value.slice(0, i))) ? value.slice(0, i) : null;
  };

  const deviceOf = (req) => signed(cookiesOf(req).il_voto);
  const startSession = (res, token) => cookie(res, 'il_org', token, accounts.maxAge, 'Strict');

  async function body(req, limit) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) fail(413, 'O ficheiro é demasiado grande. O máximo é 4 MB.');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  async function json(req) {
    if (!req.headers['content-type']?.startsWith('application/json')) fail(415, 'Pedido inválido.');
    try {
      const data = JSON.parse((await body(req, 200_000)).toString());
      if (data && typeof data === 'object') return data;
    } catch (error) {
      if (error instanceof HttpError) throw error;
    }
    return fail(400, 'Pedido inválido.');
  }

  const send = (res, status, data, cache = 'no-store') => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache });
    res.end(JSON.stringify(data));
  };
  const sendCsv = (res, name, text) => {
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': `attachment; filename="${name}"`,
    });
    res.end(text);
  };

  /* ----------------------------- dados ----------------------------- */

  const full = (p) => ({
    id: p.id, slug: p.slug, nome: p.nome, equipa: p.equipa, resumo: p.resumo, descricao: p.descricao,
    membros: JSON.parse(p.membros), imagens: JSON.parse(p.imagens), publicado: Boolean(p.publicado),
  });
  const card = (p) => ({ slug: p.slug, nome: p.nome, equipa: p.equipa, resumo: p.resumo, capa: JSON.parse(p.imagens)[0] ?? null });
  const totalVotes = async () => (await db.get('SELECT COUNT(*) n FROM votos')).n;

  async function winner({ estado, vencedor }) {
    if (estado !== 'divulgada') return null;
    const [p, total] = await Promise.all([
      db.get('SELECT p.*, (SELECT COUNT(*) FROM votos v WHERE v.projeto_id = p.id) votos FROM projetos p WHERE id = ?', Number(vencedor)),
      totalVotes(),
    ]);
    return { ...card(p), votos: p.votos, total };
  }

  // Estado visto por quem vota. Nunca inclui contagens antes da divulgação.
  async function publicStatus(req) {
    const device = deviceOf(req);
    const [now, mine, projects] = await Promise.all([
      settings(),
      device && db.get(
        'SELECT p.slug, p.nome FROM votos v JOIN projetos p ON p.id = v.projeto_id WHERE v.dispositivo = ? ORDER BY v.id DESC LIMIT 1',
        sign(`d:${device}`)),
      db.all('SELECT * FROM projetos WHERE publicado = 1 ORDER BY nome'),
    ]);
    return {
      estado: now.estado, modo: now.modo, meuVoto: mine ? { ...mine } : null,
      vencedor: await winner(now), projetos: projects.map(card),
    };
  }

  async function adminStatus() {
    const [now, total, codes, projects] = await Promise.all([
      settings(),
      totalVotes(),
      db.get('SELECT COUNT(*) total, COALESCE(SUM(usado), 0) usados FROM codigos'),
      db.all(`SELECT p.*, COUNT(v.id) votos FROM projetos p LEFT JOIN votos v ON v.projeto_id = p.id
        GROUP BY p.id ORDER BY votos DESC, p.nome`),
    ]);
    return {
      estado: now.estado,
      modo: now.modo,
      vencedor: Number(now.vencedor) || null,
      total,
      codigos: { ...codes },
      projetos: projects.map((p) => ({ ...full(p), votos: p.votos })),
    };
  }

  function parseProject(data) {
    const text = (key, max, message) => {
      const value = typeof data[key] === 'string' ? data[key].trim() : '';
      if (!value) fail(400, message);
      if (value.length > max) fail(400, `O campo "${key}" tem mais de ${max} caracteres.`);
      return value;
    };
    const membros = (Array.isArray(data.membros) ? data.membros : [])
      .map((m) => ({ nome: String(m?.nome ?? '').trim().slice(0, 80), curso: String(m?.curso ?? '').trim().slice(0, 80) }))
      .filter((m) => m.nome);
    if (membros.length < 1 || membros.length > 8) fail(400, 'Indica entre 1 e 8 membros da equipa.');
    const imagens = (Array.isArray(data.imagens) ? data.imagens : []).slice(0, 8)
      .map((i) => ({ ficheiro: String(i?.ficheiro ?? ''), legenda: String(i?.legenda ?? '').trim().slice(0, 140) }));
    if (imagens.some((i) => !IMAGE_NAME.test(i.ficheiro))) fail(400, 'Há uma imagem inválida.');
    return {
      nome: text('nome', 80, 'Escreve o nome do projeto.'),
      equipa: text('equipa', 80, 'Escreve o nome da equipa.'),
      resumo: text('resumo', 180, 'Escreve um resumo curto.'),
      descricao: text('descricao', 6000, 'Escreve a descrição do projeto.'),
      membros: JSON.stringify(membros),
      imagens: JSON.stringify(imagens),
      publicado: data.publicado ? 1 : 0,
    };
  }

  async function uniqueSlug(nome) {
    const base = slugify(nome);
    for (let i = 1; ; i += 1) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!(await db.get('SELECT 1 FROM projetos WHERE slug = ?', slug))) return slug;
    }
  }

  /* ------------------------------ votar ----------------------------- */

  async function vote(req, data) {
    const { estado, modo } = await settings();
    if (estado !== 'aberta') fail(409, 'A votação não está aberta.');
    const device = deviceOf(req);
    if (!device) fail(400, 'Não foi possível identificar o teu dispositivo. Ativa os cookies e recarrega a página.');
    const ip = ipOf(req);
    const deviceHash = sign(`d:${device}`);

    let voter = `d:${deviceHash}`;
    let code = null;
    if (modo === 'codigo') {
      if (await codeFails.blocked(ip)) fail(429, 'Demasiadas tentativas. Espera alguns minutos e tenta de novo.');
      code = String(data.codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) fail(400, 'Escreve o teu código de votação.');
      voter = `c:${sign(`c:${code}`)}`;
    } else if (await ipVotes.blocked(ip)) {
      fail(429, 'Há demasiados votos a partir desta rede. Tenta de novo mais tarde.');
    }

    const project = await db.get('SELECT id, slug, nome FROM projetos WHERE slug = ? AND publicado = 1', String(data.projeto ?? ''));
    if (!project) fail(404, 'Este projeto não está a votação.');
    if (code) {
      const row = await db.get('SELECT usado FROM codigos WHERE codigo = ?', code);
      if (!row) {
        await codeFails.hit(ip);
        fail(400, 'Este código não existe. Confirma os caracteres e tenta de novo.');
      }
      if (row.usado) fail(409, 'Este código já foi usado.');
    }

    // O estado é confirmado na própria gravação, para que nenhum voto entre depois do fecho.
    const statements = [[
      `INSERT OR IGNORE INTO votos (projeto_id, eleitor, dispositivo)
        SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM definicoes WHERE chave = 'estado' AND valor = 'aberta')`,
      project.id, voter, deviceHash,
    ]];
    if (code) statements.push(['UPDATE codigos SET usado = 1 WHERE codigo = ? AND EXISTS (SELECT 1 FROM votos WHERE eleitor = ?)', code, voter]);
    const [added] = await db.batch(statements);
    if (!added) {
      if ((await settings()).estado !== 'aberta') fail(409, 'A votação não está aberta.');
      fail(409, code ? 'Este código já foi usado.' : 'Já votaste a partir deste dispositivo.');
    }
    if (!code) await ipVotes.hit(ip);
    return { slug: project.slug, nome: project.nome };
  }

  async function changeState(data) {
    const { estado: from, modo } = await settings();
    const changes = [];
    if (data.estado === 'aberta' && (from === 'breve' || from === 'fechada')) {
      if ((await db.get('SELECT COUNT(*) n FROM projetos WHERE publicado = 1')).n < 2)
        fail(409, 'Publica pelo menos dois projetos antes de abrir a votação.');
      if (modo === 'codigo' && !(await db.get('SELECT 1 FROM codigos WHERE usado = 0')))
        fail(409, 'Gera os códigos de votação antes de abrir.');
    } else if (data.estado === 'fechada' && (from === 'aberta' || from === 'divulgada')) {
      changes.push(setIf('vencedor', '', from));
    } else if (data.estado === 'divulgada' && from === 'fechada') {
      const ranking = await db.all('SELECT projeto_id id, COUNT(*) votos FROM votos GROUP BY projeto_id ORDER BY votos DESC');
      if (!ranking.length) fail(409, 'Ainda não há votos.');
      const tied = ranking.filter((r) => r.votos === ranking[0].votos).map((r) => r.id);
      const chosen = tied.length === 1 ? tied[0] : Number(data.vencedor);
      if (!tied.includes(chosen)) fail(409, 'Há um empate. Escolhe um dos projetos empatados.');
      changes.push(setIf('vencedor', chosen, from));
    } else fail(409, 'Esta mudança de estado não é possível.');
    // Só grava se o estado ainda for o que foi lido acima.
    const done = await db.batch([...changes, setIf('estado', data.estado, from)]);
    if (!done.at(-1)) fail(409, 'O estado mudou entretanto. Recarrega o painel.');
  }

  /* ------------------------------ rotas ----------------------------- */

  async function admin(req, res, route) {
    const enter = async (start) => {
      startSession(res, await start(await json(req), ipOf(req)));
      return send(res, 200, await adminStatus());
    };
    if (route === 'POST login') return enter(accounts.login);
    if (route === 'POST conta') return enter(accounts.claim);
    const token = cookiesOf(req).il_org;
    const me = await accounts.current(token);
    if (!me) fail(401, 'Inicia sessão para continuar.');
    if (route === 'POST logout') {
      await accounts.logout(token);
      cookie(res, 'il_org', '', 0, 'Strict');
      return send(res, 200, {});
    }

    const [, action, list, rowId] = /^(GET|POST|PUT|DELETE) (organizadores|inscricoes|parceiros|pedidos)(?:\/(\d+))?$/.exec(route) ?? [];
    if (list) {
      const key = rowId && Number(rowId);
      const on = (verb, needsId) => action === verb && Boolean(key) === needsId;
      if (list === 'organizadores') {
        if (on('POST', false)) await accounts.add(await json(req));
        else if (on('DELETE', true)) await accounts.remove(key, me);
        else if (!on('GET', false)) fail(404, 'Não encontrado.');
        return send(res, 200, { eu: me, organizadores: await accounts.list() });
      }
      if (list === 'inscricoes') {
        if (on('DELETE', true)) await records.removeRegistration(key);
        else if (!on('GET', false)) fail(404, 'Não encontrado.');
        return send(res, 200, { inscricoes: await records.registrations() });
      }
      if (list === 'pedidos' && on('DELETE', true)) await records.removeRequest(key);
      else if (list === 'parceiros' && on('POST', false)) await records.addPartner(await json(req));
      else if (list === 'parceiros' && on('PUT', true)) await records.editPartner(key, await json(req));
      else if (list === 'parceiros' && on('DELETE', true)) await records.removePartner(key);
      else if (list !== 'parceiros' || !on('GET', false)) fail(404, 'Não encontrado.');
      return send(res, 200, await records.partners());
    }
    if (route === 'POST palavra-passe') {
      startSession(res, await accounts.changePassword(await json(req), me, ipOf(req)));
      return send(res, 200, {});
    }
    if (route === 'GET inscricoes.csv') return sendCsv(res, 'inscricoes.csv', await records.csv());
    if (route === 'GET estado') return send(res, 200, await adminStatus());
    if (route === 'GET codigos.csv') {
      const rows = await db.all('SELECT codigo, usado FROM codigos ORDER BY rowid');
      return sendCsv(res, 'codigos-votacao.csv',
        `codigo,usado\n${rows.map((r) => `${r.codigo.slice(0, 4)}-${r.codigo.slice(4)},${r.usado ? 'sim' : 'nao'}`).join('\n')}\n`);
    }
    if (route === 'POST imagens') {
      const data = await body(req, 4 * 1024 * 1024);
      const type = imageType(data);
      if (!type) fail(415, 'Usa uma imagem JPG, PNG ou WebP.');
      const ficheiro = `${randomBytes(12).toString('hex')}.${type}`;
      await db.run('INSERT INTO imagens (nome, dados) VALUES (?, ?)', ficheiro, data);
      return send(res, 201, { ficheiro });
    }

    const [, method, id] = /^(PUT|DELETE) projetos\/(\d+)$/.exec(route) ?? [];
    const locked = async () => (await settings()).estado !== 'breve';
    if (route === 'POST projetos') {
      const p = parseProject(await json(req));
      if (p.publicado && await locked()) fail(409, 'A votação já começou. Guarda este projeto como rascunho.');
      await db.run(`INSERT INTO projetos (slug, nome, equipa, resumo, descricao, membros, imagens, publicado)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, await uniqueSlug(p.nome), ...Object.values(p));
    } else if (method) {
      const old = await db.get('SELECT * FROM projetos WHERE id = ?', Number(id));
      if (!old) fail(404, 'O projeto já não existe.');
      if (method === 'DELETE') {
        if (await locked() && old.publicado) fail(409, 'Não podes apagar um projeto que está a votação.');
        await db.run('DELETE FROM projetos WHERE id = ?', old.id);
      } else {
        const p = parseProject(await json(req));
        if (await locked() && p.publicado !== old.publicado) fail(409, 'A lista de projetos a votação não muda depois de a votação começar.');
        await db.run(`UPDATE projetos SET nome = ?, equipa = ?, resumo = ?, descricao = ?, membros = ?, imagens = ?, publicado = ?
          WHERE id = ?`, ...Object.values(p), old.id);
      }
    } else if (route === 'POST estado') {
      await changeState(await json(req));
    } else if (route === 'POST modo') {
      const { modo } = await json(req);
      if (!['aberto', 'codigo'].includes(modo)) fail(400, 'Modo inválido.');
      if (await locked()) fail(409, 'O modo só pode mudar antes de a votação começar.');
      await db.batch([setIf('modo', modo, 'breve')]);
    } else if (route === 'POST codigos') {
      const n = Number((await json(req)).quantidade);
      if (!Number.isInteger(n) || n < 1 || n > 2000) fail(400, 'Indica um número entre 1 e 2000.');
      const code = () => Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');
      for (let made = 0; made < n;) {
        made += await db.run('INSERT OR IGNORE INTO codigos (codigo) SELECT value FROM json_each(?)',
          JSON.stringify(Array.from({ length: n - made }, code)));
      }
    } else if (route === 'POST recomecar') {
      if ((await json(req)).confirmar !== 'APAGAR') fail(400, 'Escreve APAGAR para confirmar.');
      await db.batch([
        ['DELETE FROM votos'],
        ['UPDATE codigos SET usado = 0'],
        ["UPDATE definicoes SET valor = 'breve' WHERE chave = 'estado'"],
        ["UPDATE definicoes SET valor = '' WHERE chave = 'vencedor'"],
      ]);
    } else fail(404, 'Não encontrado.');
    return send(res, 200, await adminStatus());
  }

  async function api(req, res, path) {
    const route = `${req.method} ${path}`;
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
      fail(403, 'Pedido recusado.');
    if (!configured) {
      // Site publicado sem base de dados: a página mostra "em breve" em vez de um erro.
      if (route === 'GET votacao') return send(res, 200, { estado: 'breve', modo: 'aberto', meuVoto: null, vencedor: null, projetos: [] });
      if (route === 'GET parceiros') return send(res, 200, { parceiros: [] });
      if (route === 'POST inscricoes' || route === 'POST parcerias')
        fail(503, 'Ainda não estamos a receber pedidos pelo site. Fala connosco no Instagram.');
      console.error('Falta TURSO_DATABASE_URL. Vê "Alojamento" no README.');
      fail(503, 'O painel não está disponível. Fala com quem gere o site.');
    }
    await ready();
    if (path.startsWith('admin/')) return admin(req, res, `${req.method} ${path.slice(6)}`);
    if (route === 'GET votacao') {
      if (!deviceOf(req)) {
        const id = randomBytes(16).toString('hex');
        cookie(res, 'il_voto', `${id}.${sign(id)}`, 60 * 60 * 24 * 60, 'Lax');
      }
      return send(res, 200, await publicStatus(req));
    }
    const slug = /^GET projetos\/([a-z0-9-]+)$/.exec(route)?.[1];
    if (slug) {
      const p = await db.get('SELECT * FROM projetos WHERE slug = ? AND publicado = 1', slug);
      if (!p) fail(404, 'Este projeto não existe ou ainda não foi publicado.');
      const { id, publicado, ...visible } = full(p);
      return send(res, 200, visible);
    }
    if (route === 'GET parceiros') {
      // Um minuto na rede do Vercel: a página inicial não vai à base de dados em cada visita.
      return send(res, 200, { parceiros: await records.publicPartners() }, 'public, max-age=0, s-maxage=60');
    }
    if (route === 'POST inscricoes') return send(res, 201, await records.register(await json(req), ipOf(req)));
    if (route === 'POST parcerias') {
      await records.requestPartnership(await json(req), ipOf(req));
      return send(res, 201, {});
    }
    if (route === 'POST votos') return send(res, 201, { meuVoto: await vote(req, await json(req)) });
    return fail(404, 'Não encontrado.');
  }

  function file(req, res, path, cache) {
    let info;
    try {
      info = statSync(path);
    } catch {
      return false;
    }
    if (!info.isFile()) return false;
    res.writeHead(200, {
      'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream',
      'Content-Length': info.size,
      'Cache-Control': cache,
    });
    if (req.method === 'HEAD') res.end();
    else createReadStream(path).pipe(res);
    return true;
  }

  const handler = async (req, res, next) => {
    try {
      const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      const isApi = path.startsWith('/api/');
      const isImage = path.startsWith('/imagens/');
      if (!isApi && !isImage && !dist) return next ? next() : fail(404, 'Não encontrado.');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      if (isApi) return await api(req, res, path.slice(5));
      if (!['GET', 'HEAD'].includes(req.method)) fail(405, 'Método não permitido.');
      if (isImage) {
        const name = path.slice(9);
        if (configured && IMAGE_NAME.test(name)) {
          await ready();
          const image = await db.get('SELECT dados FROM imagens WHERE nome = ?', name);
          if (image) {
            // "s-maxage" guarda a imagem na rede do Vercel, sem voltar à base de dados.
            res.writeHead(200, {
              'Content-Type': TYPES[extname(name)], 'Content-Length': image.dados.length,
              'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
            });
            return res.end(req.method === 'HEAD' ? undefined : image.dados);
          }
        }
        return fail(404, 'Não encontrado.');
      }
      const target = resolve(dist, `.${path}`);
      const hashed = /^\/assets\/index-|^\/assets\/.+-[\w-]{8}\.(js|css)$/.test(path);
      if (target.startsWith(dist + sep) && file(req, res, target, hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=3600'))
        return undefined;
      if (extname(path)) fail(404, 'Não encontrado.');
      if (!file(req, res, join(dist, 'index.html'), 'no-cache')) fail(503, 'Falta compilar o site: corre "npm run build".');
      return undefined;
    } catch (error) {
      const known = error instanceof HttpError || error instanceof URIError;
      if (!known) console.error(error);
      if (res.headersSent) return res.destroy();
      const status = error.status ?? (known ? 400 : 500);
      return send(res, status, { erro: known ? error.message : 'Algo falhou no servidor. Tenta de novo.', campo: error.campo });
    }
  };
  handler.close = () => db?.close();
  return handler;
}
