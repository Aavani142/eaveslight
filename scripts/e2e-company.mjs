// The fourteen things two people must be able to do, checked with separate signed-in browsers, the real database code and real live channels.
// node scripts/e2e-company.mjs [meet|rooms|safety|phone]   (no argument runs them in turn)
import { openHouse, until, visitor } from './company.mjs';

let failed = 0;
const t0 = Date.now(), check = (name, ok, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'pass' : 'FAIL'}  ${name}${detail === '' ? '' : `  (${typeof detail === 'string' ? detail : JSON.stringify(detail)})`}`); };
const size = { width: 800, height: 520 };
const seen = (l, timeout = 5000) => l.waitFor({ state: 'visible', timeout }).then(() => true, () => false);
const near = (a, b, d = 0.12) => !!a && Math.hypot(a.x - b.x, a.z - b.z) < d;
const settles = async (viewer, id, who, d) => { for (let i = 0; i < 30; i++) { if (near(await viewer.sees(id), await who.me(), d)) return true; await viewer.page.waitForTimeout(150); } return false; };
const say = async (v, text, label = 'Say something to the room') => { await v.page.getByLabel(label).fill(text); await v.page.keyboard.press('Enter'); };
async function done(house, ...all) { for (const v of all) check(`no errors in ${v.name}'s browser`, v.errors.length === 0, v.errors.slice(0, 3).join(' | ')); check('no errors on the server', house.serverLog() === '', house.serverLog().slice(0, 400)); await house.close(); console.log(`      ${Math.round((Date.now() - t0) / 1000)} s so far`); }

