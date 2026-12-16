import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS projetos (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    equipa TEXT NOT NULL,
    resumo TEXT NOT NULL,
    descricao TEXT NOT NULL,
    membros TEXT NOT NULL,
    imagens TEXT NOT NULL,
    publicado INTEGER NOT NULL DEFAULT 0
  )`,
  // "eleitor" é único: é esta restrição que garante um voto por dispositivo ou por código.
  `CREATE TABLE IF NOT EXISTS votos (
    id INTEGER PRIMARY KEY,
    projeto_id INTEGER NOT NULL REFERENCES projetos(id),
    eleitor TEXT NOT NULL UNIQUE,
    dispositivo TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS votos_dispositivo ON votos (dispositivo)',
  'CREATE TABLE IF NOT EXISTS codigos (codigo TEXT PRIMARY KEY, usado INTEGER NOT NULL DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS definicoes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL)',
  'CREATE TABLE IF NOT EXISTS imagens (nome TEXT PRIMARY KEY, dados BLOB NOT NULL)',
  'CREATE TABLE IF NOT EXISTS limites (chave TEXT PRIMARY KEY, n INTEGER NOT NULL, ate INTEGER NOT NULL)',
  `CREATE TABLE IF NOT EXISTS organizadores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    hash TEXT NOT NULL
  )`,
  'CREATE TABLE IF NOT EXISTS sessoes (token TEXT PRIMARY KEY, organizador_id INTEGER NOT NULL, expira INTEGER NOT NULL)',
  // "estudante" é texto para não perder zeros à esquerda; o servidor só aceita algarismos.
  `CREATE TABLE IF NOT EXISTS inscricoes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    estudante TEXT NOT NULL UNIQUE,
    nome TEXT NOT NULL,
    email TEXT NOT NULL,
    telefone TEXT NOT NULL,
    faculdade TEXT NOT NULL,
    curso TEXT NOT NULL,
    ano TEXT NOT NULL,
    equipa TEXT NOT NULL,
    motivacao TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS pedidos_parceria (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    organizacao TEXT NOT NULL,
    nome TEXT NOT NULL,
    email TEXT NOT NULL,
    telefone TEXT NOT NULL,
    website TEXT NOT NULL,
    participacao TEXT NOT NULL,
    mensagem TEXT NOT NULL,
    criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS parceiros (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL,
    logo TEXT NOT NULL,
    url TEXT NOT NULL,
    publicado INTEGER NOT NULL DEFAULT 0
  )`,
];

// Ficheiro SQLite no próprio servidor.
async function localDriver(path) {
  const { DatabaseSync } = await import('node:sqlite');
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000;');
  const exec = ([sql, ...args]) => {
    const statement = db.prepare(sql);
    if (/^\s*SELECT/i.test(sql)) return { rows: statement.all(...args), changes: 0 };
    return { rows: [], changes: Number(statement.run(...args).changes) };
  };
  return {
    // Sem "await" entre o BEGIN e o COMMIT: nenhum outro pedido entra a meio.
    async batch(statements) {
      if (statements.length === 1) return [exec(statements[0])];
      db.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map(exec);
        db.exec('COMMIT');
        return results;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => db.close(),
  };
}

const encode = (value) => {
  if (value === null || value === undefined) return { type: 'null' };
  if (typeof value === 'number') return Number.isInteger(value) ? { type: 'integer', value: String(value) } : { type: 'float', value };
  if (value instanceof Uint8Array) return { type: 'blob', base64: Buffer.from(value).toString('base64') };
  return { type: 'text', value: String(value) };
};
const decode = (cell) => {
  if (cell.type === 'null') return null;
  if (cell.type === 'integer') return Number(cell.value);
  if (cell.type === 'blob') return Buffer.from(cell.base64, 'base64');
  return cell.value;
};

// Base de dados Turso, pela API HTTP. Usada no Vercel, onde o disco não é permanente.
function remoteDriver(url, token) {
  const endpoint = `${url.replace(/^libsql:/, 'https:').replace(/\/+$/, '')}/v2/pipeline`;

  async function attempt(statements) {
    const stmt = ([sql, ...args]) => ({ sql, args: args.map(encode) });
    const last = statements.length;
    const steps = [
      { stmt: { sql: 'BEGIN IMMEDIATE' } },
      ...statements.map((s, i) => ({ stmt: stmt(s), condition: { type: 'ok', step: i } })),
      { stmt: { sql: 'COMMIT' }, condition: { type: 'ok', step: last } },
      { stmt: { sql: 'ROLLBACK' }, condition: { type: 'and', conds: [{ type: 'ok', step: 0 }, { type: 'not', cond: { type: 'ok', step: last + 1 } }] } },
    ];
    const single = statements.length === 1;
    const request = { type: 'batch', batch: { steps: single ? [{ stmt: stmt(statements[0]) }] : steps } };
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ requests: [request, { type: 'close' }] }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Base de dados: HTTP ${res.status}`);
    const [first] = (await res.json()).results;
    const error = first.type === 'error' ? first.error : first.response.result.step_errors.find(Boolean);
    if (error) throw Object.assign(new Error(`Base de dados: ${error.message}`), { code: error.code });
    const results = first.response.result.step_results;
    return (single ? results : results.slice(1, last + 1)).map((r) => ({
      rows: r.rows.map((row) => Object.fromEntries(row.map((cell, i) => [r.cols[i].name, decode(cell)]))),
      changes: r.affected_row_count,
    }));
  }

  return {
    async batch(statements) {
      for (let tries = 1; ; tries += 1) {
        try {
          return await attempt(statements);
        } catch (error) {
          // Só repete quando a base de dados recusou por estar ocupada: aí nada foi gravado.
          if (!/BUSY|LOCKED/.test(error.code ?? '') || tries === 6) throw error;
          await new Promise((r) => setTimeout(r, tries * 60 + Math.random() * 120));
        }
      }
    },
    close() {},
  };
}

export async function openDb({ path, url, token }) {
  const driver = url ? remoteDriver(url, token) : await localDriver(path);
  const one = async (statement) => (await driver.batch([statement]))[0];
  const setting = 'INSERT OR IGNORE INTO definicoes (chave, valor) VALUES (?, ?)';
  await driver.batch([
    ...SCHEMA.map((sql) => [sql]),
    [setting, 'estado', 'breve'],
    [setting, 'modo', 'aberto'],
    [setting, 'vencedor', ''],
    [setting, 'segredo', randomBytes(32).toString('hex')],
  ]);
  return {
    all: async (sql, ...args) => (await one([sql, ...args])).rows,
    get: async (sql, ...args) => (await one([sql, ...args])).rows[0],
    run: async (sql, ...args) => (await one([sql, ...args])).changes,
    // Várias instruções, todas ou nenhuma. Devolve as linhas alteradas por cada uma.
    batch: async (statements) => (await driver.batch(statements)).map((r) => r.changes),
    close: () => driver.close(),
  };
}
