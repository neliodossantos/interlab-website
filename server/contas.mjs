// Contas e sessões da organização.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { EMAIL, fail, field } from './erros.mjs';

const SESSION_MS = 12 * 60 * 60_000;
const MIN_PASSWORD = 10;
const derive = promisify(scrypt);

async function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}
async function checkPassword(password, stored) {
  const expected = Buffer.from(stored);
  const given = Buffer.from(await hashPassword(password, stored.split(':')[0]));
  return expected.length === given.length && timingSafeEqual(expected, given);
}
// Comparada quando o email não existe, para a resposta demorar o mesmo.
const NOBODY = `${'0'.repeat(32)}:${'0'.repeat(128)}`;
const tokenHash = (token) => createHash('sha256').update(token).digest('hex');

function newPassword(data, key) {
  const value = typeof data[key] === 'string' ? data[key] : '';
  if (value.length < MIN_PASSWORD) fail(400, `A palavra-passe precisa de pelo menos ${MIN_PASSWORD} caracteres.`, key);
  if (value.length > 200) fail(400, 'A palavra-passe é demasiado longa.', key);
  return value;
}
const person = (data) => {
  const nome = field(data, 'nome', 80, 'Escreve o nome.');
  const email = field(data, 'email', 120, 'Escreve o email.').toLowerCase();
  if (!EMAIL.test(email)) fail(400, 'Escreve um email válido.', 'email');
  return { nome, email };
};

export function createAccounts({ database, masterKey, same, limiter }) {
  const failures = limiter('login', 10, 15 * 60_000);
  const guard = async (ip) => {
    if (await failures.blocked(ip)) fail(429, 'Demasiadas tentativas. Espera 15 minutos.');
  };

  async function startSession(id) {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    await database().batch([
      ['DELETE FROM sessoes WHERE expira <= ?', now],
      ['INSERT INTO sessoes (token, organizador_id, expira) VALUES (?, ?, ?)', tokenHash(token), id, now + SESSION_MS],
    ]);
    return token;
  }

  return {
    maxAge: SESSION_MS / 1000,

    current: async (token) => (token
      ? (await database().get(`SELECT o.id, o.nome, o.email FROM sessoes s JOIN organizadores o ON o.id = s.organizador_id
          WHERE s.token = ? AND s.expira > ?`, tokenHash(token), Date.now())) ?? null
      : null),

    async login(data, ip) {
      await guard(ip);
      const email = field(data, 'email', 120, 'Escreve o email.').toLowerCase();
      const user = await database().get('SELECT id, hash FROM organizadores WHERE email = ?', email);
      const right = await checkPassword(String(data.password ?? '').slice(0, 200), user?.hash ?? NOBODY);
      if (!user || !right) {
        await failures.hit(ip);
        fail(401, 'Email ou palavra-passe incorretos.');
      }
      return startSession(user.id);
    },

    // Primeira conta, ou recuperação de acesso, com a ADMIN_PASSWORD do servidor.
    async claim(data, ip) {
      if (!masterKey) {
        console.error('Falta definir ADMIN_PASSWORD, com pelo menos 10 caracteres.');
        fail(503, 'A criação de contas não está disponível. Fala com quem gere o site.');
      }
      await guard(ip);
      if (!same(data.chave ?? '', masterKey)) {
        await failures.hit(ip);
        fail(401, 'A chave de acesso está incorreta.', 'chave');
      }
      const { nome, email } = person(data);
      const hash = await hashPassword(newPassword(data, 'password'));
      await database().batch([
        ['INSERT INTO organizadores (nome, email, hash) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET nome = excluded.nome, hash = excluded.hash',
          nome, email, hash],
        ['DELETE FROM sessoes WHERE organizador_id = (SELECT id FROM organizadores WHERE email = ?)', email],
      ]);
      return startSession((await database().get('SELECT id FROM organizadores WHERE email = ?', email)).id);
    },

    logout: (token) => database().run('DELETE FROM sessoes WHERE token = ?', tokenHash(token ?? '')),

    list: () => database().all('SELECT id, nome, email FROM organizadores ORDER BY nome'),

    async add(data) {
      const { nome, email } = person(data);
      const hash = await hashPassword(newPassword(data, 'password'));
      const added = await database().run('INSERT OR IGNORE INTO organizadores (nome, email, hash) VALUES (?, ?, ?)', nome, email, hash);
      if (!added) fail(409, 'Já existe uma conta com este email.', 'email');
    },

    async remove(id, me) {
      if (id === me.id) fail(409, 'Não podes apagar a tua própria conta.');
      await database().batch([
        ['DELETE FROM sessoes WHERE organizador_id = ?', id],
        ['DELETE FROM organizadores WHERE id = ?', id],
      ]);
    },

    // Termina as outras sessões da conta e abre uma nova.
    async changePassword(data, me, ip) {
      await guard(ip);
      const { hash } = await database().get('SELECT hash FROM organizadores WHERE id = ?', me.id);
      if (!(await checkPassword(String(data.atual ?? '').slice(0, 200), hash))) {
        await failures.hit(ip);
        fail(400, 'A palavra-passe atual está incorreta.', 'atual');
      }
      const next = await hashPassword(newPassword(data, 'nova'));
      await database().batch([
        ['UPDATE organizadores SET hash = ? WHERE id = ?', next, me.id],
        ['DELETE FROM sessoes WHERE organizador_id = ?', me.id],
      ]);
      return startSession(me.id);
    },
  };
}
