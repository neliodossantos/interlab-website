import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Em desenvolvimento, a API da votação corre dentro do próprio Vite.
const votingApi = (env) => ({
  name: 'interlab-votacao',
  apply: 'serve',
  async configureServer(server) {
    const { createApp } = await import('./server/app.mjs');
    const app = createApp({ dataDir: env.DATA_DIR || 'data', adminPassword: env.ADMIN_PASSWORD });
    server.middlewares.use(app);
    server.httpServer?.once('close', () => app.close());
  },
});

export default defineConfig(({ mode }) => ({
  plugins: [react(), votingApi({ ...loadEnv(mode, process.cwd(), ''), ...process.env })],
  server: { watch: { ignored: ['**/data/**'] } },
}));