async function meet() {
  const h = await openHouse({ port: 5311 });
  const a = await visitor(h, 'Mira', size); await a.signUp(); await a.enter();
  check('1  A registers and enters', (await a.me()).room === 'HALL', await a.me());
  const b = await visitor(h, 'Oren', size); await b.signUp(); await b.enter();
  check('2  B registers and enters the same room', (await b.me()).room === 'HALL');
  const A = await a.id(), B = await b.id();
  const sa = await a.sees(B), sb = await b.sees(A), la = await a.page.evaluate(() => window.__cafe.net.getState().me.look), lb = await b.page.evaluate(() => window.__cafe.net.getState().me.look);
  check('3  both see each other, in the clothes they chose', sa?.name === 'Oren' && sb?.name === 'Mira' && JSON.stringify(sa.look) === JSON.stringify(lb) && JSON.stringify(sb.look) === JSON.stringify(la));
  const drawn = (v, id) => until(v.page, (n) => window.__cafe.three.scene.children.length && (() => { let c = 0; window.__cafe.three.scene.traverse((o) => { if (o.name === 'Bip01') c++; }); return c === n; })(), id);
  check('   both are drawn in 3D: self, two staff and the other', (await drawn(a, 4)) && (await drawn(b, 4)));

  // watched from the other side, frame by frame
  const record = (v, id) => v.page.evaluate((i) => { const c = window.__cafe; c.path = []; clearInterval(c.rec); c.rec = setInterval(() => { const t = c.tracks.get(i); if (t) c.path.push([t.x, t.z]); }, 50); }, id);
  const path = (v) => v.page.evaluate(() => { const c = window.__cafe; clearInterval(c.rec); let len = 0, jump = 0; for (let i = 1; i < c.path.length; i++) { const d = Math.hypot(c.path[i][0] - c.path[i - 1][0], c.path[i][1] - c.path[i - 1][1]); len += d; jump = Math.max(jump, d); } return { len: +len.toFixed(2), jump: +jump.toFixed(2) }; });
  await b.page.waitForTimeout(1500); await record(b, A); await a.walk(-1.6, 1.6); let ok = await settles(b, A, a), p = await path(b);
  check('4  A walks and B sees it', ok && p.len > 1.2, p); check('   without jumping about', p.jump < 0.6, p.jump);
  await record(a, B); await b.walk(-2.2, 3.4); ok = await settles(a, B, b); p = await path(a);
  check('5  B walks and A sees it', ok && p.len > 1.2, p);

  check('6  A sits down', await a.sit('small-0-w:0'));
  check('   and B sees them in that chair', await until(b.page, (i) => { const t = window.__cafe.tracks.get(i); return t?.seat === 'small-0-w:0' && t.sit === 1; }, A));
  const where = await b.sees(A), chair = await b.page.evaluate(() => { const s = window.__cafe.world.seats.find((q) => q.id === 'small-0-w:0'); return { x: s.x, z: s.z }; });
  check('   exactly there', near(where, chair, 0.15), where);
  await b.walk(-3, 2.9).catch(() => 0); check('   the taken chair is not offered to B', (await b.page.evaluate(() => window.__cafe.store.getState().near)) !== 'small-0-w:0');
  const other = await b.page.evaluate(() => { const c = window.__cafe, s = c.world.seats.find((q) => q.id === 'small-0-w:0'), p = c.places.get(s.id); return c.world.seats.filter((q) => q.id !== s.id).find((q) => { const r = c.places.get(q.id); return r.x === p.x && r.z === p.z; })?.id; });
  check('   B sits at the same table', !!other && (await b.sit(other)), other); check('   and A sees that', await until(a.page, ([i, s]) => window.__cafe.tracks.get(i)?.seat === s, [B, other]));

  await a.page.keyboard.press('Escape'); await a.page.keyboard.press('c'); await b.page.keyboard.press('c');
  await say(a, 'Hello from this side of the table'); const t1 = Date.now(); const got = await seen(b.page.locator('.log').getByText('Hello from this side of the table')); const took = Date.now() - t1;
  await say(b, 'And hello from this one ☕'); check('7  both send messages', got && (await seen(b.page.locator('.log').getByText('And hello from this one ☕'))));
  check('8  both receive them at once', got && took < 1500 && (await seen(a.page.locator('.log').getByText('And hello from this one ☕'))), `${took} ms`);
  check('   with a name and a time', /Oren.*\d\d:\d\d/s.test(await a.page.locator('.log li').last().innerText()));
  await b.page.keyboard.press('Escape'); await a.page.keyboard.press('Escape');

  // asking to talk, side by side
  await a.page.evaluate((i) => { const t = window.__cafe.tracks.get(i), c = window.__cafe; c.view.yaw = Math.atan2(t.x - c.player.x, t.z - c.player.z); c.view.goal = null; }, B);
  check('   A is offered to ask B', await seen(a.page.getByRole('button', { name: 'Ask Oren to talk' }))); await a.page.keyboard.press('r');
  check('   B is asked, not forced', await seen(b.page.getByText('Mira would like to talk with you.'))); check('   and nothing starts until they answer', (await a.page.evaluate(() => window.__cafe.net.getState().talk)) === null);
  await b.page.keyboard.press('y'); check('   both see who is in the conversation', (await seen(a.page.getByText('You, Oren'))) && (await seen(b.page.getByText('You, Mira'))));
  await say(a, 'Just between us', 'Say something'); check('   and talk in it', await seen(b.page.locator('.log').getByText('Just between us')));
  await b.page.getByRole('button', { name: 'Leave' }).click(); check('   either can end it', await until(a.page, () => window.__cafe.net.getState().talk === null));
  await a.page.evaluate((i) => { let g = null; Object.defineProperty(window.__cafe.tracks.get(i), 'gesture', { get: () => g, set: (v) => { g = v; if (v) window.__cafe.waved = v; } }); }, B);
  await b.page.keyboard.press('Escape'); await b.page.keyboard.press('b'); await b.page.getByRole('button', { name: 'Wave' }).click(); check('   a wave is passed on', await until(a.page, () => window.__cafe.waved === 'wave', null, 4000));

  await a.page.context().setOffline(true); await a.page.evaluate(() => window.dispatchEvent(new Event('offline')));
  check('10 A drops off the network and B is told', await until(b.page, (i) => window.__cafe.net.getState().people[i]?.here === false, A, 25000));
  await a.page.context().setOffline(false);
  check('   A comes back by itself', await until(a.page, () => window.__cafe.net.getState().status === 'on', null, 20000)); check('   and B sees them back', await until(b.page, (i) => window.__cafe.net.getState().people[i]?.here === true, A)); const back = await b.sees(A), me = await a.me();
  check('   in agreement about the chair', back?.seat === me.seat, `${back?.seat} / ${me.seat}`);

  await a.page.getByRole('button', { name: 'Step outside' }).click(); check('9  A leaves and B sees them go', await until(b.page, (i) => !window.__cafe.net.getState().people[i], A)); check('   the 3D figure is gone too', await drawn(b, 3));
  check('   and the chair is free again', await b.page.evaluate(() => ![...Object.values(window.__cafe.net.getState().people)].some((q) => q.seat)));
  await a.page.waitForFunction(() => window.__cafe.store.getState().phase === 'outside'); await a.enter(); check('10 A comes in again and B sees them', await until(b.page, (i) => !!window.__cafe.tracks.get(i), A));

  const mem = () => b.page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6)); console.log(`      B's page is using ${await mem()} MB`);
  a.errors = a.errors.filter((e) => !/ERR_INTERNET_DISCONNECTED/.test(e)); // it was, on purpose
  await done(h, a, b);
}

