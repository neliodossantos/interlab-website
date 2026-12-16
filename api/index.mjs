// Função do Vercel: recebe /api/* e /imagens/* (ver vercel.json).
import { createApp } from '../server/app.mjs';

const { ADMIN_PASSWORD = '', TURSO_DATABASE_URL, TURSO_AUTH_TOKEN } = process.env;

export default createApp({
  dbUrl: TURSO_DATABASE_URL,
  dbToken: TURSO_AUTH_TOKEN,
  adminPassword: ADMIN_PASSWORD.length >= 10 ? ADMIN_PASSWORD : '',
  trustProxy: true,
  secure: true,
});
