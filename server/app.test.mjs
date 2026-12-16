import nodeTest from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createApp } from './app.mjs';
import { openDb } from './db.mjs';

const PASSWORD = 'palavra-de-teste';

// Imita a API HTTP do Turso (/v2/pipeline), com os passos e condições que server/db.mjs usa.
async function fakeTurso(t) {
  const db = new DatabaseSync(':memory:');
  const from = (a) => ({ null: () => null, integer: () => Number(a.value), text: () => a.value, float: () => a.value, blob: () => Buffer.from(a.base64, 'base64') })[a.type]();
  const to = (v) => {
    if (v === null) return { type: 'null' };
    if (typeof v === 'number') return { type: 'integer', value: String(v) };
    return v instanceof Uint8Array ? { type: 'blob', base64: Buffer.from(v).toString('base64') } : { type: 'text', value: v };
  };
  const server = createServer(async (req, res) => {
    let text = '';
    for await (const chunk of req) text += chunk;
    assert.equal(req.url, '/v2/pipeline');
    assert.equal(req.headers.authorization, 'Bearer chave');
    const { steps } = JSON.parse(text).requests[0].batch;
    const results = [];
    const errors = [];
    const holds = (c) => {
      if (!c) return true;
      if (c.type === 'ok') return Boolean(results[c.step]);
      return c.type === 'not' ? !holds(c.cond) : c.conds.every(holds);
    };
    steps.forEach(({ stmt, condition }, i) => {
      results[i] = null;
      errors[i] = null;
      if (!holds(condition)) return;
      try {
        const statement = db.prepare(stmt.sql);
        const args = (stmt.args ?? []).map(from);
        const cols = statement.columns().map((c) => ({ name: c.name }));
        const rows = cols.length ? statement.all(...args) : [];
        const changes = cols.length ? 0 : Number(statement.run(...args).changes);
        results[i] = { cols, rows: rows.map((r) => cols.map((c) => to(r[c.name]))), affected_row_count: changes };
      } catch (error) {
        errors[i] = { message: error.message, code: 'SQLITE_ERROR' };
      }
    });
    const result = { step_results: results, step_errors: errors };
    res.end(JSON.stringify({ results: [{ type: 'ok', response: { type: 'batch', result } }, { type: 'ok', response: { type: 'close' } }] }));
  });
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); db.close(); });
  return { dbUrl: `http://localhost:${server.address().port}`, dbToken: 'chave' };
}

// Cada teste corre duas vezes: com o ficheiro SQLite e com a API do Turso.
let remote = false;
const test = (name, fn) => {
  for (const mode of [false, true]) nodeTest(`${name} [${mode ? 'Turso' : 'SQLite'}]`, (t) => { remote = mode; return fn(t); });
};

async function setup(t, options = {}) {
  const app = createApp({ ...(remote ? await fakeTurso(t) : { dbPath: ':memory:' }), adminPassword: PASSWORD, ...options });
  const server = createServer(app);
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); app.close(); });
  const base = `http://localhost:${server.address().port}`;
  const client = () => {
    const jar = new Map();
    return async (method, path, data, headers = {}) => {
      const res = await fetch(`${base}/api/${path}`, {
        method,
        headers: { cookie: [...jar].map((c) => c.join('=')).join('; '), ...(data ? { 'content-type': 'application/json' } : {}), ...headers },
        body: data instanceof Buffer ? data : data && JSON.stringify(data),
      });
      for (const c of res.headers.getSetCookie()) { const [k, v] = c.split(';')[0].split('='); jar.set(k, v); }
      const text = await res.text();
      let body = text;
      try { body = JSON.parse(text); } catch { /* csv */ }
      return { status: res.status, body };
    };
  };
  const org = client();
  await org('POST', 'admin/login', { password: PASSWORD });
  const add = (nome, publicado = true) => org('POST', 'admin/projetos', {
    nome, equipa: `Equipa ${nome}`, resumo: 'Resumo', descricao: 'Descrição', membros: [{ nome: 'Pessoa', curso: 'Curso' }], imagens: [], publicado,
  });
  const voter = async () => { const c = client(); await c('GET', 'votacao'); return c; };
  return { base, client, org, add, voter };
}

