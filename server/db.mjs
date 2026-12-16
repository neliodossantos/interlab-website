import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export function openDb(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 4000;

    CREATE TABLE IF NOT EXISTS projetos (
      id INTEGER PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      nome TEXT NOT NULL,
      equipa TEXT NOT NULL,
      resumo TEXT NOT NULL,
      descricao TEXT NOT NULL,
      membros TEXT NOT NULL,
      imagens TEXT NOT NULL,
      publicado INTEGER NOT NULL DEFAULT 0
    );

    -- "eleitor" é único: é esta restrição que garante um voto por dispositivo ou por código.
    CREATE TABLE IF NOT EXISTS votos (
      id INTEGER PRIMARY KEY,
      projeto_id INTEGER NOT NULL REFERENCES projetos(id),
      eleitor TEXT NOT NULL UNIQUE,
      dispositivo TEXT NOT NULL,
      criado_em TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE INDEX IF NOT EXISTS votos_dispositivo ON votos (dispositivo);

    CREATE TABLE IF NOT EXISTS codigos (
      codigo TEXT PRIMARY KEY,
      usado INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS definicoes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
  `);
  const init = db.prepare('INSERT OR IGNORE INTO definicoes (chave, valor) VALUES (?, ?)');
  init.run('estado', 'breve');
  init.run('modo', 'aberto');
  init.run('vencedor', '');
  init.run('segredo', randomBytes(32).toString('hex'));
  return db;
}
