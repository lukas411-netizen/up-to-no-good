// Draws the app icon and the opening picture (ship round 8) and writes every size the two native projects and the
// web pages need.   node tools/icon.cjs   (needs playwright and the house's node_modules for the Fraunces letters)
// The icon: the clock that shows thirteen, paper and ink like the rest of the house UI. No faces.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const APP = path.resolve(__dirname, '..');
const FONT = process.env.FRAUNCES || '/home/user/hn/node_modules/@fontsource/fraunces/files/fraunces-latin-800-normal.woff2';
const font64 = fs.readFileSync(FONT).toString('base64');
const INK = '#1b1424', PAPER = '#f4ecdc', GOLD = '#d6b26a', NIGHT = '#15111c', PLUM = '#3a2340', RED = '#7a2e3a';
/** the clock alone, centred on 0,0, about 400 units in radius including its rim and shadow */
function clock() {
  const marks = [];
  for (let k = 1; k < 13; k++) {
    const a = k * 2 * Math.PI / 13, s = Math.sin(a), c = -Math.cos(a), big = k % 1 === 0;
    marks.push(`<line x1="${(s * 262).toFixed(1)}" y1="${(c * 262).toFixed(1)}" x2="${(s * 304).toFixed(1)}" y2="${(c * 304).toFixed(1)}" stroke="${INK}" stroke-width="${big ? 20 : 12}" stroke-linecap="round"/>`);
  }
  const hand = (deg, len, wide) => `<g transform="rotate(${deg})"><path d="M ${-wide / 2} 30 L ${-wide / 2} ${-len + wide} Q 0 ${-len - wide * 0.6} ${wide / 2} ${-len + wide} L ${wide / 2} 30 Z" fill="${INK}"/></g>`;
  return `
    <circle cx="0" cy="34" r="392" fill="${INK}"/>
    <circle cx="0" cy="0" r="380" fill="${GOLD}" stroke="${INK}" stroke-width="24"/>
    <circle cx="0" cy="0" r="322" fill="${PAPER}" stroke="${INK}" stroke-width="20"/>
    <path d="M -300 60 A 306 306 0 0 0 300 60" fill="none" stroke="#e7dabd" stroke-width="34" opacity=".0"/>
    ${marks.join('')}
    <text x="0" y="-196" text-anchor="middle" font-family="Fraunces" font-weight="800" font-size="150" fill="${RED}">13</text>
    ${hand(-360 / 13, 150, 34)}
    ${hand(0, 178, 26)}
    <circle cx="0" cy="0" r="34" fill="${GOLD}" stroke="${INK}" stroke-width="16"/>`;
}
const page = (w, h, body, bg) => `<!doctype html><style>@font-face{font-family:Fraunces;font-weight:800;src:url(data:font/woff2;base64,${font64})}html,body{margin:0;background:${bg || 'transparent'}}svg{display:block}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
const glow = (w, h, id = 'g') => `<defs><radialGradient id="${id}" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#4b2e55"/><stop offset="1" stop-color="${NIGHT}"/></radialGradient></defs><rect width="${w}" height="${h}" fill="url(#${id})"/>`;
/** full square icon: background and clock (k = how much of the square the clock takes) */
const icon = (n, k = 0.435) => page(n, n, glow(n, n) + `<g transform="translate(${n / 2} ${n * 0.49}) scale(${n * k / 400})">${clock()}</g>`, NIGHT);
/** the clock on nothing, for Android's layered icon (kept inside the middle 61%) and the opening picture */
const bare = (n, k) => page(n, n, `<g transform="translate(${n / 2} ${n * 0.49}) scale(${n * k / 400})">${clock()}</g>`);
/** the opening picture: night, the clock small in the middle */
const splash = (w, h, k = 0.13) => page(w, h, glow(w, h) + `<g transform="translate(${w / 2} ${h / 2}) scale(${Math.min(w, h) * k / 400})">${clock()}</g>`, NIGHT);

(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const out = async (file, html, w, h, alpha) => { await p.setViewportSize({ width: w, height: h }); await p.setContent(html); await p.evaluate(() => document.fonts.ready); fs.mkdirSync(path.dirname(file), { recursive: true }); await p.screenshot({ path: file, omitBackground: !!alpha }); };
  const R = path.join(APP, 'resources');
  await out(path.join(R, 'icon-1024.png'), icon(1024), 1024, 1024);
  await out(path.join(R, 'icon-foreground-1024.png'), bare(1024, 0.27), 1024, 1024, true);
  await out(path.join(R, 'splash-2732.png'), splash(2732, 2732, 0.06), 2732, 2732);   // Apple fills the screen with this square, so the clock is drawn small
  // ---- Apple
  const I = path.join(APP, 'ios/App/App/Assets.xcassets');
  if (fs.existsSync(I)) {
    await out(path.join(I, 'AppIcon.appiconset/AppIcon-512@2x.png'), icon(1024), 1024, 1024);
    for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) fs.copyFileSync(path.join(R, 'splash-2732.png'), path.join(I, 'Splash.imageset', f));
  }
  // ---- Android
  const A = path.join(APP, 'android/app/src/main/res');
  if (fs.existsSync(A)) {
    for (const [d, s] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
      const n = Math.round(48 * s), f = Math.round(108 * s);
      await out(path.join(A, `mipmap-${d}/ic_launcher.png`), icon(n), n, n);
      await out(path.join(A, `mipmap-${d}/ic_launcher_round.png`), page(n, n, `<defs><clipPath id="c"><circle cx="${n / 2}" cy="${n / 2}" r="${n / 2}"/></clipPath></defs><g clip-path="url(#c)">${glow(n, n)}<g transform="translate(${n / 2} ${n * 0.49}) scale(${n * 0.36 / 400})">${clock()}</g></g>`), n, n, true);
      await out(path.join(A, `mipmap-${d}/ic_launcher_foreground.png`), bare(f, 0.27), f, f, true);
    }
    // the opening picture: Android 12 and later draw an icon on a plain colour (the clock sits inside the middle two thirds)
    await out(path.join(A, 'drawable-xxxhdpi/splash_icon.png'), bare(1152, 0.2), 1152, 1152, true);
    for (const [d, w, h] of [['drawable', 480, 320], ['drawable-land-mdpi', 480, 320], ['drawable-land-hdpi', 800, 480], ['drawable-land-xhdpi', 1280, 720], ['drawable-land-xxhdpi', 1600, 960], ['drawable-land-xxxhdpi', 1920, 1280],
      ['drawable-port-mdpi', 320, 480], ['drawable-port-hdpi', 480, 800], ['drawable-port-xhdpi', 720, 1280], ['drawable-port-xxhdpi', 960, 1600], ['drawable-port-xxxhdpi', 1280, 1920]]) await out(path.join(A, d, 'splash.png'), splash(w, h), w, h);
  }
  // ---- the web pages (home-screen icon) and the page's own loading picture
  const W = process.env.WEBOUT || path.join(R, 'web'); fs.mkdirSync(W, { recursive: true });
  await out(path.join(W, 'icon-180.png'), icon(180), 180, 180);
  await out(path.join(W, 'icon-192.png'), icon(192), 192, 192);
  await out(path.join(W, 'icon-512.png'), icon(512), 512, 512);
  await out(path.join(W, 'clock-256.png'), bare(256, 0.44), 256, 256, true);
  await b.close(); console.log('icons written');
})();