test('um voto por dispositivo, e só com a votação aberta', async (t) => {
  const { org, add, voter } = await setup(t);
  await add('Água Viva'); await add('Beta');
  const ana = await voter();
  assert.equal((await ana('POST', 'votos', { projeto: 'agua-viva' })).status, 409);
  assert.equal((await org('POST', 'admin/estado', { estado: 'aberta' })).status, 200);
  const twice = await Promise.all([ana('POST', 'votos', { projeto: 'agua-viva' }), ana('POST', 'votos', { projeto: 'beta' })]);
  assert.deepEqual(twice.map((r) => r.status).sort(), [201, 409]);
  assert.equal((await ana('GET', 'votacao')).body.meuVoto !== null, true);
  await org('POST', 'admin/estado', { estado: 'fechada' });
  assert.equal((await (await voter())('POST', 'votos', { projeto: 'beta' })).status, 409);
  assert.equal((await org('GET', 'admin/estado')).body.total, 1);
});

test('voto sem cookie assinado é recusado', async (t) => {
  const { org, add, client } = await setup(t);
  await add('A'); await add('B'); await org('POST', 'admin/estado', { estado: 'aberta' });
  assert.equal((await client()('POST', 'votos', { projeto: 'a' })).status, 400);
  assert.equal((await client()('POST', 'votos', { projeto: 'a' }, { cookie: 'il_voto=abc.def' })).status, 400);
});

test('contagens ficam privadas até à divulgação, e o vencedor é o mais votado', async (t) => {
  const { org, add, voter } = await setup(t);
  await add('A'); await add('B'); await org('POST', 'admin/estado', { estado: 'aberta' });
  for (const p of ['a', 'b', 'b']) await (await voter())('POST', 'votos', { projeto: p });
  const v = await voter();
  const before = (await v('GET', 'votacao')).body;
  assert.equal(before.vencedor, null);
  assert.doesNotMatch(JSON.stringify(before), /votos|total/);
  assert.equal((await org('POST', 'admin/estado', { estado: 'divulgada' })).status, 409);
  await org('POST', 'admin/estado', { estado: 'fechada' });
  await org('POST', 'admin/estado', { estado: 'divulgada' });
  const { vencedor } = (await v('GET', 'votacao')).body;
  assert.deepEqual([vencedor.slug, vencedor.votos, vencedor.total], ['b', 2, 3]);
});

test('empate exige escolha entre os empatados', async (t) => {
  const { org, add, voter } = await setup(t);
  await add('A'); await add('B'); const { body } = await add('C');
  const id = (slug) => body.projetos.find((p) => p.slug === slug).id;
  await org('POST', 'admin/estado', { estado: 'aberta' });
  for (const p of ['a', 'b']) await (await voter())('POST', 'votos', { projeto: p });
  await org('POST', 'admin/estado', { estado: 'fechada' });
  assert.equal((await org('POST', 'admin/estado', { estado: 'divulgada' })).status, 409);
  assert.equal((await org('POST', 'admin/estado', { estado: 'divulgada', vencedor: id('c') })).status, 409);
  assert.equal((await org('POST', 'admin/estado', { estado: 'divulgada', vencedor: id('b') })).body.vencedor, id('b'));
});

test('modo por código: cada código vale um voto', async (t) => {
  const { org, add, voter } = await setup(t);
  await add('A'); await add('B'); await org('POST', 'admin/modo', { modo: 'codigo' });
  assert.equal((await org('POST', 'admin/estado', { estado: 'aberta' })).status, 409);
  await org('POST', 'admin/codigos', { quantidade: 3 });
  const codes = (await org('GET', 'admin/codigos.csv')).body.trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  assert.equal(new Set(codes).size, 3);
  await org('POST', 'admin/estado', { estado: 'aberta' });
  const v = await voter();
  assert.equal((await v('POST', 'votos', { projeto: 'a' })).status, 400);
  assert.equal((await v('POST', 'votos', { projeto: 'a', codigo: 'XXXX-XXXX' })).status, 400);
  assert.equal((await v('POST', 'votos', { projeto: 'nada', codigo: codes[0] })).status, 404);
  assert.equal((await v('POST', 'votos', { projeto: 'a', codigo: codes[0].toLowerCase() })).status, 201);
  assert.equal((await (await voter())('POST', 'votos', { projeto: 'b', codigo: codes[0] })).status, 409);
  assert.equal((await v('POST', 'votos', { projeto: 'b', codigo: codes[1] })).status, 201);
});

test('o painel exige sessão; rascunhos e origens externas são recusados', async (t) => {
  const { org, add, client, voter } = await setup(t);
  await add('Público'); await add('Secreto', false);
  const anon = client();
  for (const [m, p] of [['GET', 'estado'], ['GET', 'codigos.csv'], ['POST', 'estado'], ['POST', 'recomecar'], ['DELETE', 'projetos/1']])
    assert.equal((await anon(m, `admin/${p}`, m === 'POST' ? {} : undefined)).status, 401);
  assert.equal((await anon('POST', 'admin/login', { password: 'errada' })).status, 401);
  assert.equal((await anon('GET', 'projetos/secreto')).status, 404);
  assert.equal((await (await voter())('GET', 'votacao')).body.projetos.length, 1);
  assert.equal((await org('POST', 'admin/recomecar', { confirmar: 'APAGAR' }, { origin: 'https://outro.site' })).status, 403);
});

