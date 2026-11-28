// Drives the self-test (tools/ci/selftest.js) from outside the app, on the cloud's test devices (ship round 8).
//   node tools/ci/drive.cjs android <outdir>            (an emulator is running, the test build is installed)
//   node tools/ci/drive.cjs ios <outdir> <simulator id> (the simulator is booted, the test build is installed)
// It starts the app, reads what the self-test says in the device log, and does the things only the outside can do:
// screenshots, the Android back key, a trip to the home screen and back, and a full stop and restart.
const { execSync, spawn, spawnSync } = require('child_process');
const fs = require('fs'), path = require('path');
const [os, outArg, sim] = process.argv.slice(2);
const OUT = path.resolve(outArg || 'shots'); fs.mkdirSync(OUT, { recursive: true });
const PKG = 'com.thirteenthhour.game';
const sh = (cmd, opt = {}) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 << 20, timeout: 120000, killSignal: 'SIGKILL', ...opt }).toString(); } catch (e) { console.log('  (command failed: ' + cmd.slice(0, 80) + ' :: ' + String(e.stderr || e.message).slice(0, 200) + ')'); return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// A picture must never hold the test up: the cloud's test iPad can take a minute over one, or never answer at all.
// Pictures are taken one after another in the background, each given 40 s, and the test goes on meanwhile.
let shooting = Promise.resolve();
const bg = (cmd, args, ms = 40000) => { shooting = shooting.then(() => new Promise((res) => { let p; try { p = spawn(cmd, args, { stdio: 'ignore' }); } catch { return res(); } const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* gone */ } console.log('  (no picture: ' + String(args[args.length - 1]).split('/').pop() + ')'); }, ms); p.on('exit', () => { clearTimeout(t); res(); }); p.on('error', () => { clearTimeout(t); res(); }); })); };
const said = [];            // every SELFTEST line, in order
let iosLog = '', iosProc = null;
// Android: the device log is a ring that forgets its oldest lines, so it is listened to as it is written (never read
// back as a whole): the self-test's words are kept here, and anything that smells of a crash goes to the device log file.
const andSaid = [], andLog = []; let andProc = null, andRest = '', andStop = false;
function andListen() {
  andProc = spawn('adb', ['logcat', '-v', 'time', '-T', '1'], { stdio: ['ignore', 'pipe', 'ignore'] });
  andProc.stdout.on('data', (d) => {
    const parts = (andRest + d.toString()).split('\n'); andRest = parts.pop();
    for (const l of parts) {
      if (l.includes('SELFTEST')) andSaid.push(l.slice(l.indexOf('SELFTEST')));
      if (/Capacitor|chromium|AndroidRuntime|thirteenthhour|SplashScreen|FATAL|lowmemorykiller|Render process|has died|ANR in|Force finishing/.test(l)) andLog.push(l.slice(0, 600));
    }
    if (andLog.length > 20000) andLog.splice(0, 10000);
  });
  andProc.on('exit', () => { if (!andStop) setTimeout(andListen, 2000); });
  andProc.on('error', () => {});
}

const dev = os === 'android' ? {
  start() { sh(`adb shell am start -n ${PKG}/.MainActivity`); },
  stop() { sh(`adb shell am force-stop ${PKG}`); },
  shot(name) { const f = path.join(OUT, `android-${name}.png`); spawnSync('sh', ['-c', `adb exec-out screencap -p > "${f}"`], { timeout: 40000, killSignal: 'SIGKILL' }); },
  key() { sh('adb shell input keyevent 4'); },
  async home() { sh('adb shell input keyevent 3'); await sleep(7000); this.shot('home-screen'); this.start(); },
  lines() { return andSaid; },
  finish() { try { andProc && andProc.kill(); } catch { /* gone */ } fs.writeFileSync(path.join(OUT, 'android-device-log.txt'), andLog.slice(-6000).join('\n')); },
} : {
  start() { iosProc = spawn('xcrun', ['simctl', 'launch', '--console-pty', sim, PKG], { stdio: ['ignore', 'pipe', 'pipe'] }); const add = (d) => { iosLog += d.toString(); }; iosProc.stdout.on('data', add); iosProc.stderr.on('data', add); },
  stop() { sh(`xcrun simctl terminate ${sim} ${PKG}`); try { iosProc && iosProc.kill(); } catch { /* gone */ } },
  shot(name) { bg('xcrun', ['simctl', 'io', sim, 'screenshot', path.join(OUT, `ios-${name}.png`)]); },
  key() { /* no back key on Apple devices */ },
  async home() { sh(`xcrun simctl launch ${sim} com.apple.Preferences`); await sleep(7000); this.shot('home-screen'); sh(`xcrun simctl launch ${sim} ${PKG}`); },
  lines() { return iosLog.split(/\r?\n/).filter((l) => l.includes('SELFTEST')).map((l) => l.slice(l.indexOf('SELFTEST'))); },
  finish() { fs.writeFileSync(path.join(OUT, 'ios-device-log.txt'), iosLog.split(/\r?\n/).slice(-4000).join('\n')); },
};

(async () => {
  if (os === 'android') { sh('adb logcat -G 16M'); sh('adb logcat -c'); sh('adb shell settings put system screen_off_timeout 1800000'); sh('adb shell settings put global hide_error_dialogs 1');   /* the slow test tablet's own "Pixel Launcher isn't responding" box sat on the game and swallowed the back key */ sh('adb shell input keyevent 82'); andListen(); await sleep(1500); }
  dev.start(); const t0 = Date.now(); let seen = 0, done = false, lastWord = Date.now(), timed = 0, restarts = 0;
  await sleep(4000); dev.shot('0-opening');
  while (!done && Date.now() - t0 < 60 * 60000) {
    await sleep(1500);
    const all = dev.lines();
    for (; seen < all.length; seen++) {
      const line = all[seen].replace(/^SELFTEST /, '').trim(); said.push(line); lastWord = Date.now();
      console.log(`[${String(Math.round((Date.now() - t0) / 1000)).padStart(4)}s] ${line}`);
      const [word, arg] = line.split(' ');
      if (word === 'SHOT') dev.shot(arg);
      else if (word === 'KEY') dev.key();
      else if (word === 'HOME') await dev.home();
      else if (word === 'RESTART') { await sleep(2500); dev.stop(); await sleep(3000); if (os === 'android') { /* the log keeps its lines across the restart */ } dev.start(); restarts++; }
      else if (word === 'DONE') done = true;
    }
    // a picture every so often while nothing is being said, so a stuck run can be seen
    if (Date.now() - lastWord > 45000 && timed < 12) { dev.shot('quiet-' + (++timed)); lastWord = Date.now(); }
    if (Date.now() - lastWord > 6 * 60000 && timed >= 12) break;
  }
  dev.shot('99-end'); await Promise.race([shooting, sleep(90000)]); andStop = true; dev.finish(); if (os === 'ios') dev.stop();
  const pass = said.filter((l) => l.startsWith('PASS')).length, fails = said.filter((l) => l.startsWith('FAIL'));
  const sum = [`${os}: ${pass} passed, ${fails.length} failed, ${done ? 'finished' : 'DID NOT FINISH'}, ${restarts} restart(s), ${Math.round((Date.now() - t0) / 1000)} s`, ...said].join('\n');
  fs.writeFileSync(path.join(OUT, `${os}-selftest.txt`), sum + '\n'); console.log('\n' + sum.split('\n')[0]);
  process.exit(done && !fails.length ? 0 : 1);
})();