async function rooms() {
  const h = await openHouse({ port: 5312 });
  const a = await visitor(h, 'Mira', size); await a.signUp(); await a.enter();
  await a.page.getByRole('button', { name: /The front room/ }).click(); await a.page.getByLabel('Name for a new room').fill('Quiet corner'); await a.page.getByRole('button', { name: 'Open a room' }).click(); await a.page.getByRole('button', { name: 'Go in' }).click();
  check('A opens a room and walks into it', await until(a.page, () => window.__cafe.net.getState().room?.name === 'Quiet corner' && !window.__cafe.store.getState().panel)); const code = (await a.me()).room;
  await a.page.getByRole('button', { name: /Quiet corner/ }).click(); await a.page.getByRole('button', { name: 'Copy link' }).click(); const link = await a.page.getByLabel('Invitation link to Quiet corner').inputValue(); await a.page.keyboard.press('Escape');
  check('the invitation link names the room', link === `${h.url}?room=${code}`, link);

  const b = await visitor(h, 'Oren', size); await b.signUp(); await b.enter();
  const A = await a.id(), B = await b.id();
  check('11 B in the front room does not see A', (await b.me()).room === 'HALL' && (await b.sees(A)) === null && (await a.sees(B)) === null);
  await a.walk(1.4, 1.9); await a.page.keyboard.press('c'); await say(a, 'Only for this room'); await b.page.keyboard.press('c'); await say(b, 'Only for the front room'); await b.page.waitForTimeout(800);
  const text = (v) => v.page.locator('.log').innerText(); check('   and neither hears the other', !(await text(a)).includes('front room') && !(await text(b)).includes('this room'));
  await b.page.keyboard.press('Escape'); await b.page.getByRole('button', { name: 'Step outside' }).click(); await b.page.waitForTimeout(900);
  await b.open(`&room=${code}`); check('the link is recognised at the door', await seen(b.page.getByText(`You have been invited to room ${code}.`))); await b.enter();
  check('and leads to the right room', (await b.me()).room === code && (await until(b.page, (i) => !!window.__cafe.tracks.get(i), A)) && (await until(a.page, (i) => !!window.__cafe.tracks.get(i), B)));
  await b.page.getByRole('button', { name: /Quiet corner/ }).click(); await b.page.getByRole('button', { name: 'Go to the front room' }).click();
  check('B moves to another room without leaving the café, and is gone from this one', (await until(b.page, () => window.__cafe.net.getState().room?.code === 'HALL')) && (await until(a.page, (i) => !window.__cafe.tracks.get(i), B)));

  // light and music belong to the room
  await a.page.keyboard.press('Escape'); await a.page.evaluate(() => window.__cafe.store.getState().setTime('night')); await a.page.waitForTimeout(500);
  check('changing the light in one room leaves the other alone', (await b.page.evaluate(() => window.__cafe.store.getState().time)) === 'dusk');
  // the same account in a second window
  const twin = await visitor(h, 'Mira', { ...size, storageState: await a.context.storageState() }); await twin.enter();
  check('a second window takes over, and the first says why', (await until(a.page, () => window.__cafe.store.getState().phase === 'outside')) && (await seen(a.page.getByText('from another window or device'))));
  check('one person, not two', (await until(b.page, (i) => window.__cafe.tracks.has(i), A)) && (await b.page.evaluate(() => window.__cafe.tracks.size)) === 1);
  await done(h, a, b, twin);
}

