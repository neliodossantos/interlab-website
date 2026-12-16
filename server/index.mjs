import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const { ADMIN_PASSWORD = '', PORT = '3000', DATA_DIR, TRUST_PROXY, HTTPS } = process.env;

if (ADMIN_PASSWORD && ADMIN_PASSWORD.length < 10) {
  console.error('ADMIN_PASSWORD tem de ter pelo menos 10 caracteres.');
  process.exit(1);
}
if (!ADMIN_PASSWORD) console.warn('Aviso: sem ADMIN_PASSWORD, não é possível criar a primeira conta nem recuperar o acesso.');

const app = createApp({
  dataDir: DATA_DIR || `${root}data`,
  distDir: `${root}dist`,
  adminPassword: ADMIN_PASSWORD,
  trustProxy: TRUST_PROXY === '1',
  secure: HTTPS === '1',
});
createServer(app).listen(Number(PORT), () => console.log(`InterLab em http://localhost:${PORT}`));
