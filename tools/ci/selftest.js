// The self-test that runs INSIDE the real app on the cloud's test tablet and test iPad (ship round 8).
// It is never part of the app that ships: the build workflow copies it into a test copy of the bundle and adds one
// <script> line to the two pages. It plays like a player would (through the game's own test hooks), writes one line
// per check to the console (the native side passes those to the device log, where tools/ci/drive.cjs reads them),
// and asks the driver for screenshots, the Android back key, a trip to the home screen, and a full restart.
// Where it is in the test is kept in the app's own storage, because the page's storage is emptied on purpose half way.
(function () {
  var cap = window.Capacitor; if (!cap || !cap.Plugins || !cap.Plugins.Preferences) { console.log('SELFTEST FAIL no native side on this page'); return; }
  var P = cap.Plugins.Preferences, OS = cap.getPlatform ? cap.getPlatform() : '?', COUCH = /\/couch\//.test(location.pathname);
  var say = function (m) { console.log('SELFTEST ' + m); };
  var ok = function (c, m) { say((c ? 'PASS ' : 'FAIL ') + m); return c; };
  var sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var until = function (fn, ms, what) { var t0 = Date.now(); return new Promise(function (res) { (function go() { var v = false; try { v = fn(); } catch (e) { v = false; } if (v) return res(true); if (Date.now() - t0 > ms) { say('FAIL timed out waiting for ' + what); return res(false); } setTimeout(go, 250); })(); }); };
  var shot = function (name) { say('SHOT ' + name); return sleep(5000); };
  var step = function () { return P.get({ key: 'selftest.step' }).then(function (r) { return Number(r.value || 0); }); };
  var setStep = function (n) { return P.set({ key: 'selftest.step', value: String(n) }); };
  var rawGet = Storage.prototype.getItem, rawSet = Storage.prototype.setItem;      // taken before the game wraps them
  // the cloud devices have no real graphics chip: start the game on its lightest drawing setting
  try { rawSet.call(localStorage, 'tth.kmhouse.perf.v1', JSON.stringify({ t: 3, d: Date.now() })); } catch (e) { /* fine */ }
  window.addEventListener('error', function (e) { say('FAIL page error: ' + (e.message || e)); });
  window.addEventListener('unhandledrejection', function (e) { say('NOTE unhandled: ' + String(e.reason && e.reason.message || e.reason).slice(0, 160)); });
  var loaded = function () { var l = document.getElementById('loading'); return !!l && l.classList.contains('hidden') && !!window.__r8; };
  var css = function (v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); };
  var probe = function (side) { var d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;padding-' + side + ':var(--safe-' + ({ top: 'top', bottom: 'bot', left: 'l', right: 'r' })[side] + ')'; document.body.appendChild(d); var v = getComputedStyle(d)['padding' + side[0].toUpperCase() + side.slice(1)]; d.remove(); return v; };
  var facts = function () {
    var gl = ''; try { var c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); var x = g && g.getExtension('WEBGL_debug_renderer_info'); gl = g ? (x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'webgl ok') : 'NO WEBGL'; } catch (e) { gl = 'webgl error'; }
    say('INFO os=' + OS + ' screen=' + innerWidth + 'x' + innerHeight + ' dpr=' + devicePixelRatio + ' gl=' + gl);
    say('INFO ua=' + navigator.userAgent);
    say('INFO safe top=' + probe('top') + ' bottom=' + probe('bottom') + ' left=' + probe('left') + ' right=' + probe('right') + ' native-top=' + (css('--safe-area-inset-top') || 'unset') + ' native-bottom=' + (css('--safe-area-inset-bottom') || 'unset'));
    say('INFO plugins=' + Object.keys(cap.Plugins).join(','));
    say('INFO fonts=' + ['Fraunces', 'Nunito', 'Caveat'].map(function (f) { return f + ':' + document.fonts.check('16px "' + f + '"'); }).join(' '));
  };
  var titleNames = function () { return [].map.call(document.querySelectorAll('#title .pick b'), function (x) { return x.textContent; }).join(','); };
  // Is everything the page has saved also in the app's own storage, word for word? The copy follows a quarter of a
  // second behind each save, and the slow test devices save their own "that was slow" notes every second or so, so
  // each name is looked at on its own: the app's copy is read, then the page's value at that same moment, and a name
  // that differs is looked at again (up to twelve times) before it is called different.
  // The freeze log is not part of the game: on this slow test tablet nearly every frame counts as a freeze, so the log is rewritten
  // several times a second and its copy is always a write or two behind. For that one name the copy passes when its newest entry is
  // within two minutes of the page's newest (it is following, not stuck). Every other name must match word for word.
  var newestAt = function (v) { try { var a = JSON.parse(v), m = 0; for (var i = 0; i < a.length; i++) if (a[i] && a[i].at > m) m = a[i].at; return m; } catch (e) { return -1; } };
  var sameOnce = function (k) { return P.get({ key: k }).then(function (g) { var here = rawGet.call(localStorage, k);
    if (g.value == null) return 'miss'; if (g.value === here) return '';
    if (/freezes\.v1$/.test(k)) { var a = newestAt(g.value), b = newestAt(here); return a > 0 && b > 0 && Math.abs(a - b) < 120000 ? '' : 'diff'; }
    return 'diff'; }); };
  var mirrored = async function (tries) {
    var r = await P.keys(), names = [], miss = [], diff = [];
    for (var i = 0; i < localStorage.length; i++) names.push(localStorage.key(i));
    for (var n = 0; n < names.length; n++) {
      var bad = '';
      for (var t = 0; t < (tries || 1); t++) { bad = await sameOnce(names[n]); if (!bad) break; await sleep(450 + 130 * t); }
      if (bad === 'miss') miss.push(names[n]); else if (bad) diff.push(names[n]);
    }
    return { n: names.length, kept: r.keys.length, miss: miss, diff: diff };
  };
  var settled = function () { return mirrored(12); };
  var skipStory = function () { var s = document.querySelector('#kmIntro .skip'); if (s) s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); return !!s; };

  async function house(n) {
    say('STEP ' + n + ' house ' + location.pathname + location.search);
    if (!(await until(loaded, 600000, 'the house to load'))) return;
    say('INFO keep=' + __r8.keep + ' app=' + __r8.APP + ' loaded after ' + Math.round(performance.now()) + ' ms');
    if (n === 0) {
      facts();
      ok(__r8.APP === true, 'the game knows it is inside the app');
      ok(__r8.keep === 'fresh', 'first start is a fresh game (' + __r8.keep + ')');
      await until(function () { return document.querySelector('#title.on'); }, 180000, 'the title'); await sleep(2500);
      await shot('1-title');
      ok(!!document.querySelector('#title .begin') && !/Keira|Mila/.test(document.body.innerText), 'the title has Begin and no ready-made pair');
      document.querySelector('#title [data-p=make]').click();
      await until(function () { return document.querySelector('#makerP.on'); }, 120000, 'the maker'); await sleep(3000);
      var m = document.getElementById('makerP').__m;
      m.set('keira', { name: 'Sam', boy: true, hair: 'fair', skin: 'deep', build: 0 }); await sleep(1500);
      await shot('2-maker');
      document.querySelector('#makerP .go').click(); await sleep(800);
      m.set('mila', { name: 'Ada', boy: false, hair: 'red', skin: 'light', build: 1 }); await sleep(1500);
      await setStep(1);
      document.querySelector('#makerP .go').click();      // saves and loads the page again
      return;
    }
    if (n === 1) {
      ok(__r8.keep === 'whole', 'second start: the page storage is whole (' + __r8.keep + ')');
      await until(function () { return document.querySelector('#title.on'); }, 180000, 'the title'); await sleep(1500);
      ok(titleNames() === 'Sam,Ada', 'the title offers the two kids that were made (' + titleNames() + ')');
      document.querySelector('#title .pick button[data-p=keira]').click();
      await until(function () { return document.getElementById('kmIntro'); }, 120000, 'the first story'); await sleep(6000);
      await shot('3-story');
      ok(skipStory(), 'the first story has its Skip button');
      await until(function () { return !document.getElementById('kmIntro') && !__h.busy && !document.getElementById('title'); }, 400000, 'the house after the story'); await sleep(4000);
      await shot('4-house');
      // the cloud's test tablet draws a frame or two a second, so the stick is held until the kid has moved, not for a set time
      var x0 = __h.me.root.position.x; __h.setStick(1, 0.2);
      var walked = await until(function () { return Math.abs(__h.me.root.position.x - x0) > 0.3; }, 90000, 'the kid to move'); __h.setStick(null); await sleep(800);
      ok(walked, 'the kid walks with the stick');
      __h.openNotebook('todo'); await sleep(1500); await shot('5-notebook');
      if (OS === 'android') {
        say('KEY back'); await until(function () { return document.getElementById('nbP').classList.contains('hidden'); }, 60000, 'the back key to close the notebook');
        ok(document.getElementById('nbP').classList.contains('hidden'), 'the Android back key closes the notebook');
      } else { ok(__r8.backOnce() && document.getElementById('nbP').classList.contains('hidden'), 'back closes the notebook (no back key on this device, asked directly)'); }
      __h.openNotebook('how'); await sleep(1500); await shot('6-settings');
      // ship round 9: the grown-ups' page, and the native side's one plugin of our own
      var gb = document.querySelector('#nbP [data-act=grown]'); if (gb) gb.click(); await sleep(1500); await shot('6b-grownups');
      var gp = document.getElementById('grownP');
      ok(!!gp && /collects nothing/i.test(gp.innerText) && /version \d/.test(gp.innerText), 'Settings opens the grown-ups page (privacy and version)');
      ok(!gp || !gp.querySelector('.rate'), 'no rating button before the story is finished');
      if (OS === 'android') {
        say('KEY back'); await until(function () { return !document.getElementById('grownP'); }, 60000, 'the back key to close the grown-ups page');
        ok(!document.getElementById('grownP') && !document.getElementById('nbP').classList.contains('hidden'), 'the Android back key closes the grown-ups page and leaves the notebook open');
      } else { __r8.backOnce(); ok(!document.getElementById('grownP'), 'back closes the grown-ups page (asked directly)'); }
      ok(!!cap.Plugins.Store && __r9.canRate(), 'the store plugin is in the app');
      var ag = await __r9.ageCheck(); say('INFO age check=' + ag);
      ok(/^(none|asked|shared|declined|off)$/.test(ag), 'the age check ran and told the page one word and no age (' + ag + ')');
      document.getElementById('nbClose').click();
      await sleep(1500);
      var s = await settled(); say('INFO saved names=' + s.n + ' kept in app storage=' + s.kept);
      ok(s.n >= 4 && !s.miss.length && !s.diff.length, 'everything saved is in the app\'s own storage, word for word' + (s.miss.length + s.diff.length ? ' missing=' + s.miss.join(' ') + ' different=' + s.diff.join(' ') : ''));
      ok(/Sam/.test(rawGet.call(localStorage, 'tth.kmhouse.v1') || ''), 'the house save holds the kids');
      // now what a tablet may do behind the game's back: empty the page's storage. Then a full restart.
      await setStep(2);
      Storage.prototype.clear.call(localStorage);
      ok(localStorage.length === 0, 'the page storage is emptied');
      say('RESTART');
      return;
    }
    if (n === 2) {
      ok(/^restored \d+/.test(__r8.keep), 'after the wipe and a restart the save was put back (' + __r8.keep + ')');
      await until(function () { return document.querySelector('#title.on'); }, 180000, 'the title'); await sleep(2000);
      ok(titleNames() === 'Sam,Ada', 'the title offers Sam and Ada again (' + titleNames() + ')');
      await shot('7-restored');
      document.querySelector('#title .pick button[data-p=keira]').click();
      await sleep(1500); skipStory();
      await until(function () { return !document.getElementById('kmIntro') && !__h.busy && !document.getElementById('title'); }, 400000, 'the house'); await sleep(2000);
      // going to the home screen and back: the game sleeps and wakes
      say('HOME'); await until(function () { return __r8.asleep; }, 90000, 'the game to fall asleep in the background');
      var slept = __r8.asleep; await until(function () { return !__r8.asleep; }, 120000, 'the game to wake');
      ok(slept && !__r8.asleep, 'the game sleeps in the background and wakes when it comes back');
      await sleep(1500);
      await setStep(3);
      try { sessionStorage.setItem('km_went', '1'); } catch (e) { /* */ }
      location.href = __r8.jumper + '?from=house&hero=keira';
      return;
    }
    if (n === 4) {
      await sleep(4000);
      ok(!document.getElementById('title'), 'home from Couch World: no title, the kids climb out of the couch');
      await shot('11-home');
      var s2 = await settled();
      ok(!s2.miss.length && !s2.diff.length, 'app storage still matches after Couch World (' + s2.n + ' names)' + (s2.miss.length + s2.diff.length ? ' missing=' + s2.miss.join(' ') + ' different=' + s2.diff.join(' ') : ''));
      await setStep(5);
      say('DONE');
      return;
    }
    say('DONE');
  }

  async function couch(n) {
    say('STEP ' + n + ' couch ' + location.pathname + location.search);
    if (n !== 3) { say('NOTE couch page opened at step ' + n); return; }
    if (!(await until(function () { return !!window.__r8; }, 600000, 'Couch World to load'))) return;
    ok(__r8.APP === true, 'Couch World is inside the same app');
    var menuUp = function () { var m = document.getElementById('menu'); return !!m && !m.classList.contains('hidden'); };
    await sleep(9000); await shot('8-couch-story');
    if (!menuUp()) {
      if (OS === 'android') { say('KEY back'); } else { __r8.backOnce(); }
      await until(menuUp, 180000, 'the Couch World start screen after skipping the story');
    }
    ok(/\/couch\//.test(location.pathname) && menuUp(), 'back skips the Couch World story and stays in Couch World');
    await sleep(2500); await shot('9-couch-start');
    document.getElementById('play').click(); await sleep(5000);
    await shot('10-couch-run');
    var wentAway = document.hidden; document.addEventListener('visibilitychange', function () { if (document.hidden) wentAway = true; });
    say('HOME'); await sleep(1500);
    var paused = function () { return !document.getElementById('paused').classList.contains('hidden'); };
    await until(paused, 120000, 'the run to pause in the background');
    ok(paused(), 'going to the home screen pauses the run');
    // the run pauses the moment the app leaves the screen, and the page goes on working behind the home screen: wait until
    // the app is back in front before pressing anything, or the next key goes to the home screen instead
    try { await until(function () { if (document.hidden) wentAway = true; return wentAway && !document.hidden; }, 120000, 'the app to come back to the front'); } catch (e) { say('INFO the app coming back was not seen: ' + e); }
    await sleep(5000);
    document.getElementById('quit').click(); await sleep(2500);
    await setStep(4);
    if (OS === 'android') { say('KEY back'); await sleep(45000); say('FAIL the back key on the start screen did not go home'); }
    else { __r8.backOnce(); }
  }

  var go = function () { step().then(function (n) { return COUCH ? couch(n) : house(n); }).catch(function (e) { say('FAIL self-test crashed: ' + (e && e.message || e)); say('DONE'); }); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