async function safety() {
  const h = await openHouse({ port: 5313 });
  const a = await visitor(h, 'Mira', size); await a.signUp(); const b = await visitor(h, 'Oren', size); await b.signUp(); await a.enter(); await b.enter();
  const A = await a.id(), B = await b.id();
  await b.walk(0.6, 1.7); await b.face((await a.me()).x, (await a.me()).z); await a.face((await b.me()).x, (await b.me()).z);
  check('A can ask B while all is well', await seen(a.page.getByRole('button', { name: 'Ask Oren to talk' }))); await a.page.keyboard.press('r'); await seen(b.page.getByText('Mira would like to talk')); await b.page.keyboard.press('y'); await seen(a.page.getByText('You, Oren')); await a.page.getByRole('button', { name: 'Leave' }).click(); await until(a.page, () => window.__cafe.net.getState().talk === null); await a.page.waitForTimeout(400);
  // private letters
  await a.page.keyboard.press('c'); await a.page.getByRole('tab', { name: 'Letters' }).click(); await a.page.locator('.threads').getByRole('button', { name: /Oren/ }).click(); await say(a, 'The key is under the blue pot', 'Write to Oren');
  check('A writes B a private letter', await seen(a.page.locator('.log').getByText('The key is under the blue pot'))); check('B is told, with an unread mark', await seen(b.page.getByLabel(/1 unread/).first()));
  const c = await visitor(h, 'Pia', size); await c.signUp(); await c.enter();
  const spy = await c.page.evaluate(async ([a, b]) => { const s = window.__cafe.ask, out = []; for (const q of [{ with: a }, { with: b }]) out.push(await s('letters', q)); out.push(await s('threads')); out.push(await s('write', { to: a, text: 'let me in' })); return out; }, [A, B]);
  check('13 a third person asking the server for those letters gets nothing', spy[0].letters?.length === 0 && spy[1].letters?.length === 0 && spy[2].threads?.length === 0 && spy[3].ok === false);
  const visible = await c.page.evaluate(() => JSON.stringify(window.__cafe.net.getState().people)); check('   and what the browser is sent about others holds nothing private', !/bio|password|interests|session|blue pot/.test(visible));

  // blocking, from the profile card
  await b.page.keyboard.press('Escape'); await b.page.locator('.tag button', { hasText: 'Mira' }).click(); check('clicking a name opens their card', await seen(b.page.getByRole('complementary', { name: 'About Mira' })));
  await b.page.getByRole('button', { name: 'Block', exact: true }).click(); check('12 B blocks A', await seen(b.page.getByRole('button', { name: 'Unblock' }))); await b.page.getByRole('button', { name: 'Close', exact: true }).last().click();
  await a.page.keyboard.press('Escape'); await a.page.keyboard.press('Escape'); await a.face((await b.me()).x, (await b.me()).z); await seen(a.page.getByRole('button', { name: 'Ask Oren to talk' })); await a.page.keyboard.press('r');
  check('   A is turned down politely', await seen(a.page.getByText('Oren is keeping to themselves just now.'))); check('   B is not disturbed', !(await b.page.getByText('Mira would like to talk').isVisible()));
  const loud = `can everyone hear me? ${Date.now()}`, tries = await a.page.evaluate(async ([b, text]) => [await window.__cafe.ask('write', { to: b, text: 'please' }), await window.__cafe.ask('say', { text })], [B, loud]); await b.page.waitForTimeout(700);
  check('   letters are refused, and B does not hear A in the room', !tries[0].ok && !(await b.page.evaluate(() => JSON.stringify(window.__cafe.net.getState().lines))).includes(loud)); check('   while others still do', await until(c.page, (t) => window.__cafe.net.getState().lines.some((l) => l.text === t), loud));
  await c.face((await a.me()).x, (await a.me()).z); await c.page.waitForTimeout(900);
  await c.page.locator('.tag button', { hasText: 'Mira' }).click(); await c.page.getByRole('button', { name: 'Report' }).click(); await c.page.getByText('Spam or advertising').click(); await c.page.getByRole('button', { name: 'Send report' }).click(); check('C can report someone', await seen(c.page.getByText('Your report has been kept')));
  await c.page.close();

  // refreshing the page
  await b.page.keyboard.press('Escape'); await b.page.getByRole('button', { name: 'You', exact: true }).click(); await b.page.getByRole('button', { name: 'Change your look' }).click(); await b.page.getByRole('tab', { name: 'Extras' }).click(); await b.page.getByText('Beret').click(); await b.page.getByRole('tab', { name: 'Face and hair' }).click(); await b.page.getByLabel('Teal').check({ force: true }); await b.page.getByRole('button', { name: 'Keep this look' }).click();
  check('B changes clothes and A sees it at once', await until(a.page, (i) => { const l = window.__cafe.net.getState().people[i]?.look; return l?.hat === 'beret' && l.hair === 8; }, B)); await until(b.page, () => window.__cafe.net.getState().me.look.hat === 'beret'); const before = await b.page.evaluate(() => JSON.stringify(window.__cafe.net.getState().me.look));
  await b.page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k !== 'eaveslight-session') localStorage.removeItem(k); }); await b.open(); const after = await b.page.evaluate(() => [JSON.stringify(window.__cafe.net.getState().me?.look), JSON.stringify(window.__cafe.store.getState().look)]);
  check('14 after a refresh, with only the sign-in kept in the browser, the look is the same', before === after[0] && before === after[1], after[0]); check('   and A saw them leave, not freeze', await until(a.page, (i) => !window.__cafe.net.getState().people[i], B)); await b.enter(); check('   A sees the same look again', await until(a.page, ([i, l]) => JSON.stringify(window.__cafe.net.getState().people[i]?.look) === l, [B, before]));
  await b.page.getByRole('button', { name: 'You', exact: true }).click(); await b.page.getByRole('button', { name: /Log out/ }).click(); check('logging out leads back to the door', await seen(b.page.getByRole('button', { name: 'Log in' }), 8000));
  await b.page.getByRole('button', { name: 'Log in' }).click(); await b.page.getByLabel('Username').fill(b.username); await b.page.getByLabel('Password').fill('not the password'); await b.page.getByRole('dialog').getByRole('button', { name: 'Log in' }).click(); check('a wrong password is refused', await seen(b.page.getByText('do not match'))); await b.page.getByLabel('Password').fill('a good long password'); await b.page.getByRole('dialog').getByRole('button', { name: 'Log in' }).click(); check('the right one is not', await seen(b.page.getByText('Welcome back, Oren.')));
  await done(h, a, b);
}

