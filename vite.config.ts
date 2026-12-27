import { defineConfig, type Plugin } from 'vite';
import type { Server } from 'node:http';
import react from '@vitejs/plugin-react';

/** Without a Supabase project named in .env, `npm run dev` runs a stand-in for one inside Vite, so there is only one thing to start. */
const local = (): Plugin => ({
  name: 'eaveslight-local-supabase', apply: 'serve',
  async configureServer(vite) {
    if (!vite.httpServer || vite.config.env.VITE_SUPABASE_URL) return;
    const { openLocal } = await import('./supabase/local.mjs');
    const supabase = await openLocal(vite.httpServer as Server, { dir: process.env.EAVESLIGHT_DB ?? 'data/local-supabase' });
    vite.middlewares.use((req, res, next) => { if (supabase.isMine(req.url)) void supabase.web(req, res); else next(); });
    vite.httpServer.once('close', () => void supabase.close());
  },
});

/** The café on the internet. Both values are public: every visitor's browser is given them. The secret key is never needed. */
const live = { url: 'https://pnxyqjrtypuvhscofpzu.supabase.co', key: 'sb_publishable_M35aTFbHW9QYuPJ7384DRQ_HVWrfckV' };

export default defineConfig(({ mode }) => ({
  // `--mode standin` builds a copy that talks to the stand-in, for the checks and `npm start`
  // `--mode live` is the website itself; Vercel builds it, see vercel.json
  define: mode === 'standin' ? { 'import.meta.env.VITE_SUPABASE_URL': '"self"' }
    : mode === 'live' ? { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(live.url), 'import.meta.env.VITE_SUPABASE_KEY': JSON.stringify(live.key) } : {},
  plugins: [react(), local()],
  // the database must never set off a page reload, or be served
  server: { host: true, watch: { ignored: ['**/data/**'] }, fs: { deny: ['.env', '.env.*', '**/data/**', '**/.git/**', '*.{crt,pem}'] } },
  // these load with the 3D world, after first paint; naming them avoids a reload on the first dev run
  optimizeDeps: { include: ['three', 'three/examples/jsm/geometries/RoundedBoxGeometry.js', '@react-three/fiber', '@react-three/postprocessing', 'postprocessing', '@supabase/supabase-js'] },
  build: { chunkSizeWarningLimit: 1600, outDir: mode === 'standin' ? 'dist-local' : 'dist' },
}));