test('a lista de projetos fica fixa durante a votação', async (t) => {
  const { org, add } = await setup(t);
  await add('A'); const { body } = await add('B'); await org('POST', 'admin/estado', { estado: 'aberta' });
  const p = body.projetos[0];
  assert.equal((await add('C')).status, 409);
  assert.equal((await org('DELETE', `admin/projetos/${p.id}`)).status, 409);
  assert.equal((await org('PUT', `admin/projetos/${p.id}`, { ...p, publicado: false })).status, 409);
  assert.equal((await org('PUT', `admin/projetos/${p.id}`, { ...p, resumo: 'Corrigido' })).status, 200);
  assert.equal((await org('POST', 'admin/modo', { modo: 'codigo' })).status, 409);
});

test('só aceita imagens verdadeiras', async (t) => {
  const { org, base } = await setup(t);
  assert.equal((await org('POST', 'admin/imagens', Buffer.from('<svg onload=alert(1)>'))).status, 415);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(8)]);
  const { body } = await org('POST', 'admin/imagens', png);
  const res = await fetch(`${base}/imagens/${body.ficheiro}`);
  assert.equal(res.headers.get('content-type'), 'image/png');
  assert.equal((await fetch(`${base}/imagens/..%2fvotacao.db`)).status, 404);
});

test('muitos votos ao mesmo tempo: nenhum se perde e nenhum código vale duas vezes', async (t) => {
  const { org, add, voter } = await setup(t);
  await add('A'); await add('B'); await org('POST', 'admin/modo', { modo: 'codigo' });
  await org('POST', 'admin/codigos', { quantidade: 40 });
  const codes = (await org('GET', 'admin/codigos.csv')).body.trim().split('\n').slice(1).map((l) => l.split(',')[0]);
  await org('POST', 'admin/estado', { estado: 'aberta' });
  const voters = await Promise.all([...codes, ...codes].map(voter));
  const all = await Promise.all(voters.map((v, i) => v('POST', 'votos', { projeto: i % 2 ? 'a' : 'b', codigo: codes[i % 40] })));
  assert.equal(all.filter((r) => r.status === 201).length, 40);
  assert.equal(all.filter((r) => r.status === 409).length, 40);
  const { total, codigos } = (await org('GET', 'admin/estado')).body;
  assert.deepEqual([total, codigos.usados], [40, 40]);
});

test('palavra-passe errada muitas vezes bloqueia a entrada', async (t) => {
  const { client } = await setup(t);
  const c = client();
  for (let i = 0; i < 10; i += 1) assert.equal((await c('POST', 'admin/login', { password: 'errada' })).status, 401);
  assert.equal((await c('POST', 'admin/login', { password: PASSWORD })).status, 429);
});

nodeTest('sem base de dados ligada, a página pública mostra "em breve"', async (t) => {
  const app = createApp({ adminPassword: PASSWORD });
  const server = createServer(app);
  await new Promise((r) => server.listen(0, r));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://localhost:${server.address().port}/api`;
  const res = await fetch(`${url}/votacao`);
  assert.deepEqual([res.status, (await res.json()).estado], [200, 'breve']);
  assert.equal((await fetch(`${url}/admin/login`, { method: 'POST' })).status, 503);
});

nodeTest('uma gravação com erro não deixa nada a meio [Turso]', async (t) => {
  const { dbUrl: url, dbToken: token } = await fakeTurso(t);
  const db = await openDb({ url, token });
  await assert.rejects(db.batch([['INSERT INTO codigos (codigo) VALUES (?)', 'A'], ['INSERT INTO codigos (codigo) VALUES (?)', 'A']]));
  assert.equal((await db.get('SELECT COUNT(*) n FROM codigos')).n, 0);
});

nodeTest('o vercel.json encaminha as páginas e a API', async () => {
  const { rewrites } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  const target = (path) => rewrites.find((r) => new RegExp(`^${r.source}$`).test(path))?.destination;
  for (const path of ['/projetos', '/projetos/agua-viva', '/organizacao']) assert.equal(target(path), '/index.html');
  for (const path of ['/api/votacao', '/api/admin/projetos/1', '/imagens/a.webp']) assert.equal(target(path), '/api/index');
  assert.equal(target('/nada'), undefined);
  assert.equal(typeof (await import('../api/index.mjs')).default, 'function');
});
