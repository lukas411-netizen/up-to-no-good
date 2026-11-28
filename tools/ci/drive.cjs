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
const sh = (cmd, opt = {}) => { try { return execSync(cmd, { stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 256 << 20, timeout: 120000, ...opt }).toString(); } catch (e) { console.log('  (command failed: ' + cmd.slice(0, 80) + ' :: ' + String(e.stderr || e.message).slice(0, 200) + ')'); return ''; } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const said = [];            // every SELFTEST line, in order
let iosLog = '', iosProc = null;

const dev = os === 'android' ? {
  start() { sh(`adb shell am start -n ${PKG}/.MainActivity`); },
  stop() { sh(`adb shell am force-stop ${PKG}`); },
  shot(name) { const f = path.join(OUT, `android-${name}.png`); spawnSync('sh', ['-c', `adb exec-out screencap -p > "${f}"`]); },
  key() { sh('adb shell input keyevent 4'); },
  async home() { sh('adb shell input keyevent 3'); await sleep(7000); this.shot('home-screen'); this.start(); },
  lines() { return sh('adb logcat -d -v brief').split('\n').filter((l) => l.includes('SELFTEST')).map((l) => l.slice(l.indexOf('SELFTEST'))); },
  finish() { fs.writeFileSync(path.join(OUT, 'android-device-log.txt'), sh('adb logcat -d -v time').split('\n').filter((l) => /Capacitor|chromium|AndroidRuntime|thirteenthhour|WebView|SplashScreen|FATAL/.test(l)).slice(-4000).join('\n')); },
} : {
  start() { iosProc = spawn('xcrun', ['simctl', 'launch', '--console-pty', sim, PKG], { stdio: ['ignore', 'pipe', 'pipe'] }); const add = (d) => { iosLog += d.toString(); }; iosProc.stdout.on('data', add); iosProc.stderr.on('data', add); },
  stop() { sh(`xcrun simctl terminate ${sim} ${PKG}`); try { iosProc && iosProc.kill(); } catch { /* gone */ } },
  shot(name) { sh(`xcrun simctl io ${sim} screenshot "${path.join(OUT, `ios-${name}.png`)}"`); },
  key() { /* no back key on Apple devices */ },
  async home() { sh(`xcrun simctl launch ${sim} com.apple.Preferences`); await sleep(7000); this.shot('home-screen'); sh(`xcrun simctl launch ${sim} ${PKG}`); },
  lines() { return iosLog.split(/\r?\n/).filter((l) => l.includes('SELFTEST')).map((l) => l.slice(l.indexOf('SELFTEST'))); },
  finish() { fs.writeFileSync(path.join(OUT, 'ios-device-log.txt'), iosLog.split(/\r?\n/).slice(-4000).join('\n')); },
};

(async () => {
  if (os === 'android') { sh('adb logcat -c'); sh('adb shell settings put system screen_off_timeout 1800000'); sh('adb shell input keyevent 82'); }
  dev.start(); const t0 = Date.now(); let seen = 0, done = false, lastWord = Date.now(), timed = 0, restarts = 0;
  await sleep(4000); dev.shot('0-opening');
  while (!done && Date.now() - t0 < 40 * 60000) {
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
  dev.shot('99-end'); dev.finish(); if (os === 'ios') dev.stop();
  const pass = said.filter((l) => l.startsWith('PASS')).length, fails = said.filter((l) => l.startsWith('FAIL'));
  const sum = [`${os}: ${pass} passed, ${fails.length} failed, ${done ? 'finished' : 'DID NOT FINISH'}, ${restarts} restart(s), ${Math.round((Date.now() - t0) / 1000)} s`, ...said].join('\n');
  fs.writeFileSync(path.join(OUT, `${os}-selftest.txt`), sum + '\n'); console.log('\n' + sum.split('\n')[0]);
  process.exit(done && !fails.length ? 0 : 1);
})();
