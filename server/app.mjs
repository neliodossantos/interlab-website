import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { createReadStream, mkdirSync, statSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { openDb } from './db.mjs';

const MINUTE = 60_000;
const SESSION_MS = 12 * 60 * MINUTE;
// Sem caracteres que se confundem em papel (0/O, 1/I/L).
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const IMAGE_NAME = /^[a-f0-9]{24}\.(jpg|png|webp)$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2',
};

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const fail = (status, message) => {
  throw new HttpError(status, message);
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

// Limite simples em memória, por janela de tempo.
function limiter(max, windowMs) {
  const hits = new Map();
  const current = (key) => {
    const now = Date.now();
    if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
    const entry = hits.get(key);
    return entry && entry.until > now ? entry : null;
  };
  return {
    blocked: (key) => (current(key)?.n ?? 0) >= max,
    hit(key) {
      const entry = current(key);
      if (entry) entry.n += 1;
      else hits.set(key, { n: 1, until: Date.now() + windowMs });
    },
  };
}

export function createApp({
  dataDir,
  dbPath = join(dataDir, 'votacao.db'),
  adminPassword = '',
  distDir = null,
  trustProxy = false,
  secure = false,
  votesPerIpHour = 300,
}) {
  const db = openDb(dbPath);
  const uploads = resolve(dataDir, 'imagens');
  mkdirSync(uploads, { recursive: true });
  const dist = distDir && resolve(distDir);

  const get = (key) => db.prepare('SELECT valor FROM definicoes WHERE chave = ?').get(key).valor;
  const set = (key, value) => db.prepare('UPDATE definicoes SET valor = ? WHERE chave = ?').run(String(value), key);
  const secret = get('segredo');
  const sign = (text) => createHmac('sha256', secret).update(text).digest('hex');
  const same = (a, b) => {
    const [x, y] = [a, b].map((v) => createHash('sha256').update(String(v)).digest());
    return timingSafeEqual(x, y);
  };
  const transaction = (fn) => {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  };

  const loginFails = limiter(10, 15 * MINUTE);
  const codeFails = limiter(100, 10 * MINUTE);
  const ipVotes = limiter(votesPerIpHour, 60 * MINUTE);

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
  const isAdmin = (req) => {
    const [kind, expires, pass] = (signed(cookiesOf(req).il_org) ?? '').split(':');
    // A sessão depende da palavra-passe: mudá-la termina as sessões abertas.
    return kind === 'org' && Number(expires) > Date.now() && Boolean(adminPassword) && same(pass, sign(`p:${adminPassword}`));
  };

  async function body(req, limit) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > limit) fail(413, 'O ficheiro é demasiado grande. O máximo é 6 MB.');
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

  const send = (res, status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(data));
  };

  /* ----------------------------- dados ----------------------------- */

  const full = (p) => ({
    id: p.id, slug: p.slug, nome: p.nome, equipa: p.equipa, resumo: p.resumo, descricao: p.descricao,
    membros: JSON.parse(p.membros), imagens: JSON.parse(p.imagens), publicado: Boolean(p.publicado),
  });
  const card = (p) => ({ slug: p.slug, nome: p.nome, equipa: p.equipa, resumo: p.resumo, capa: JSON.parse(p.imagens)[0] ?? null });
  const totalVotes = () => db.prepare('SELECT COUNT(*) n FROM votos').get().n;

  function winner() {
    if (get('estado') !== 'divulgada') return null;
    const p = db.prepare('SELECT p.*, (SELECT COUNT(*) FROM votos v WHERE v.projeto_id = p.id) votos FROM projetos p WHERE id = ?')
      .get(Number(get('vencedor')));
    return { ...card(p), votos: p.votos, total: totalVotes() };
  }

  // Estado visto por quem vota. Nunca inclui contagens antes da divulgação.
  function publicStatus(req) {
    const device = deviceOf(req);
    const mine = device && db.prepare(
      'SELECT p.slug, p.nome FROM votos v JOIN projetos p ON p.id = v.projeto_id WHERE v.dispositivo = ? ORDER BY v.id DESC LIMIT 1')
      .get(sign(`d:${device}`));
    return { estado: get('estado'), modo: get('modo'), meuVoto: mine ? { ...mine } : null, vencedor: winner() };
  }

  function adminStatus() {
    return {
      estado: get('estado'),
      modo: get('modo'),
      vencedor: Number(get('vencedor')) || null,
      total: totalVotes(),
      codigos: { ...db.prepare('SELECT COUNT(*) total, COALESCE(SUM(usado), 0) usados FROM codigos').get() },
      projetos: db.prepare(`SELECT p.*, COUNT(v.id) votos FROM projetos p LEFT JOIN votos v ON v.projeto_id = p.id
        GROUP BY p.id ORDER BY votos DESC, p.nome`).all().map((p) => ({ ...full(p), votos: p.votos })),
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

  function uniqueSlug(nome) {
    const base = slugify(nome);
    for (let i = 1; ; i += 1) {
      const slug = i === 1 ? base : `${base}-${i}`;
      if (!db.prepare('SELECT 1 FROM projetos WHERE slug = ?').get(slug)) return slug;
    }
  }

  /* ------------------------------ votar ----------------------------- */

  function vote(req, data) {
    if (get('estado') !== 'aberta') fail(409, 'A votação não está aberta.');
    const device = deviceOf(req);
    if (!device) fail(400, 'Não foi possível identificar o teu dispositivo. Ativa os cookies e recarrega a página.');
    const ip = ipOf(req);
    const deviceHash = sign(`d:${device}`);

    let voter = `d:${deviceHash}`;
    let code = null;
    if (get('modo') === 'codigo') {
      if (codeFails.blocked(ip)) fail(429, 'Demasiadas tentativas. Espera alguns minutos e tenta de novo.');
      code = String(data.codigo ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) fail(400, 'Escreve o teu código de votação.');
      voter = `c:${sign(`c:${code}`)}`;
    } else if (ipVotes.blocked(ip)) {
      fail(429, 'Há demasiados votos a partir desta rede. Tenta de novo mais tarde.');
    }

    const result = transaction(() => {
      // O estado é relido aqui para que nenhum voto entre depois do fecho.
      if (get('estado') !== 'aberta') fail(409, 'A votação não está aberta.');
      const project = db.prepare('SELECT id, slug, nome FROM projetos WHERE slug = ? AND publicado = 1').get(String(data.projeto ?? ''));
      if (!project) fail(404, 'Este projeto não está a votação.');
      if (code) {
        const row = db.prepare('SELECT usado FROM codigos WHERE codigo = ?').get(code);
        if (!row) {
          codeFails.hit(ip);
          fail(400, 'Este código não existe. Confirma os caracteres e tenta de novo.');
        }
        if (row.usado) fail(409, 'Este código já foi usado.');
        db.prepare('UPDATE codigos SET usado = 1 WHERE codigo = ?').run(code);
      }
      const done = db.prepare('INSERT OR IGNORE INTO votos (projeto_id, eleitor, dispositivo) VALUES (?, ?, ?)')
        .run(project.id, voter, deviceHash);
      if (!done.changes) fail(409, 'Já votaste a partir deste dispositivo.');
      return { slug: project.slug, nome: project.nome };
    });
    ipVotes.hit(ip);
    return result;
  }

  function changeState(data) {
    const from = get('estado');
    if (data.estado === 'aberta' && (from === 'breve' || from === 'fechada')) {
      if (db.prepare('SELECT COUNT(*) n FROM projetos WHERE publicado = 1').get().n < 2)
        fail(409, 'Publica pelo menos dois projetos antes de abrir a votação.');
      if (get('modo') === 'codigo' && !db.prepare('SELECT 1 FROM codigos WHERE usado = 0').get())
        fail(409, 'Gera os códigos de votação antes de abrir.');
      set('estado', 'aberta');
    } else if (data.estado === 'fechada' && (from === 'aberta' || from === 'divulgada')) {
      set('estado', 'fechada');
      set('vencedor', '');
    } else if (data.estado === 'divulgada' && from === 'fechada') {
      const ranking = db.prepare('SELECT projeto_id id, COUNT(*) votos FROM votos GROUP BY projeto_id ORDER BY votos DESC').all();
      if (!ranking.length) fail(409, 'Ainda não há votos.');
      const tied = ranking.filter((r) => r.votos === ranking[0].votos).map((r) => r.id);
      const chosen = tied.length === 1 ? tied[0] : Number(data.vencedor);
      if (!tied.includes(chosen)) fail(409, 'Há um empate. Escolhe um dos projetos empatados.');
      set('vencedor', chosen);
      set('estado', 'divulgada');
    } else fail(409, 'Esta mudança de estado não é possível.');
  }

  /* ------------------------------ rotas ----------------------------- */

  async function admin(req, res, route) {
    if (route === 'POST login') {
      if (!adminPassword) fail(503, 'O painel está desligado. Define ADMIN_PASSWORD no servidor.');
      const ip = ipOf(req);
      if (loginFails.blocked(ip)) fail(429, 'Demasiadas tentativas. Espera 15 minutos.');
      const { password } = await json(req);
      if (!same(password ?? '', adminPassword)) {
        loginFails.hit(ip);
        fail(401, 'Palavra-passe incorreta.');
      }
      const value = `org:${Date.now() + SESSION_MS}:${sign(`p:${adminPassword}`)}`;
      cookie(res, 'il_org', `${value}.${sign(value)}`, SESSION_MS / 1000, 'Strict');
      return send(res, 200, adminStatus());
    }
    if (!isAdmin(req)) fail(401, 'Inicia sessão para continuar.');
    if (route === 'POST logout') {
      cookie(res, 'il_org', '', 0, 'Strict');
      return send(res, 200, {});
    }
    if (route === 'GET estado') return send(res, 200, adminStatus());
    if (route === 'GET codigos.csv') {
      const rows = db.prepare('SELECT codigo, usado FROM codigos ORDER BY rowid').all();
      res.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'no-store',
        'Content-Disposition': 'attachment; filename="codigos-votacao.csv"',
      });
      return res.end(`codigo,usado\n${rows.map((r) => `${r.codigo.slice(0, 4)}-${r.codigo.slice(4)},${r.usado ? 'sim' : 'nao'}`).join('\n')}\n`);
    }
    if (route === 'POST imagens') {
      const data = await body(req, 6 * 1024 * 1024);
      const type = imageType(data);
      if (!type) fail(415, 'Usa uma imagem JPG, PNG ou WebP.');
      const ficheiro = `${randomBytes(12).toString('hex')}.${type}`;
      await writeFile(join(uploads, ficheiro), data);
      return send(res, 201, { ficheiro });
    }

    const [, method, id] = /^(PUT|DELETE) projetos\/(\d+)$/.exec(route) ?? [];
    const locked = () => get('estado') !== 'breve';
    if (route === 'POST projetos') {
      const p = parseProject(await json(req));
      if (p.publicado && locked()) fail(409, 'A votação já começou. Guarda este projeto como rascunho.');
      db.prepare(`INSERT INTO projetos (slug, nome, equipa, resumo, descricao, membros, imagens, publicado)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(uniqueSlug(p.nome), ...Object.values(p));
    } else if (method) {
      const old = db.prepare('SELECT * FROM projetos WHERE id = ?').get(Number(id));
      if (!old) fail(404, 'O projeto já não existe.');
      if (method === 'DELETE') {
        if (locked() && old.publicado) fail(409, 'Não podes apagar um projeto que está a votação.');
        db.prepare('DELETE FROM projetos WHERE id = ?').run(old.id);
      } else {
        const p = parseProject(await json(req));
        if (locked() && p.publicado !== old.publicado) fail(409, 'A lista de projetos a votação não muda depois de a votação começar.');
        db.prepare(`UPDATE projetos SET nome = ?, equipa = ?, resumo = ?, descricao = ?, membros = ?, imagens = ?, publicado = ?
          WHERE id = ?`).run(...Object.values(p), old.id);
      }
    } else if (route === 'POST estado') {
      const data = await json(req);
      transaction(() => changeState(data));
    } else if (route === 'POST modo') {
      const { modo } = await json(req);
      if (!['aberto', 'codigo'].includes(modo)) fail(400, 'Modo inválido.');
      if (locked()) fail(409, 'O modo só pode mudar antes de a votação começar.');
      set('modo', modo);
    } else if (route === 'POST codigos') {
      const n = Number((await json(req)).quantidade);
      if (!Number.isInteger(n) || n < 1 || n > 2000) fail(400, 'Indica um número entre 1 e 2000.');
      const insert = db.prepare('INSERT OR IGNORE INTO codigos (codigo) VALUES (?)');
      transaction(() => {
        for (let made = 0; made < n;) {
          made += Number(insert.run(Array.from({ length: 8 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')).changes);
        }
      });
    } else if (route === 'POST recomecar') {
      if ((await json(req)).confirmar !== 'APAGAR') fail(400, 'Escreve APAGAR para confirmar.');
      transaction(() => {
        db.exec('DELETE FROM votos; UPDATE codigos SET usado = 0');
        set('estado', 'breve');
        set('vencedor', '');
      });
    } else fail(404, 'Não encontrado.');
    return send(res, 200, adminStatus());
  }

  async function api(req, res, path) {
    const route = `${req.method} ${path}`;
    if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)
      fail(403, 'Pedido recusado.');
    if (path.startsWith('admin/')) return admin(req, res, `${req.method} ${path.slice(6)}`);
    if (route === 'GET votacao') {
      if (!deviceOf(req)) {
        const id = randomBytes(16).toString('hex');
        cookie(res, 'il_voto', `${id}.${sign(id)}`, 60 * 60 * 24 * 60, 'Lax');
      }
      return send(res, 200, {
        ...publicStatus(req),
        projetos: db.prepare('SELECT * FROM projetos WHERE publicado = 1 ORDER BY nome').all().map(card),
      });
    }
    const slug = /^GET projetos\/([a-z0-9-]+)$/.exec(route)?.[1];
    if (slug) {
      const p = db.prepare('SELECT * FROM projetos WHERE slug = ? AND publicado = 1').get(slug);
      if (!p) fail(404, 'Este projeto não existe ou ainda não foi publicado.');
      const { id, publicado, ...visible } = full(p);
      return send(res, 200, visible);
    }
    if (route === 'POST votos') return send(res, 201, { meuVoto: vote(req, await json(req)) });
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
        if (IMAGE_NAME.test(name) && file(req, res, join(uploads, name), 'public, max-age=31536000, immutable')) return undefined;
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
      return send(res, status, { erro: known ? error.message : 'Algo falhou no servidor. Tenta de novo.' });
    }
  };
  handler.close = () => db.close();
  return handler;
}
