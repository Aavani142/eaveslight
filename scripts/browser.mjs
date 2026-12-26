// Shared by the checks and the screenshot script: serves the production build and opens it in Chrome.
// Run `npm run build` first; the npm scripts do this for you.
import { preview } from 'vite';
import { chromium } from 'playwright-core';

export async function openCafe({ width = 1600, height = 900, mobile = false, query = '', port = 5199 } = {}) {
  const root = process.cwd().replace(/^[a-z]:/, (d) => d.toUpperCase());
  const server = await preview({ root, preview: { port, strictPort: false }, logLevel: 'error' });
  const url = server.resolvedUrls.local[0];
  const args = ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'];
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args }).catch(() => chromium.launch({ channel: 'msedge', headless: true, args }));
  const context = await browser.newContext(mobile ? { viewport: { width, height }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width, height } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' || /WebGL|THREE|shader/i.test(m.text())) errors.push(`${m.type()}: ${m.text()}`); });
  await page.goto(`${url}?debug${query}`);
  return { page, errors, url, close: async () => { await browser.close(); await server.close(); } };
}
export const waitPhase = (page, phase, timeout = 40000) => page.waitForFunction((p) => window.__cafe?.store.getState().phase === p, phase, { timeout });
