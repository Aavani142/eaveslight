import { defineConfig, type Plugin } from 'vite';
import type { Server } from 'node:http';
import react from '@vitejs/plugin-react';

/** `npm run dev` runs the accounts and rooms inside Vite, so there is only one thing to start. */
const backOfHouse = (): Plugin => ({
  name: 'eaveslight-server', apply: 'serve',
  async configureServer(vite) {
    if (!vite.httpServer) return;
    const { openCafe } = (await vite.ssrLoadModule('/server/cafe.ts')) as typeof import('./server/cafe');
    const cafe = openCafe(vite.httpServer as Server, { file: process.env.EAVESLIGHT_DB });
    vite.middlewares.use((req, res, next) => { if (req.url?.startsWith('/api/')) void cafe.api(req, res); else next(); });
    vite.httpServer.once('close', () => void cafe.close());
  },
});

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react(), backOfHouse()],
  // the database must never set off a page reload, or be served
  server: { host: true, watch: { ignored: ['**/data/**'] }, fs: { deny: ['.env', '.env.*', '**/data/**', '**/.git/**', '*.{crt,pem}'] } },
  // these load with the 3D world, after first paint; naming them avoids a reload on the first dev run
  optimizeDeps: { include: ['three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js', '@react-three/fiber', '@react-three/postprocessing', 'postprocessing', 'socket.io-client'] },
  build: isSsrBuild ? { outDir: 'dist-server', target: 'node22', copyPublicDir: false } : { chunkSizeWarningLimit: 1600 },
}));