async function phone() {
  const h = await openHouse({ port: 5314 });
  const a = await visitor(h, 'Mira', { width: 390, height: 780, mobile: true }), over = () => a.page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await a.page.getByRole('button', { name: 'Create an account' }).tap(); await a.page.waitForTimeout(400); await a.page.screenshot({ path: '.shots/p1.png' }); await a.page.keyboard.press('Escape');
  await a.signUp(); await a.page.getByRole('button', { name: 'Change your look' }).tap(); await a.page.waitForTimeout(900); await a.page.screenshot({ path: '.shots/p2.png' }); check('the look editor fits a phone', !(await over())); await a.page.getByRole('button', { name: 'Leave it as it was' }).tap();
  await a.enter(); const b = await visitor(h, 'Oren', size); await b.signUp(); await b.enter(); await b.walk(0.4, 1.4); await a.face((await b.me()).x, (await b.me()).z); await a.page.waitForTimeout(700); await a.page.screenshot({ path: '.shots/p3.png' });
  const [x, y] = await a.page.evaluate(() => { const c = window.__cafe, t = [...c.tracks.values()][0], v = c.three.camera.position.clone().set(t.x, 1.1, t.z).project(c.three.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight]; });
  await a.page.touchscreen.tap(x, y); check('tapping a person opens their card', await seen(a.page.getByRole('complementary', { name: 'About Oren' }))); await a.page.waitForTimeout(400); await a.page.screenshot({ path: '.shots/p4.png' });
  await a.page.getByRole('button', { name: 'Ask to talk' }).tap(); check('the other person is asked', await seen(b.page.getByText('Mira would like to talk with you.'))); await b.page.keyboard.press('y'); check('a conversation opens on the phone', await seen(a.page.getByText('You, Oren'))); await say(b, 'Hello, you on the phone', 'Say something'); check('and messages arrive', await seen(a.page.locator('.log').getByText('Hello, you on the phone'))); await a.page.screenshot({ path: '.shots/p5.png' }); check('nothing spills off the side', !(await over()));
  await done(h, a, b);
}

const groups = { meet, rooms, safety, phone }, pick = process.argv[2];
for (const [n, f] of Object.entries(groups)) if (!pick || pick === n) { console.log(`\n${n}`); try { await f(); } catch (e) { failed++; console.log('FAIL  stopped:', String(e).slice(0, 700)); process.exitCode = 1; break; } }
console.log(failed ? `\n${failed} failed` : '\nAll passed'); process.exit(failed ? 1 : 0);
