// La Banda del Contenedor — UI layer: DOM, input, loop, save/load, settings, notifications.
// Pure logic lives in engine.js (Engine.*); text lives in i18n.js (t()); audio in music.js (Music).
(function () {
  'use strict';

  const { CONFIG, RESOURCES, CREATURES, RECIPES, RESEARCH, TSHOP, GSHOP, MONUMENT, CHALLENGES, EVENTS, ACHIEVEMENTS } = DATA;
  const STEP = 1 / (CONFIG.TICK_HZ || 10);
  const RENDER_MS = 100;
  const TABS = ['gang', 'workshop', 'research', 'feast', 'harvest', 'challenges', 'achievements', 'stats', 'options', 'feedback'];
  const THEMES = ['noche', 'farola', 'amanecer', 'contraste'];

  // ---------------------------------------------------------------- icons
  // One line-icon set (lucide paths, 24×24, stroke 1.5, currentColor). data.js keeps its emoji
  // for other tools; the interface never shows them.
  const LUCIDE = {
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/>',
    shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
    newspaper: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/>',
    gem: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>',
    citrus: '<path d="M21.66 17.67a1.08 1.08 0 0 1-.04 1.6A12 12 0 0 1 4.73 2.38a1.1 1.1 0 0 1 1.61-.04z"/><path d="M19.65 15.66A8 8 0 0 1 8.35 4.34"/><path d="m14 10-5.5 5.5"/><path d="M14 17.85V10H6.15"/>',
    grape: '<path d="M22 5V2l-5.89 5.89"/><circle cx="16.6" cy="15.89" r="3"/><circle cx="8.11" cy="7.4" r="3"/><circle cx="12.35" cy="11.65" r="3"/><circle cx="13.91" cy="5.85" r="3"/><circle cx="18.15" cy="10.09" r="3"/><circle cx="6.56" cy="13.2" r="3"/><circle cx="10.8" cy="17.44" r="3"/><circle cx="5" cy="19" r="3"/>',
    target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
    lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    crown: '<path d="m2 4 3 12h14l3-12-6 7-4-7-4 7-6-7zm3 16h14"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    hourglass: '<path d="M5 22h14"/><path d="M5 2h14"/><path d="M17 22v-4.172a2 2 0 0 0-.586-1.414L12 12l-4.414 4.414A2 2 0 0 0 7 17.828V22"/><path d="M7 2v4.172a2 2 0 0 0 .586 1.414L12 12l4.414-4.414A2 2 0 0 0 17 6.172V2"/>',
    save: '<path d="M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7"/><path d="M7 3v4a1 1 0 0 0 1 1h7"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
    copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
    flag: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>',
    wine: '<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
    package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z"/><path d="M8 14v.5"/><path d="M16 14v.5"/><path d="M11.25 16.25h1.5L12 17l-.75-.75Z"/>',
    rain: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M16 14v6"/><path d="M8 14v6"/><path d="M12 16v6"/>',
    info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
    utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  };
  // Flat creature portraits (32×32), one style: plain shapes, three or four flat tones each.
  const PORTRAIT = {
    raccoon: '<ellipse cx="8.5" cy="9" rx="4" ry="4.4" fill="#5b5f66"/><ellipse cx="23.5" cy="9" rx="4" ry="4.4" fill="#5b5f66"/><ellipse cx="8.5" cy="9.4" rx="2" ry="2.4" fill="#2a2c30"/><ellipse cx="23.5" cy="9.4" rx="2" ry="2.4" fill="#2a2c30"/><ellipse cx="16" cy="18" rx="12" ry="10" fill="#9097a0"/><ellipse cx="11.5" cy="14.2" rx="4" ry="2" fill="#ecebe6"/><ellipse cx="20.5" cy="14.2" rx="4" ry="2" fill="#ecebe6"/><path d="M4.4 18c3-4 7.6-4 11.6-1.6 4-2.4 8.6-2.4 11.6 1.6-2 3-5 3.6-7.6 3.1-2-.4-3-1.6-4-2.6-1 1-2 2.2-4 2.6-2.6.5-5.6-.1-7.6-3.1z" fill="#1c1d21"/><circle cx="11.5" cy="18" r="1.6" fill="#f4ecd8"/><circle cx="20.5" cy="18" r="1.6" fill="#f4ecd8"/><ellipse cx="16" cy="23.6" rx="4.6" ry="3.2" fill="#ecebe6"/><ellipse cx="16" cy="22.4" rx="1.8" ry="1.2" fill="#121214"/>',
    opossum: '<circle cx="8" cy="9" r="4.2" fill="#2b2c30"/><circle cx="24" cy="9" r="4.2" fill="#2b2c30"/><circle cx="8" cy="9.4" r="2" fill="#c98d93"/><circle cx="24" cy="9.4" r="2" fill="#c98d93"/><path d="M4 15c0-5 5.5-8 12-8s12 3 12 8c0 4-5 9-12 14C9 24 4 19 4 15z" fill="#e9e6df"/><path d="M6 13c2-3.5 6-5 10-5s8 1.5 10 5c-3-1-6-1.5-10-1.5S9 12 6 13z" fill="#a9adb4"/><circle cx="11.5" cy="15.6" r="1.7" fill="#121214"/><circle cx="20.5" cy="15.6" r="1.7" fill="#121214"/><ellipse cx="16" cy="27" rx="2" ry="1.4" fill="#d98a92"/>',
    skunk: '<circle cx="9" cy="9" r="3.6" fill="#2a2b30"/><circle cx="23" cy="9" r="3.6" fill="#2a2b30"/><ellipse cx="16" cy="18" rx="11.5" ry="10" fill="#2a2b30"/><path d="M16 6c-2 0-3 2-2.6 5L15 22h2l1.6-11C19 8 18 6 16 6z" fill="#f0eee9"/><circle cx="11" cy="18" r="1.6" fill="#f4ecd8"/><circle cx="21" cy="18" r="1.6" fill="#f4ecd8"/><ellipse cx="16" cy="24.4" rx="1.8" ry="1.2" fill="#6a6c72"/>',
  };
  const RES_ICON = { trash: 'trash', clothes: 'shirt', paper: 'newspaper', glass: 'gem', tangerine: 'citrus', grape: 'grape' };
  const EV_ICON = {
    abandonedHouse: 'home', lessRecycling: 'trash', brokenTruck: 'truck', newFriends: 'users', fleaMarket: 'bag',
    parkParty: 'wine', fullMoon: 'moon', neighbourMoving: 'package', animalControl: 'alert', recyclingDay: 'refresh',
    orangeCat: 'cat', storm: 'rain',
  };
  function icon(name, cls) {
    const s = document.createElement('span');
    s.className = 'ico' + (cls ? ' ' + cls : '');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' + (LUCIDE[name] || '') + '</svg>';
    return s;
  }
  function portrait(id, cls) {
    const s = document.createElement('span');
    s.className = 'portrait' + (cls ? ' ' + cls : '');
    s.setAttribute('aria-hidden', 'true');
    s.innerHTML = '<svg viewBox="0 0 32 32" width="100%" height="100%">' + (PORTRAIT[id] || '') + '</svg>';
    return s;
  }
  function resIcon(id, cls) { return PORTRAIT[id] ? portrait(id, cls) : icon(RES_ICON[id] || 'trash', cls); }
  const EV = Object.fromEntries(EVENTS.map(e => [e.id, e]));
  const REC = Object.fromEntries(RECIPES.map(r => [r.id, r]));
  const RES_T = Object.fromEntries(RESEARCH.map(r => [r.id, r]));
  const CH = Object.fromEntries(CHALLENGES.map(c => [c.id, c]));

  // ---------------------------------------------------------------- helpers
  const $ = (id) => document.getElementById(id);
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tr(key, params) {
    return (typeof t === 'function') ? t(key, params) : key;
  }
  // Numbers on screen: at most three significant figures with a suffix, and the decimal separator
  // of the current language (es uses a comma, like its copy does).
  //   F(n)  for text: trailing zeros dropped, so it reads well inside a sentence (2K, 2.5K, 12.3K, 1.23M, 1.5e6)
  //   FC(n) for live counters: fixed precision (2.00K, 2.50K), so a ticking number keeps its width
  function dec(s) { return settings.lang === 'es' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s; }
  function sig3(n) {
    let s = Engine.fmt(n, settings.notation);
    const m = /^(-?)(\d+)\.(\d+)([A-Za-z]+)$/.exec(s);
    if (m) {
      const L = m[2].length;
      const frac = L >= 3 ? '' : m[3].slice(0, 3 - L);
      s = m[1] + m[2] + (frac ? '.' + frac : '') + m[4];
    }
    return s;
  }
  function trimZeros(s) { return s.replace(/^(-?\d+)\.(\d*?)0+(?=\D|$)/, (m, a, b) => (b ? a + '.' + b : a)); }
  function F(n) { return dec(trimZeros(sig3(n))); }
  function FC(n) { return dec(sig3(n)); }
  function FT(sec) { return Engine.fmtTime(Math.max(0, sec)); }
  function fmtMult(x) {
    if (x < 10) return dec((Math.round(x * 100) / 100).toString());
    return F(x);
  }
  function sfx(name) { try { if (typeof Music !== 'undefined' && Music.sfx) Music.sfx(name); } catch (e) { /* audio is optional */ } }
  function musicCall(fn, arg) { try { if (typeof Music !== 'undefined' && Music[fn]) Music[fn](arg); } catch (e) { /* ignore */ } }

  function h(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function btn(cls, text, onClick) {
    const b = h('button', cls, text);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }
  // Minimal-diff setters: only touch the DOM when the value actually changed.
  function setText(node, s) { if (node._t !== s) { node._t = s; node.textContent = s; } }
  function setTitle(node, s) { if (node._ti !== s) { node._ti = s; node.title = s; } }
  function setFlag(node, cls, on) { on = !!on; if (node['_c_' + cls] !== on) { node['_c_' + cls] = on; node.classList.toggle(cls, on); } }
  function setHidden(node, hide) { hide = !!hide; if (node._h !== hide) { node._h = hide; node.hidden = hide; } }
  function setBar(fill, frac) {
    const w = Math.round(Math.max(0, Math.min(1, frac || 0)) * 1000) / 10;
    if (fill._w !== w) { fill._w = w; fill.style.width = w + '%'; }
  }
  function setMode(node, m) { if (node.dataset.mode !== m) node.dataset.mode = m; }
  function bar(cls) { const b = h('div', 'bar ' + (cls || '')); const f = h('div', 'fill'); b.appendChild(f); b._fill = f; return b; }
  function gainsText(obj) {
    if (!obj) return '';
    return Object.keys(obj).filter(k => obj[k]).map(k => F(obj[k]) + ' ' + thingName(k)).join(' · ');
  }
  function thingName(k) {
    const key = RESOURCES.some(r => r.id === k) ? 'res.' + k + '.name' : 'creature.' + k + '.name';
    const s = tr(key);
    return s === key ? k : s.toLowerCase();
  }
  function L(id) { return Engine.restrict(state).noResearch ? 0 : (state.research[id] || 0); }

  // ---------------------------------------------------------------- settings
  function defaultSettings() {
    // English is always the default; players can switch to Spanish in Options.
    return { lang: 'en', theme: 'noche', musicVolume: 30, sfxVolume: 50, notation: 'suffix', buyAmount: 1, sortBy: 'cost', achSeen: null };
  }
  function loadSettings() {
    const d = defaultSettings();
    let s = null;
    let raw = null;
    try { raw = localStorage.getItem(CONFIG.SETTINGS_KEY); } catch (e) { raw = null; }
    hadSettings = raw != null;
    try { s = JSON.parse(raw); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') return d;
    const out = Object.assign({}, d);
    if (s.lang === 'es' || s.lang === 'en') out.lang = s.lang;
    if (THEMES.includes(s.theme)) out.theme = s.theme;
    if (Number.isFinite(s.musicVolume)) out.musicVolume = Math.max(0, Math.min(100, s.musicVolume));
    if (Number.isFinite(s.sfxVolume)) out.sfxVolume = Math.max(0, Math.min(100, s.sfxVolume));
    if (s.notation === 'sci' || s.notation === 'suffix') out.notation = s.notation;
    if (s.buyAmount === 1 || s.buyAmount === 10 || s.buyAmount === 'max') out.buyAmount = s.buyAmount;
    if (s.sortBy === 'cost' || s.sortBy === 'name') out.sortBy = s.sortBy;
    if (Array.isArray(s.achSeen)) out.achSeen = s.achSeen.filter(x => typeof x === 'string');
    return out;
  }
  function saveSettings() { try { localStorage.setItem(CONFIG.SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* storage full/blocked */ } }
  function applyLang() {
    try { if (typeof setLang === 'function') setLang(settings.lang); } catch (e) { /* ignore */ }
    document.documentElement.lang = settings.lang;
    document.title = tr('ui.title');
    document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = tr(n.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-aria]').forEach(n => { n.setAttribute('aria-label', tr(n.getAttribute('data-i18n-aria'))); });
    langVer++;
    requestAnimationFrame(measureChrome);
  }
  function applySettings() {
    document.documentElement.dataset.theme = settings.theme;
    musicCall('setVolume', settings.musicVolume / 100);
    musicCall('setSfxVolume', settings.sfxVolume / 100);
  }

  // ---------------------------------------------------------------- state
  let hadSettings = false;     // settings existed in storage at boot (first-run dialog otherwise)
  let hadSave = false;
  let settings = loadSettings();
  let state = null;
  let langVer = 0;
  let structVer = 0;           // bump to force every panel to rebuild
  let activeTab = 'gang';
  const knownTabs = new Set();  // tabs unlocked so far (for "new" dots)
  const newTabs = new Set();
  const seenResearch = new Set();
  let lastRunTime = 0;
  let lastTick = Date.now();
  let acc = 0;
  let lastRender = 0;
  let lastSaveAt = Date.now();
  let resetting = false;
  let wonShown = false;

  // ---------------------------------------------------------------- save / load
  function save(showIndicator) {
    if (resetting || !state) return;
    try {
      localStorage.setItem(CONFIG.SAVE_KEY, Engine.serialize(state));
      lastSaveAt = Date.now();
      if (showIndicator) flashSaved();
    } catch (e) { /* storage blocked */ }
  }
  function flashSaved() {
    const n = $('saveInd');
    n.textContent = tr('ui.saved');
    n.classList.remove('show'); void n.offsetWidth; n.classList.add('show');
  }
  function loadGame() {
    let raw = null;
    try { raw = localStorage.getItem(CONFIG.SAVE_KEY); } catch (e) { raw = null; }
    hadSave = raw != null;
    state = raw ? Engine.deserialize(raw) : Engine.newState();
    if (raw && state.lastSave > 0) applyOffline((Date.now() - state.lastSave) / 1000);
  }
  function applyOffline(seconds) {
    if (!(seconds > 0)) return;
    const res = Engine.offlineProgress(state, seconds);
    if (!res) return;
    handleNotices((Engine.checkAchievements(state) || []).map(id => ({ type: 'achievement', id })));
    const body = h('div', 'offline-body');
    body.appendChild(h('p', null, tr('notice.offlineBody', { time: FT(res.seconds), gain: F(res.trash), n: Math.round(res.efficiency * 100) })));
    const extra = gainsText({ trash: res.trash, clothes: res.clothes, paper: res.paper });
    if (extra) body.appendChild(h('p', 'gains', extra));
    showModal({ title: tr('notice.offlineTitle'), icon: 'moon', body, buttons: [{ label: tr('ui.close'), primary: true }] });
  }
  // The notification column sits under the header and goal bar on desktop.
  function measureChrome() {
    const g = $('goalbar');
    if (g) document.documentElement.style.setProperty('--top-h', Math.round(g.getBoundingClientRect().bottom) + 'px');
  }

  // ---------------------------------------------------------------- loop
  function frame() {
    const now = Date.now();
    const elapsed = (now - lastTick) / 1000;
    lastTick = now;
    if (elapsed >= (CONFIG.OFFLINE.minSeconds || 60)) {
      // The tab was asleep/hidden for a long time: treat it as offline time.
      acc = 0;
      applyOffline(elapsed);
    } else if (elapsed > 0) {
      acc += elapsed;
      let n = 0;
      while (acc >= STEP && n < 700) { step(STEP); acc -= STEP; n++; }
      if (n >= 700) acc = 0;
    }
    if (now - lastRender >= RENDER_MS) { lastRender = now; render(); }
    if (now - lastSaveAt >= CONFIG.AUTOSAVE_SECONDS * 1000) save(true);
    requestAnimationFrame(frame);
  }
  function step(dt) {
    const notices = Engine.tick(state, Math.min(1, dt), Math.random);
    if (notices && notices.length) handleNotices(notices);
  }

  // ---------------------------------------------------------------- notices
  function handleNotices(list) {
    for (const nt of list) {
      switch (nt.type) {
        case 'event': onEventNotice(nt); break;
        case 'eventMissed':
          removeGoodCard();
          toast(tr('events.missed') + (nt.id && EV[nt.id] ? ' · ' + tr('event.' + nt.id + '.title') : ''), '', 'hourglass');
          break;
        case 'eventClaimed': {
          removeGoodCard();
          const id = nt.id || (nt.data && nt.data.id);
          const g = nt.data && nt.data.gains ? gainsText(nt.data.gains) : '';
          toast(tr('events.autoClaimed') + (id ? ' · ' + tr('event.' + id + '.title') : '') + (g ? ' · ' + g : ''), 'good', EV_ICON[id] || 'check');
          sfx('claim');
          break;
        }
        case 'effectEnd': break;  // chips disappear on next render
        case 'skunkEnd': sfx('skunkOff'); break;
        case 'challengeDone':
          toast(tr('notice.challengeDone', { name: tr('challenge.' + nt.id + '.name') }), 'good', 'flag');
          sfx('challengeDone'); structVer++;
          // completing a challenge ends the run with an automatic Feast
          if (nt.data && nt.data.gain != null) {
            if (nt.data.gain > 0) toast(tr('notice.challengeFeast', { gain: F(nt.data.gain) }), 'tangerine', 'citrus');
            afterPrestige();
          }
          break;
        case 'achievement': {
          const a = ACHIEVEMENTS.find(x => x.id === nt.id);
          toast(tr('notice.achievement', { name: tr('ach.' + nt.id + '.name') }), 'ach', 'trophy');
          sfx('achievement');
          if (a && a.unlock) toast(tr('ach.unlocks', { name: tr('qol.' + a.unlock) }), 'ach', 'check');
          break;
        }
        case 'autoFeast':
          toast(tr('notice.autoFeast', { gain: F((nt.data && nt.data.gain) || 0) }), 'tangerine', 'citrus');
          sfx('feast'); afterPrestige();
          break;
        case 'won': showWon(); break;
        default: break;
      }
    }
  }

  // ---------------------------------------------------------------- events UI
  let goodCard = null;   // { node, id }
  const badCards = [];   // { node, id, born }

  function eventDescParams(id, extra) {
    const e = EV[id];
    const ef = e ? e.effect : {};
    const lucky = (state.gshop.luckyStreak || 0) >= 1 && e && e.kind === 'good';
    const p = { s: ef.duration ? Math.round(ef.duration * (lucky ? 1.5 : 1)) : 0, n: '', gain: '', x: '' };
    if (ef.mods) { const k = Object.keys(ef.mods)[0]; p.x = fmtMult(ef.mods[k]); }
    if (ef.fraction) p.n = Math.round(ef.fraction * 100);
    return Object.assign(p, extra || {});
  }
  function makeEventCard(id, kind) {
    const card = h('div', 'event-card ' + (kind === 'good' ? 'good' : 'bad'));
    const head = h('div', 'ev-head');
    head.appendChild(icon(EV_ICON[id] || 'alert', 'ev-icon'));
    head.appendChild(h('strong', 'ev-title', tr('event.' + id + '.title')));
    head.appendChild(h('span', 'status-dot'));
    card.appendChild(head);
    card._desc = h('p', 'ev-desc', tr('event.' + id + '.desc', eventDescParams(id)));
    card.appendChild(card._desc);
    card._info = h('p', 'ev-info', '');
    card.appendChild(card._info);
    card._bar = bar('small');
    card.appendChild(card._bar);
    return card;
  }
  function onEventNotice(nt) {
    const id = nt.id || (nt.data && nt.data.id);
    const kind = (nt.data && nt.data.kind) || (EV[id] && EV[id].kind) || 'good';
    if (kind === 'good') {
      sfx('eventGood');
      ensureGoodCard();
    } else {
      sfx('eventBad');
      addBadCard(id, nt.data);
    }
  }
  function ensureGoodCard() {
    const p = state.events.pending;
    if (!p) return;
    if (goodCard && goodCard.id === p.id) return;
    removeGoodCard();
    const card = makeEventCard(p.id, 'good');
    const claim = btn('btn primary ev-claim', tr('events.claim'), () => {
      const res = Engine.claimEvent(state);
      removeGoodCard();
      if (res) {
        sfx('claim');
        const g = gainsText(res.gains);
        toast(tr('event.' + res.id + '.title') + (g ? ' · ' + tr('events.gained', { n: g }) : ''), 'good', EV_ICON[res.id] || 'check');
      }
      renderTop();
    });
    card.appendChild(claim);
    goodCard = { node: card, id: p.id };
    $('eventStack').prepend(card);
    trimStack();
  }
  function removeGoodCard() {
    if (goodCard) { goodCard.node.remove(); goodCard = null; }
  }
  function addBadCard(id, data) {
    const card = makeEventCard(id, 'bad');
    const losses = data && (data.losses || (data.result && data.result.losses));
    if (losses && Object.keys(losses).length) {
      const lostTxt = gainsText(losses);
      card._desc.textContent = tr('event.' + id + '.desc', eventDescParams(id, { n: lostTxt, gain: lostTxt }));
      setText(card._info, tr('events.lost', { n: lostTxt }));
    }
    const entry = { node: card, id, born: Date.now() };
    card.appendChild(btn('btn ev-dismiss', tr('events.dismiss'), () => {
      Engine.dismissEvent(state);
      dropBad(entry);
    }));
    badCards.push(entry);
    $('eventStack').appendChild(card);
    trimStack();
  }
  function dropBad(entry) {
    const i = badCards.indexOf(entry);
    if (i >= 0) badCards.splice(i, 1);
    entry.node.remove();
  }
  function trimStack() {
    const stack = $('eventStack');
    while (stack.children.length > 3) {
      const last = badCards.length ? badCards[0] : null;
      if (last) dropBad(last); else stack.lastChild.remove();
    }
  }
  function renderEvents() {
    const p = state.events.pending;
    if (p) {
      ensureGoodCard();
      const total = 60 + 30 * (state.tshop.nose || 0);
      setBar(goodCard.node._bar._fill, p.remaining / total);
      setText(goodCard.node._info, tr('events.expiresIn', { s: Math.ceil(p.remaining) }));
      setFlag(goodCard.node, 'urgent', p.remaining < 10);
    } else if (goodCard) {
      removeGoodCard();
    }
    const now = Date.now();
    for (const b of badCards.slice()) {
      const eff = state.effects.find(x => x.id === b.id);
      if (eff) {
        b.timed = true;
        setBar(b.node._bar._fill, eff.remaining / (eff.duration || 1));
        if (!b.node._info._t || b.node._info._timer) { b.node._info._timer = true; setText(b.node._info, FT(eff.remaining)); }
      } else if (b.timed) {
        dropBad(b);   // timed debuff ended early (e.g. skunks scared the cat): don't leave a frozen countdown
      } else {
        setBar(b.node._bar._fill, Math.max(0, 1 - (now - b.born) / 15000));
        if (now - b.born > 15000) dropBad(b);
      }
    }
  }

  // ---------------------------------------------------------------- toasts / modal
  function toast(text, kind, ico) {
    const box = $('toasts');
    const n = h('div', 'toast ' + (kind || ''));
    if (ico) n.appendChild(icon(ico));
    n.appendChild(h('span', 'toast-text', text));
    box.appendChild(n);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => { n.classList.add('out'); setTimeout(() => n.remove(), 400); }, 3600);
  }
  const modalQueue = [];
  let modalOpen = false;
  function showModal(opts) { modalQueue.push(opts); if (!modalOpen) nextModal(); }
  function nextModal() {
    const root = $('modalRoot');
    root.innerHTML = '';
    const opts = modalQueue.shift();
    if (!opts) { modalOpen = false; root.classList.remove('open'); return; }
    modalOpen = true;
    root.classList.add('open');
    const box = h('div', 'modal ' + (opts.cls || ''));
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    if (opts.build) {
      // custom dialog: draws its own title and buttons (and can redraw itself, e.g. on a language change)
      opts.build(box, () => nextModal());
      root.appendChild(box);
      const f = box.querySelector('.primary') || box.querySelector('button');
      if (f) f.focus();
      return;
    }
    const ttl = h('h2', 'modal-title');
    if (opts.icon) ttl.appendChild(icon(opts.icon));
    ttl.appendChild(document.createTextNode(opts.title));
    box.appendChild(ttl);
    if (opts.body) box.appendChild(typeof opts.body === 'string' ? h('p', null, opts.body) : opts.body);
    const row = h('div', 'modal-buttons');
    const close = () => nextModal();
    (opts.buttons || [{ label: tr('ui.close') }]).forEach(b => {
      const el = btn('btn' + (b.primary ? ' primary' : '') + (b.danger ? ' danger' : ''), b.label, () => {
        const keep = b.fn ? b.fn() : false;
        if (keep !== true) close();
      });
      row.appendChild(el);
    });
    box.appendChild(row);
    root.appendChild(box);
    const first = row.querySelector('.primary') || row.querySelector('button');
    if (first) first.focus();
  }
  // First start (no save and no settings): language and number notation, with live examples.
  function showFirstRun() {
    saveSettings();   // stored right away, so the dialog never comes back even if it is dismissed
    const SAMPLES = [1234567, 4.56e15];
    showModal({ cls: 'first-run', build(box, close) {
      const draw = () => {
        box.innerHTML = '';
        const ttl = h('h2', 'modal-title');
        ttl.appendChild(document.createTextNode(tr('firstRun.title')));
        box.appendChild(ttl);
        box.appendChild(h('p', null, tr('firstRun.intro')));
        const langs = (typeof LANGS !== 'undefined' && LANGS) ? LANGS : { en: 'English', es: 'Español' };
        box.appendChild(h('h3', 'fr-label', tr('firstRun.language')));
        const lrow = h('div', 'fr-choices');
        Object.keys(langs).forEach(k => {
          const b = btn('fr-choice' + (settings.lang === k ? ' on' : ''), '', () => {
            if (settings.lang === k) return;
            settings.lang = k; saveSettings(); applyLang(); sfx('toggle'); draw(); renderNow();
          });
          b.setAttribute('aria-pressed', settings.lang === k ? 'true' : 'false');
          b.appendChild(h('span', 'fr-name', langs[k]));
          lrow.appendChild(b);
        });
        box.appendChild(lrow);
        box.appendChild(h('h3', 'fr-label', tr('firstRun.notation')));
        const nrow = h('div', 'fr-choices');
        [['suffix', 'firstRun.suffix'], ['sci', 'firstRun.sci']].forEach(([k, key]) => {
          const b = btn('fr-choice' + (settings.notation === k ? ' on' : ''), '', () => {
            settings.notation = k; saveSettings(); structVer++; sfx('toggle'); draw(); renderNow();
          });
          b.setAttribute('aria-pressed', settings.notation === k ? 'true' : 'false');
          b.appendChild(h('span', 'fr-name', tr(key)));
          b.appendChild(h('span', 'fr-example', SAMPLES.map(n => dec(Engine.fmt(n, k))).join(' · ')));
          nrow.appendChild(b);
        });
        box.appendChild(nrow);
        const row = h('div', 'modal-buttons');
        row.appendChild(btn('btn primary', tr('firstRun.start'), close));
        box.appendChild(row);
      };
      draw();
    } });
  }
  function confirmModal(title, body, onYes, danger) {
    showModal({ title, body, buttons: [
      { label: tr('ui.cancel') },
      { label: tr('ui.confirm'), primary: true, danger, fn: onYes },
    ] });
  }

  // ---------------------------------------------------------------- click target
  let floaterCount = 0;
  let clothesAcc = 0;
  function doClick(clientX, clientY) {
    const r = Engine.click(state);
    sfx('click');
    const dump = $('dumpster');
    dump.classList.remove('bump'); void dump.offsetWidth; dump.classList.add('bump');
    clothesAcc += (r && r.clothes) || 0;
    // Manual clicks always get a number. Reduced motion: the number fades in place instead of rising.
    const rect = alleyOrigin();
    let x = clientX, y = clientY;
    if (x == null) { const d = dump.getBoundingClientRect(); x = d.left + d.width / 2; y = d.top + d.height / 3; }
    spawnFloater(x - rect.left, y - rect.top, '+' + F((r && r.trash) || 0), 'manual');
    if (clothesAcc >= 1) {
      spawnFloater(x - rect.left + 30, y - rect.top + 10, '+' + Math.floor(clothesAcc), 'manual clothes', 'shirt');
      clothesAcc -= Math.floor(clothesAcc);
    }
  }
  // Viewport position of the floaters layer (#alley's content box): the alley column can scroll
  // (900–1279 px, event cards in its flow), and the layer scrolls with it.
  function alleyOrigin() {
    const a = $('alley');
    const r = a.getBoundingClientRect();
    return { left: r.left + a.clientLeft - a.scrollLeft, top: r.top + a.clientTop - a.scrollTop };
  }
  // Floaters are capped so fast clicking never floods the DOM. When the cap is hit the OLDEST
  // floater is recycled, so a new manual click is never dropped (the old cap silently skipped new
  // ones, and the intern's auto-click numbers could fill it up). Auto-click numbers have their own,
  // much smaller budget and never push out manual ones.
  const FLOAT_CAP = 24;
  function spawnFloater(x, y, text, cls, ico) {
    const box = $('floaters');
    const auto = /\bauto\b/.test(cls);
    if (auto) {
      if (reducedMotion || box.querySelectorAll('.floater.auto').length >= 2) return;
    } else {
      const manual = box.querySelectorAll('.floater.manual');
      if (manual.length >= FLOAT_CAP) manual[0].remove();
    }
    const n = h('span', 'floater ' + cls, text);
    if (ico) n.appendChild(icon(ico));
    n.style.left = (x + (auto ? 0 : Math.random() * 30 - 15)) + 'px';
    n.style.top = y + 'px';
    box.appendChild(n);
    floaterCount++;
    setTimeout(() => { n.remove(); floaterCount--; }, auto ? 1250 : 950);
  }
  // The intern raccoon: one subtle, rate-limited number per second with the trash its clicks made.
  let lastAutoFloat = 0;
  function autoClickFeedback(now) {
    const cps = Engine.autoClicksPerSec(state);
    if (!(cps > 0) || reducedMotion || document.hidden) return;
    if (now - lastAutoFloat < 1000) return;
    lastAutoFloat = now;
    const v = Engine.clickValue(state) * cps;
    if (!(v > 0)) return;
    const alley = alleyOrigin();
    const d = $('dumpster').getBoundingClientRect();
    if (!d.width) return;
    spawnFloater(d.left - alley.left + d.width * 0.5, d.top - alley.top + d.height * 0.42, '+' + F(v), 'auto');
    const lid = $('dumpster');
    lid.classList.remove('nudge'); void lid.offsetWidth; lid.classList.add('nudge');
  }

  // ---------------------------------------------------------------- top bar
  const top = {};
  function buildTop() {
    const rb = $('resbar');
    rb.innerHTML = '';
    const main = h('div', 'res res-main');
    main.appendChild(icon('trash', 'res-icon'));
    const col = h('div', 'res-col');
    top.trash = h('span', 'res-val big');
    top.trashRate = h('span', 'res-rate');
    col.appendChild(top.trash); col.appendChild(top.trashRate);
    main.appendChild(col);
    main.title = tr('res.trash.name');
    rb.appendChild(main);
    top.res = {};
    ['clothes', 'paper', 'glass', 'tangerine', 'grape'].forEach(id => {
      const r = h('div', 'res res-' + id);
      r.appendChild(icon(RES_ICON[id], 'res-icon'));
      const c = h('div', 'res-col');
      const v = h('span', 'res-val');
      const s = h('span', 'res-rate');
      c.appendChild(v); c.appendChild(s);
      r.appendChild(c);
      r.title = tr('res.' + id + '.name');
      top.res[id] = { node: r, val: v, rate: s };
      rb.appendChild(r);
    });
    const cr = h('div', 'res res-creatures');
    top.cre = {};
    CREATURES.forEach(c => {
      const sp = h('span', 'cre-count');
      sp.title = tr('creature.' + c.id + '.name');
      sp.appendChild(portrait(c.id, 'tiny'));
      sp._n = h('span', 'cre-n');
      sp.appendChild(sp._n);
      top.cre[c.id] = sp;
      cr.appendChild(sp);
    });
    rb.appendChild(cr);
    top.lang = langVer;
  }
  function renderTop() {
    if (top.lang !== langVer) buildTop();
    const s = state;
    setText(top.trash, FC(s.trash));
    const perSec = Engine.passiveRate(s) + Engine.clickValue(s) * Engine.autoClicksPerSec(s);
    setText(top.trashRate, FC(perSec) + ' ' + tr('ui.perSecond') + ' · ' + FC(Engine.clickValue(s)) + ' ' + tr('ui.perClick'));
    const rates = Engine.rates(s);
    ['clothes', 'paper', 'glass'].forEach(id => {
      const r = top.res[id];
      const show = Engine.isUnlocked(s, 'res.' + id);
      setHidden(r.node, !show);
      if (!show) return;
      setText(r.val, FC(s[id]));
      setText(r.rate, rates[id] > 0 ? FC(rates[id]) + ' ' + tr('ui.perSecond') : '');
    });
    const tg = top.res.tangerine;
    const showT = Engine.isUnlocked(s, 'res.tangerine');
    setHidden(tg.node, !showT);
    if (showT) {
      setText(tg.val, FC(s.tangerines));
      const orch = Engine.orchardRate ? Engine.orchardRate(s) : 0;
      setText(tg.rate, '×' + fmtMult(Engine.tangerineBoost(s)) + (orch > 0 ? ' · ' + F(orch) + ' ' + tr('ui.perSecond') : ''));
      setTitle(tg.node, tr('res.tangerine.name') + ' — ' + tr('feast.boost', { x: fmtMult(Engine.tangerineBoost(s)) }));
    }
    const gr = top.res.grape;
    const showG = Engine.isUnlocked(s, 'res.grape');
    setHidden(gr.node, !showG);
    if (showG) {
      setText(gr.val, FC(s.grapes));
      setText(gr.rate, '×' + fmtMult(Engine.grapeTrashBoost(s)));
      setTitle(gr.node, tr('res.grape.name') + ' — ' + tr('harvest.boost', { x: fmtMult(Engine.grapeTrashBoost(s)), n: fmtMult(Engine.grapeTangerineBoost(s)) }));
    }
    CREATURES.forEach(c => {
      const sp = top.cre[c.id];
      const show = Engine.creatureVisible(s, c.id) || s.creatures[c.id] > 0;
      setHidden(sp, !show);
      if (show) setText(sp._n, F(s.creatures[c.id]));
    });
  }

  // ---------------------------------------------------------------- goal bar
  function renderGoal() {
    const g = Engine.nextGoal(state, 0);
    if (!g) return;
    const params = Object.assign({}, g.params || {});
    params.x = F(g.target);
    if (g.key === 'goal.challenge' && params.name) params.name = tr('challenge.' + params.name + '.name');
    setText($('goalLabel'), tr(g.key, params));
    const done = g.key === 'goal.done';
    const ready = !done && g.target > 0 && g.cur >= g.target;
    setBar($('goalFill'), done || ready ? 1 : (g.pct != null ? g.pct : (g.target ? g.cur / g.target : 0)));
    setText($('goalNums'), done ? '' : ready ? tr('goal.ready') : FC(g.cur) + ' / ' + F(g.target));
    const showEta = !ready && Engine.qol(state, 'goalEta') && g.eta != null && isFinite(g.eta) && g.eta > 0;
    setText($('goalEta'), showEta ? tr('goal.eta', { time: FT(g.eta) }) : '');
    // why this goal matters, or what to do next once it is reached
    const why = goalWhy(g, ready);
    setText($('goalWhy'), why.text);
    goalTarget = ready ? why.tab : null;
    const gb = $('goalbar');
    setFlag(gb, 'done', done);
    setFlag(gb, 'ready', ready);
    setFlag(gb, 'actionable', !!goalTarget);
    setTitle(gb, goalTarget ? tr('goal.helpReady') : '');
  }
  let goalTarget = null;   // tab to open when the reached goal bar is clicked
  function goalWhy(g, ready) {
    const out = { text: '', tab: null };
    switch (g.key) {
      case 'goal.reach': {
        const skunkAt = (CREATURES.find(c => c.id === 'skunk') || {}).visibleAt || 2000;
        const feastAt = (CONFIG.VISIBILITY && CONFIG.VISIBILITY.feastTabRunTotal) || 1e5;
        if (g.target < skunkAt) out.text = tr('goal.why.skunks', { n: F(skunkAt) });
        else if (g.target < feastAt) out.text = tr('goal.why.build', { n: F(feastAt) });
        else out.text = tr('goal.why.feastTab');
        break;
      }
      case 'goal.firstTangerine':
        out.text = ready ? tr('goal.next.feast') : tr('goal.why.firstTangerine');
        if (ready) out.tab = 'feast';
        break;
      case 'goal.firstGrape':
        out.text = ready ? tr('goal.next.harvest') : tr('goal.why.firstGrape', { x: F(g.target) });
        if (ready) out.tab = 'harvest';
        break;
      case 'goal.challenge': {
        const id = g.params && g.params.name;
        out.text = id ? tr('goal.why.challenge', { reward: tr('challenge.' + id + '.reward') }) : '';
        break;
      }
      case 'goal.monument':
        out.text = ready ? tr('goal.next.monument') : tr('goal.why.monument', { x: MONUMENT.allMult, n: dec(String(MONUMENT.tangerineMult)) });
        if (ready) out.tab = 'harvest';
        break;
      case 'goal.done': out.text = tr('goal.why.done'); break;
      default: break;
    }
    if (out.tab && !tabUnlocked(out.tab)) out.tab = null;
    return out;
  }
  function showGoalHelp() {
    const body = h('div');
    body.appendChild(h('p', null, tr('goal.helpBody')));
    body.appendChild(h('p', null, tr('goal.helpReady')));
    showModal({ title: tr('goal.helpTitle'), icon: 'target', body, buttons: [{ label: tr('ui.close'), primary: true }] });
  }

  // ---------------------------------------------------------------- alley
  function renderAlley() {
    const s = state;
    setText($('clickInfo'), '+' + FC(Engine.clickValue(s)) + ' ' + tr('ui.perClick'));
    setFlag($('dumpster'), 'crowned', s.won);
    setFlag($('dumpster'), 'skunked', s.skunk.active);
    // skunk button
    const sb = $('skunkBtn');
    const label = sb.querySelector('.skunk-label');
    const fill = sb.querySelector('.fill');
    const visible = Engine.creatureVisible(s, 'skunk') || s.creatures.skunk > 0 || s.skunk.active;
    setHidden(sb, !visible);
    if (visible) {
      if (s.skunk.active) {
        setText(label, tr('alley.skunkActive', { s: Math.ceil(s.skunk.remaining) }));
        setBar(fill, s.skunk.remaining / Engine.skunkDuration(s));
        setMode(sb, 'active');
      } else if (s.skunk.cooldown > 0) {
        setText(label, tr('alley.skunkCooldown', { s: Math.ceil(s.skunk.cooldown) }));
        setBar(fill, 1 - s.skunk.cooldown / Math.max(1, Engine.skunkCooldown(s)));
        setMode(sb, 'cooldown');
      } else if (s.creatures.skunk < 1) {
        setText(label, tr('alley.skunkNone'));
        setBar(fill, 0);
        setMode(sb, 'none');
      } else {
        setText(label, tr('alley.skunkButton'));
        setBar(fill, 1);
        setMode(sb, 'ready');
      }
      setFlag(sb, 'off', !Engine.canActivateSkunks(s));
      setText($('skunkHelp'), tr('alley.skunkHelp', {
        d: Math.round(Engine.skunkDuration(s)), c: Math.round(Engine.skunkCooldown(s)),
        n: Math.round(CONFIG.SKUNK.trashPerSkunk * 100),
      }));
    }
    setHidden($('skunkHelp'), !visible);
    // the intern raccoon (auto-click QoL): who works, how fast and what it makes
    const cps = Engine.autoClicksPerSec(s);
    const ib = $('intern');
    setHidden(ib, !(cps > 0));
    if (cps > 0) {
      if (!ib._built) {
        ib._built = true;
        ib.insertBefore(portrait('raccoon', 'tiny'), ib.firstChild);
      }
      setText($('internName'), tr(Engine.qol(s, 'autoClick2') ? 'alley.internNight' : 'alley.intern'));
      setText($('internRate'), tr('alley.internRate', { n: dec(String(cps)) }));
      const clothes = Engine.rates(s).clothesPerClick * cps;
      setText($('internMakes'), tr('alley.internMakes', { t: F(Engine.clickValue(s) * cps), c: F(clothes) }));
      setTitle(ib, tr('alley.internTitle'));
    }
    // effect chips
    const wrap = $('effects');
    const ids = s.effects.map(e => e.id).join(',');
    if (wrap._ids !== ids || wrap._lang !== langVer) {
      wrap._ids = ids; wrap._lang = langVer;
      wrap.innerHTML = '';
      s.effects.forEach(e => {
        const ev = EV[e.id];
        const chip = h('div', 'chip ' + (ev && ev.kind === 'bad' ? 'bad' : 'good'));
        chip.appendChild(icon(EV_ICON[e.id] || 'alert', 'chip-icon'));
        const mods = e.mods || {};
        chip.title = tr('event.' + e.id + '.title') + ' — ' + Object.keys(mods).map(k => tr('effect.' + k, { x: fmtMult(mods[k]) })).join(', ');
        chip._sec = h('span', 'chip-sec');
        chip.appendChild(chip._sec);
        const b = bar('tiny'); chip._fill = b._fill; chip.appendChild(b);
        chip._id = e.id;
        wrap.appendChild(chip);
      });
    }
    setHidden($('effectsWrap'), s.effects.length === 0);
    Array.from(wrap.children).forEach(chip => {
      const e = s.effects.find(x => x.id === chip._id);
      if (!e) return;
      setText(chip._sec, Math.ceil(e.remaining) + 's');
      setBar(chip._fill, e.remaining / (e.duration || 1));
    });
  }

  // ---------------------------------------------------------------- tabs
  function tabUnlocked(id) {
    if (id === 'gang' || id === 'achievements' || id === 'options' || id === 'feedback') return true;
    return Engine.isUnlocked(state, 'tab.' + id);
  }
  const tabBtns = {};
  const panes = {};
  function buildTabs() {
    const nav = $('tabs');
    nav.innerHTML = '';
    const holder = $('panes');
    TABS.forEach((id, i) => {
      const b = btn('tab', '', () => selectTab(id));
      b.setAttribute('role', 'tab');
      b.dataset.tab = id;
      b._label = h('span', null, tr('tab.' + id));
      b.appendChild(b._label);
      b.appendChild(h('span', 'dot'));
      tabBtns[id] = b;
      nav.appendChild(b);
      if (!panes[id]) {
        const p = h('div', 'pane');
        p.id = 'pane-' + id;
        p.setAttribute('role', 'tabpanel');
        holder.appendChild(p);
        panes[id] = { root: p, sig: null };
      }
    });
    TABS.forEach(id => { if (tabUnlocked(id)) knownTabs.add(id); });
    nav._lang = langVer;
  }
  function selectTab(id) {
    if (!tabUnlocked(id)) return;
    if (activeTab !== id) sfx('toggle');
    if (activeTab === 'achievements' && id !== 'achievements') achFresh.clear();
    activeTab = id;
    newTabs.delete(id);
    attnTabs.delete(id);
    if (id === 'achievements') markAchievementsSeen();
    renderTabs();
    renderPane(true);
  }
  function visibleTabs() { return TABS.filter(tabUnlocked); }

  // ---- tab dots: something NEW became available in a tab you are not looking at.
  // Each tab lists the actions available right now; a key that was not there last time lights the
  // tab's dot until the tab is visited (or until nothing is available there any more). Things the
  // player's automation handles on its own (auto-research, auto-craft) do not count.
  const attnTabs = new Set();
  const attnPrev = {};
  let attnAt = 0;
  function attentionKeys(id) {
    const s = state, out = [];
    if (!tabUnlocked(id)) return out;
    if (id === 'gang') {
      CREATURES.forEach(c => { if (Engine.creatureVisible(s, c.id) && !Engine.creatureBlocked(s, c.id)) out.push('v:' + c.id); });
    } else if (id === 'workshop') {
      RECIPES.forEach(r => {
        if (s.tshop.workshop >= 1 && s.auto.craft[r.id]) return;
        if (Engine.canCraft(s, r.id)) out.push(r.id);
      });
    } else if (id === 'research') {
      if (Engine.restrict(s).noResearch || (s.tshop.autoResearch >= 1 && s.auto.research)) return out;
      RESEARCH.forEach(r => {
        if (!researchShown(r.id) || s.research[r.id] >= r.cap) return;
        if (Engine.researchCost(s, r.id) <= s.trash) out.push(r.id);
      });
    } else if (id === 'feast') {
      if (Engine.canFeast(s)) out.push('feast');
      TSHOP.forEach(it => { const c = Engine.tshopCost(s, it.id); if (c != null && c <= s.tangerines) out.push('t:' + it.id); });
    } else if (id === 'harvest') {
      if (Engine.canHarvest(s)) out.push('harvest');
      GSHOP.forEach(it => { const c = Engine.gshopCost(s, it.id); if (c != null && c <= s.grapes) out.push('g:' + it.id); });
      if (s.stats.harvests >= 1) { const c = Engine.monumentCost(s); if (c != null && c <= s.grapes) out.push('monument'); }
    } else if (id === 'challenges') {
      if (!s.challenge.active) CHALLENGES.forEach(c => { if (challengeStatus(c.id) === 'available') out.push(c.id); });
    }
    return out;
  }
  function updateAttention(now) {
    if (now - attnAt < 400) return;
    attnAt = now;
    ['gang', 'workshop', 'research', 'feast', 'harvest', 'challenges'].forEach(id => {
      const keys = attentionKeys(id);
      const prev = attnPrev[id] || new Set();
      if (id !== activeTab && keys.some(k => !prev.has(k))) attnTabs.add(id);
      if (!keys.length || id === activeTab) attnTabs.delete(id);
      attnPrev[id] = new Set(keys);
    });
  }

  // ---- achievements stay highlighted until seen (ids kept in settings.achSeen)
  const achFresh = new Set();   // highlighted during the current visit to the tab
  function unseenAch() {
    const seen = settings.achSeen || [];
    return Object.keys(state.ach).filter(id => state.ach[id] && seen.indexOf(id) < 0);
  }
  function markAchievementsSeen() {
    const un = unseenAch();
    if (!un.length) return;
    un.forEach(id => achFresh.add(id));
    settings.achSeen = (settings.achSeen || []).concat(un);
    saveSettings();
  }
  function renderTabs() {
    if ($('tabs')._lang !== langVer) {
      TABS.forEach(id => { setText(tabBtns[id]._label, tr('tab.' + id)); });
      $('tabs')._lang = langVer;
    }
    TABS.forEach(id => {
      const un = tabUnlocked(id);
      if (un && !knownTabs.has(id)) {
        knownTabs.add(id);
        newTabs.add(id);
        toast(tr('notice.newTab', { name: tr('tab.' + id) }));
      }
      setHidden(tabBtns[id], !un);
      setFlag(tabBtns[id], 'active', id === activeTab);
      setFlag(tabBtns[id], 'new', id !== activeTab && (newTabs.has(id) || attnTabs.has(id) || (id === 'achievements' && unseenAch().length > 0)));
      tabBtns[id].setAttribute('aria-selected', id === activeTab ? 'true' : 'false');
    });
    if (!tabUnlocked(activeTab)) activeTab = 'gang';
    TABS.forEach(id => setHidden(panes[id].root, id !== activeTab));
  }
  function renderPane(force) {
    const P = PANES[activeTab];
    const pane = panes[activeTab];
    // P.stable: the pane does not depend on game structure (a rebuild would only drop focus/typing)
    const sig = langVer + '|' + (P.stable ? '' : structVer) + '|' + P.sig();
    if (force || pane.sig !== sig) {
      pane.sig = sig;
      pane.root.innerHTML = '';
      pane.refs = {};
      P.build(pane.root, pane.refs);
    }
    P.update(pane.refs);
  }

  // shared card bits: [portrait] name / quiet meta line, count on the right in mono.
  function cardHead(lead, name, sub) {
    const hd = h('div', 'card-head');
    if (lead) hd.appendChild(lead);
    const titles = h('div', 'card-titles');
    titles.appendChild(h('strong', 'card-name', name));
    if (sub) titles.appendChild(h('span', 'card-sub', sub));
    hd.appendChild(titles);
    const ex = h('span', 'card-extra', '');
    hd.appendChild(ex);
    hd._extra = ex;
    return hd;
  }
  // Primary (amber) only while the action is affordable; otherwise a quiet, readable "off" button.
  function setAction(b, ok) { setFlag(b, 'primary', ok); setFlag(b, 'off', !ok); }
  function costEl(ico) {
    const c = h('span', 'cost');
    c.appendChild(icon(ico));
    c._n = h('span', 'cost-n');
    c.appendChild(c._n);
    return c;
  }
  function setCost(c, v, short) {
    setHidden(c, v == null);
    if (v == null) return;
    setText(c._n, F(v));
    setFlag(c, 'short', short);
  }
  function gainFigure(ico) {
    const p = h('p', 'prestige-gain');
    p.appendChild(icon(ico));
    p._n = h('span', null);
    p.appendChild(p._n);
    return p;
  }
  function lockNote(text) {
    const p = h('p', 'lock-note');
    p.appendChild(icon('lock'));
    p.appendChild(document.createTextNode(text));
    return p;
  }
  function toggleBtn(getter, setter, label) {
    const b = btn('toggle', '', () => { setter(!getter()); sfx('toggle'); upd(); });
    const lab = h('span', 'tg-label', label);
    const st = h('span', 'tg-state');
    b.appendChild(lab); b.appendChild(st);
    function upd() { const on = !!getter(); setFlag(b, 'on', on); setText(st, on ? tr('ui.on') : tr('ui.off')); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    b._upd = upd;
    upd();
    return b;
  }

  // ---------------------------------------------------------------- panes
  function buyAmountRow(refs) {
    const row = h('div', 'buy-amount');
    refs.amountBtns = [];
    [1, 10, 'max'].forEach(a => {
      const b = btn('chipbtn', a === 'max' ? tr('ui.buyMax') : tr('ui.buyN', { n: a }), () => {
        settings.buyAmount = a; saveSettings(); sfx('toggle');
      });
      b._a = a;
      refs.amountBtns.push(b);
      row.appendChild(b);
    });
    return row;
  }

  function creatureUnitValue(id) {
    const s = state;
    if (id === 'raccoon') return F(Engine.clickValue(s) / Math.max(1, s.creatures.raccoon));
    if (id === 'opossum') {
      const unit = Math.pow(1.5, L('flashlight')) * (1 + s.crafted.squad) * Engine.allMult(s) * Math.pow(3, s.tshop.ferment || 0) * Engine.effectMult(s, 'passive');
      return F(unit);
    }
    if (id === 'skunk') return F(CONFIG.SKUNK.trashPerSkunk * 100);
    return '';
  }

  function autoKeyOf(id) { return 'auto' + id[0].toUpperCase() + id.slice(1); }
  // Every pane opens with the same header: title on the left, tools (sort, amount, all on/off) on the right.
  function paneHead(title, tools) {
    const hd = h('div', 'pane-head');
    hd.appendChild(h('h2', null, title));
    const list = (tools || []).filter(Boolean);
    if (list.length) {
      const t = h('div', 'pane-tools');
      list.forEach(n => t.appendChild(n));
      hd.appendChild(t);
    }
    return hd;
  }
  // Sort control shared by research and both shops; the choice lives in settings.sortBy.
  function sortControl(refs) {
    const row = h('div', 'seg');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', tr('ui.sortBy'));
    row.appendChild(h('span', 'seg-label', tr('ui.sortBy')));
    refs.sortBtns = [];
    [['cost', 'ui.sortCost'], ['name', 'ui.sortName']].forEach(([k, key]) => {
      const b = btn('chipbtn', tr(key), () => {
        if (settings.sortBy === k) return;
        settings.sortBy = k; saveSettings(); sfx('toggle'); renderPane(true);
      });
      b._k = k;
      refs.sortBtns.push(b);
      row.appendChild(b);
    });
    updateSort(refs);
    return row;
  }
  function updateSort(refs) {
    (refs.sortBtns || []).forEach(b => {
      const on = settings.sortBy === b._k;
      setFlag(b, 'on', on);
      if (b._p !== on) { b._p = on; b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    });
  }
  // cost ascending (maxed items last, table order on ties) or name A–Z in the current language
  function sortList(list, costOf, nameOf) {
    const arr = list.slice();
    if (settings.sortBy === 'name') {
      const coll = (typeof Intl !== 'undefined' && Intl.Collator) ? new Intl.Collator(settings.lang) : null;
      arr.sort((a, b) => coll ? coll.compare(nameOf(a), nameOf(b)) : (nameOf(a) < nameOf(b) ? -1 : 1));
    } else {
      const v = (x) => { const c = costOf(x); return c == null || !isFinite(c) ? Number.MAX_VALUE : c; };
      arr.sort((a, b) => v(a) - v(b));
    }
    return arr;
  }
  function researchOrder() {
    const s = state;
    const ids = RESEARCH.filter(r => researchShown(r.id)).map(r => r.id);
    return sortList(ids, id => (s.research[id] >= RES_T[id].cap ? null : Engine.researchCost(s, id)), id => tr('research.' + id + '.name'));
  }
  function shopOrder(table, kind) {
    const s = state;
    const costOf = (it) => kind === 'tshop' ? Engine.tshopCost(s, it.id) : Engine.gshopCost(s, it.id);
    const nameOf = (it) => tr(kind + '.' + it.id + '.name');
    if (kind !== 'tshop') return sortList(table, costOf, nameOf);
    // the tangerine shop keeps its two groups (boosts, then automation); sorting happens inside each
    const cats = [];
    table.forEach(it => { if (cats.indexOf(it.category) < 0) cats.push(it.category); });
    return cats.reduce((out, c) => out.concat(sortList(table.filter(it => it.category === c), costOf, nameOf)), []);
  }
  // One button that switches a whole group of automation toggles: off if any is on, else all on.
  function allAutoBtn(getKeys, getObj, onKey, offKey) {
    const b = btn('btn btn-sm', '', () => {
      const obj = getObj();
      const keys = getKeys();
      const anyOn = keys.some(k => obj[k]);
      keys.forEach(k => { obj[k] = !anyOn; });
      sfx('toggle'); renderNow();
    });
    b._upd = () => { const obj = getObj(); setText(b, tr(getKeys().some(k => obj[k]) ? offKey : onKey)); };
    b._upd();
    return b;
  }
  // runTotal at which the current tangerine count was reached (bisection on a shallow copy, so it
  // follows whatever formula the engine uses). Cached per (gain, next).
  let tPrevCache = { k: null, v: 0 };
  function tangerinePrevAt(s, gain, next) {
    if (gain < 1) return 0;
    const key = gain + '|' + next;
    if (tPrevCache.k === key) return tPrevCache.v;
    const probe = Object.assign({}, s);
    let lo = 0, hi = Math.min(next, s.runTotal);
    for (let i = 0; i < 60 && hi - lo > Math.max(1e-6, hi * 1e-9); i++) {
      const mid = (lo + hi) / 2;
      probe.runTotal = mid;
      if (Engine.feastGain(probe) >= gain) hi = mid; else lo = mid;
    }
    tPrevCache = { k: key, v: hi };
    return hi;
  }

  const PANES = {
    gang: {
      sig() {
        const s = state;
        return CREATURES.map(c => (Engine.creatureVisible(s, c.id) || s.creatures[c.id] > 0 ? 1 : 0) + (Engine.creatureBlocked(s, c.id) ? 'b' : '')).join('') +
          (Engine.qol(s, 'bulkHire') ? 'B' : '') + CREATURES.map(c => s.tshop[autoKeyOf(c.id)] ? 1 : 0).join('');
      },
      build(root, refs) {
        const s = state;
        const shown = CREATURES.filter(c => Engine.creatureVisible(s, c.id) || s.creatures[c.id] > 0);
        const autoIds = shown.filter(c => s.tshop[autoKeyOf(c.id)] >= 1).map(c => c.id);
        const tools = [];
        if (Engine.qol(s, 'bulkHire')) tools.push(buyAmountRow(refs));
        if (autoIds.length > 1) { refs.all = allAutoBtn(() => autoIds, () => state.auto.hire, 'auto.allHireOn', 'auto.allHireOff'); tools.push(refs.all); }
        root.appendChild(paneHead(tr('tab.gang'), tools));
        refs.cards = [];
        refs.toggles = [];
        const grid = h('div', 'cards');
        shown.forEach(c => {
          const card = h('div', 'card creature');
          const hd = cardHead(portrait(c.id), tr('creature.' + c.id + '.name'), tr('ui.consumable'));
          card.appendChild(hd);
          const desc = h('p', 'desc');
          card.appendChild(desc);
          if (c.id === 'skunk') card.appendChild(h('p', 'note', tr('creature.skunk.help')));
          card.appendChild(h('p', 'flavor', tr('creature.' + c.id + '.flavor')));
          const blocked = Engine.creatureBlocked(s, c.id);
          if (blocked) {
            card.classList.add('blocked');
            card.appendChild(lockNote(tr('ui.blockedByChallenge')));
          }
          // footer: the auto-hire switch sits right above the buy row on every card, so they line up
          const foot = h('div', 'card-foot');
          if (s.tshop[autoKeyOf(c.id)] >= 1) {
            const tg = toggleBtn(() => state.auto.hire[c.id], v => { state.auto.hire[c.id] = v; }, tr('auto.hireCard'));
            tg.title = tr('auto.hire', { name: tr('creature.' + c.id + '.name') });
            foot.appendChild(tg);
            refs.toggles.push(tg);
          }
          const row = h('div', 'buy-row');
          const b = btn('btn', '', () => {
            const amt = Engine.qol(state, 'bulkHire') ? settings.buyAmount : 1;
            const n = amt === 'max' ? Engine.maxHire(state, c.id) : amt;
            if (n < 1 || Engine.hire(state, c.id, n) < 1) { sfx('error'); return; }
            sfx('hire');
            renderNow();
          });
          const cost = costEl('trash');
          row.appendChild(b); row.appendChild(cost);
          foot.appendChild(row);
          card.appendChild(foot);
          refs.cards.push({ id: c.id, hd, desc, b, cost, card });
          grid.appendChild(card);
        });
        root.appendChild(grid);
      },
      update(refs) {
        const s = state;
        const bulk = Engine.qol(s, 'bulkHire');
        const amt = bulk ? settings.buyAmount : 1;
        (refs.amountBtns || []).forEach(b => setFlag(b, 'on', b._a === amt));
        refs.toggles.forEach(t => t._upd());
        if (refs.all) refs.all._upd();
        refs.cards.forEach(r => {
          setText(r.hd._extra, F(s.creatures[r.id]));
          setTitle(r.hd._extra, tr('ui.owned'));
          setText(r.desc, tr('creature.' + r.id + '.desc', { n: creatureUnitValue(r.id) }));
          let n = amt === 'max' ? Engine.maxHire(s, r.id) : amt;
          const shownN = Math.max(1, n);
          const c = Engine.hireCost(s, r.id, shownN);
          const blocked = Engine.creatureBlocked(s, r.id);
          const ok = !blocked && n >= 1 && c <= s.trash;
          setText(r.b, tr('ui.hire') + ' ' + (amt === 'max' ? tr('ui.buyN', { n: shownN }) : tr('ui.buyN', { n: amt })));
          setCost(r.cost, c, c > s.trash);
          setAction(r.b, ok);
        });
      },
    },

    workshop: {
      sig() {
        const s = state;
        return RECIPES.map(r => Engine.recipeVisible(s, r.id) ? 1 : 0).join('') + (Engine.qol(s, 'bulkCraft') ? 'B' : '') + (s.tshop.workshop ? 'W' : '') + (Engine.restrict(s).noSecondary ? 'N' : '');
      },
      build(root, refs) {
        const s = state;
        const shown = RECIPES.filter(rc => Engine.recipeVisible(s, rc.id));
        const auto = s.tshop.workshop >= 1;
        const tools = [];
        if (auto && shown.length > 1) { refs.all = allAutoBtn(() => shown.map(r => r.id), () => state.auto.craft, 'auto.allCraftOn', 'auto.allCraftOff'); tools.push(refs.all); }
        root.appendChild(paneHead(tr('tab.workshop'), tools));
        if (auto) root.appendChild(h('p', 'pane-intro', tr('workshop.autoHelp')));
        refs.cards = [];
        refs.toggles = [];
        const grid = h('div', 'cards');
        shown.forEach(rc => {
          const card = h('div', 'card recipe');
          const hd = cardHead(null, tr('recipe.' + rc.id + '.name'), tr('ui.consumable'));
          card.appendChild(hd);
          const desc = h('p', 'desc');
          card.appendChild(desc);
          card.appendChild(h('p', 'flavor', tr('recipe.' + rc.id + '.flavor')));
          const chips = h('div', 'ingredients');
          card.appendChild(chips);
          const foot = h('div', 'card-foot');
          if (auto) {
            const tg = toggleBtn(() => state.auto.craft[rc.id], v => { state.auto.craft[rc.id] = v; }, tr('auto.craftCard'));
            tg.title = tr('auto.craft', { name: tr('recipe.' + rc.id + '.name') });
            foot.appendChild(tg);
            refs.toggles.push(tg);
          }
          const row = h('div', 'buy-row');
          const b = btn('btn', tr('ui.craft'), () => {
            if (Engine.craft(state, rc.id, 1) < 1) { sfx('error'); return; }
            sfx('craft'); renderNow();
          });
          row.appendChild(b);
          let bm = null;
          if (Engine.qol(s, 'bulkCraft')) {
            bm = btn('btn', tr('ui.craftMax'), () => {
              if (Engine.craft(state, rc.id, rc.cap) < 1) { sfx('error'); return; }
              sfx('craft'); renderNow();
            });
            row.appendChild(bm);
          }
          foot.appendChild(row);
          card.appendChild(foot);
          refs.cards.push({ id: rc.id, hd, desc, chips, b, bm, card, chipSig: null });
          grid.appendChild(card);
        });
        root.appendChild(grid);
      },
      update(refs) {
        const s = state;
        refs.toggles.forEach(t => t._upd());
        if (refs.all) refs.all._upd();
        refs.cards.forEach(r => {
          const rc = REC[r.id];
          const made = s.crafted[r.id];
          const capped = made >= rc.cap;
          setText(r.hd._extra, made + '/' + rc.cap);
          setText(r.desc, tr('recipe.' + r.id + '.desc', recipeParams(r.id)));
          const cost = Engine.recipeCost(s, r.id);
          const sig = JSON.stringify(cost);
          if (r.chipSig !== sig) {
            r.chipSig = sig;
            r.chips.innerHTML = '';
            r.chipNodes = [];
            const addChip = (k, need, cre) => {
              const n = h('span', 'ing' + (cre ? ' creature-ing' : ''));
              n.title = cre ? tr('creature.' + k + '.name') : tr('res.' + k + '.name');
              n.appendChild(resIcon(k, 'tiny'));
              n._v = h('span', 'ing-n');
              n.appendChild(n._v);
              r.chips.appendChild(n);
              r.chipNodes.push({ n, k, need, cre });
            };
            Object.keys(cost.creatures || {}).forEach(k => addChip(k, cost.creatures[k], true));
            Object.keys(cost.res || {}).forEach(k => addChip(k, cost.res[k], false));
          }
          r.chipNodes.forEach(c => {
            const have = c.cre ? s.creatures[c.k] : s[c.k];
            setText(c.n._v, F(Math.floor(have)) + '/' + F(c.need));
            setFlag(c.n, 'short', have < c.need);
          });
          setFlag(r.chips, 'capped', capped);
          const ok = Engine.canCraft(s, r.id);
          setText(r.b, capped ? tr('ui.max') : tr('ui.craft'));
          setAction(r.b, ok);
          if (r.bm) { setFlag(r.bm, 'gone', capped); setFlag(r.bm, 'off', !ok); }
          setFlag(r.card, 'maxed', capped);
        });
      },
    },

    research: {
      sig() {
        const s = state;
        return researchOrder().join(',') + (Engine.restrict(s).noResearch ? 'N' : '') + (s.tshop.autoResearch ? 'A' : '') + settings.sortBy;
      },
      build(root, refs) {
        const s = state;
        refs.cards = [];
        const tools = [sortControl(refs)];
        if (s.tshop.autoResearch >= 1) {
          refs.autoTg = toggleBtn(() => state.auto.research, v => { state.auto.research = v; }, tr('auto.research'));
          tools.unshift(refs.autoTg);
        }
        root.appendChild(paneHead(tr('tab.research'), tools));
        if (Engine.restrict(s).noResearch) root.appendChild(lockNote(tr('ui.blockedByChallenge')));
        const grid = h('div', 'cards');
        researchOrder().forEach(id => {
          const rs = RES_T[id];
          const card = h('div', 'card research');
          const hd = cardHead(null, tr('research.' + rs.id + '.name'), tr('ui.passive'));
          card.appendChild(hd);
          const desc = h('p', 'desc', tr('research.' + rs.id + '.desc', researchParams(rs)));
          card.appendChild(desc);
          const eff = h('p', 'effect-line');
          card.appendChild(eff);
          const row = h('div', 'buy-row');
          const b = btn('btn', tr('ui.research'), () => {
            if (!Engine.buyResearch(state, rs.id)) { sfx('error'); return; }
            sfx('research'); renderNow();
          });
          const cost = costEl('trash');
          row.appendChild(b); row.appendChild(cost);
          card.appendChild(row);
          refs.cards.push({ id: rs.id, hd, eff, b, cost, card });
          grid.appendChild(card);
        });
        root.appendChild(grid);
      },
      update(refs) {
        const s = state;
        updateSort(refs);
        if (refs.autoTg) refs.autoTg._upd();
        refs.cards.forEach(r => {
          const rs = RES_T[r.id];
          const lvl = s.research[r.id];
          const capped = lvl >= rs.cap;
          setText(r.hd._extra, lvl + '/' + rs.cap);
          setText(r.eff, researchEffectLine(rs, lvl, capped));
          if (capped) {
            setCost(r.cost, null);
            setText(r.b, tr('ui.max'));
            setAction(r.b, false);
          } else {
            const c = Engine.researchCost(s, r.id);
            setCost(r.cost, c, c > s.trash);
            setText(r.b, tr('ui.research'));
            setAction(r.b, !(c > s.trash || Engine.restrict(s).noResearch));
          }
          setFlag(r.card, 'maxed', capped);
        });
      },
    },

    feast: {
      sig() { return 'f' + (state.stats.feasts > 0 ? 1 : 0) + shopOrder(TSHOP, 'tshop').map(i => i.id).join(',') + settings.sortBy; },
      build(root, refs) {
        root.appendChild(paneHead(tr('tab.feast')));
        const top = h('div', 'prestige-box tangerine');
        refs.btn = btn('btn big prestige-btn', tr('feast.button'), onFeastClick);
        refs.gain = gainFigure('citrus');
        refs.boost = h('p', 'prestige-boost');
        // progress towards the next tangerine
        refs.prog = h('div', 'prestige-prog');
        refs.progBar = bar('tangerine-bar');
        refs.progText = h('p', 'prestige-prog-text');
        refs.prog.appendChild(refs.progBar); refs.prog.appendChild(refs.progText);
        const info = h('div', 'prestige-info');
        info.appendChild(refs.gain); info.appendChild(refs.prog); info.appendChild(refs.boost);
        top.appendChild(info);
        top.appendChild(refs.btn);
        root.appendChild(top);
        const head = h('div', 'section-head');
        head.appendChild(h('h3', 'section-title', tr('feast.shopTitle')));
        head.appendChild(sortControl(refs));
        root.appendChild(head);
        refs.shop = buildShop(root, TSHOP, 'tshop');
      },
      update(refs) {
        const s = state;
        updateSort(refs);
        const gain = Engine.feastGain(s);
        const ok = Engine.canFeast(s);
        const next = Engine.nextTangerineAt(s);
        setAction(refs.btn, ok);
        setText(refs.gain._n, tr('feast.gain', { gain: F(gain) }));
        setText(refs.boost, tr('feast.boost', { x: fmtMult(Engine.tangerineBoost(s)) }));
        const prev = tangerinePrevAt(s, gain, next);
        const frac = next > prev ? (s.runTotal - prev) / (next - prev) : 0;
        setBar(refs.progBar._fill, frac);
        const left = Math.max(0, next - s.runTotal);
        setText(refs.progText, tr(gain >= 1 ? 'feast.progress' : 'feast.progressFirst', { left: F(left) }) + ' · ' + FC(s.runTotal) + ' / ' + F(next));
        updateShop(refs.shop, 'tshop');
      },
    },

    harvest: {
      sig() { return 'h' + (state.stats.harvests > 0 ? 1 : 0) + shopOrder(GSHOP, 'gshop').map(i => i.id).join(',') + settings.sortBy; },
      build(root, refs) {
        const s = state;
        root.appendChild(paneHead(tr('tab.harvest')));
        const top = h('div', 'prestige-box grape');
        refs.btn = btn('btn big prestige-btn', tr('harvest.button'), onHarvestClick);
        refs.gain = gainFigure('grape');
        refs.next = h('p', 'prestige-next');
        refs.cycle = h('p', 'prestige-next');
        refs.boost = h('p', 'prestige-boost');
        const info = h('div', 'prestige-info');
        [refs.gain, refs.next, refs.cycle, refs.boost].forEach(n => info.appendChild(n));
        top.appendChild(info);
        top.appendChild(refs.btn);
        root.appendChild(top);
        const head = h('div', 'section-head');
        head.appendChild(h('h3', 'section-title', tr('harvest.shopTitle')));
        head.appendChild(sortControl(refs));
        root.appendChild(head);
        refs.shop = buildShop(root, GSHOP, 'gshop');
        if (s.stats.harvests >= 1) {
          const mon = h('div', 'monument');
          const mhd = h('div', 'monument-head');
          const mt = h('div', 'card-titles');
          mt.appendChild(h('h3', null, tr('harvest.monumentTitle')));
          mt.appendChild(h('p', 'desc', tr('monument.desc', { x: MONUMENT.allMult, n: dec(String(MONUMENT.tangerineMult)), stage: MONUMENT.costs.length })));
          mhd.appendChild(mt);
          refs.monStage = h('span', 'card-extra');
          mhd.appendChild(refs.monStage);
          mon.appendChild(mhd);
          const pips = h('div', 'pips');
          refs.pips = MONUMENT.costs.map(() => { const p = h('span', 'pip'); pips.appendChild(p); return p; });
          mon.appendChild(pips);
          const row = h('div', 'buy-row');
          refs.monBtn = btn('btn', tr('ui.buy'), () => {
            const was = state.won;
            if (!Engine.buyMonument(state)) { sfx('error'); return; }
            sfx('shop');
            if (state.won && !was) showWon();
            save(false); renderNow();
          });
          refs.monCost = costEl('grape');
          refs.monCost.classList.add('grape-cost');
          row.appendChild(refs.monBtn); row.appendChild(refs.monCost);
          mon.appendChild(row);
          root.appendChild(mon);
        }
      },
      update(refs) {
        const s = state;
        updateSort(refs);
        const gain = Engine.harvestGain(s);
        setAction(refs.btn, Engine.canHarvest(s));
        setText(refs.gain._n, tr('harvest.gain', { gain: F(gain) }));
        setText(refs.next, tr('harvest.next', { next: F(Engine.nextGrapeAt(s)) }));
        setText(refs.cycle, tr('harvest.cycle', { n: F(s.tangerinesCycle + Engine.feastGain(s)) }));
        setText(refs.boost, tr('harvest.boost', { x: fmtMult(Engine.grapeTrashBoost(s)), n: fmtMult(Engine.grapeTangerineBoost(s)) }));
        updateShop(refs.shop, 'gshop');
        if (refs.pips) {
          refs.pips.forEach((p, i) => setFlag(p, 'on', i < s.monument));
          setText(refs.monStage, tr('monument.stage', { stage: s.monument, x: MONUMENT.costs.length }));
          const c = Engine.monumentCost(s);
          if (c == null) {
            setCost(refs.monCost, null); setText(refs.monBtn, tr('ui.max')); setAction(refs.monBtn, false);
          } else {
            setCost(refs.monCost, c, c > s.grapes);
            setText(refs.monBtn, tr('ui.buy'));
            setAction(refs.monBtn, c <= s.grapes);
          }
        }
      },
    },

    challenges: {
      sig() {
        const s = state;
        // a completed challenge shows no goal, so its (still scaling) goal must not rebuild the pane
        return CHALLENGES.map(c => { const st = challengeStatus(c.id); return st + (st === 'done' ? '' : ':' + F(Engine.challengeGoal(s, c.id))); }).join(',');
      },
      build(root, refs) {
        root.appendChild(paneHead(tr('challenges.title')));
        root.appendChild(h('p', 'pane-intro', tr('challenges.intro')));
        refs.cards = [];
        const grid = h('div', 'cards');
        CHALLENGES.forEach(c => {
          const st = challengeStatus(c.id);
          const card = h('div', 'card challenge ' + st);
          const sub = st === 'active' ? tr('challenges.active') : st === 'done' ? tr('challenges.completed') : null;
          const hd = cardHead(null, tr('challenge.' + c.id + '.name'), sub);
          card.appendChild(hd);
          if (st === 'locked') {
            const u = c.unlock;
            const key = u.stat === 'harvests' ? 'challenges.unlockHarvests' : 'challenges.unlockFeasts';
            hd._extra.appendChild(icon('lock'));
            card.appendChild(h('p', 'desc', tr(key, { n: u.n })));
            grid.appendChild(card);
            return;
          }
          const goal = F(Engine.challengeGoal(state, c.id));
          if (st === 'done') {
            // Done: "Completed" and the permanent reward only. No goal: goals scale with the best run,
            // so the number it would show now is not the one that was beaten.
            hd._extra.appendChild(icon('check'));
          } else {
            card.appendChild(h('p', 'desc', tr('challenge.' + c.id + '.desc', { goal })));
            card.appendChild(h('p', 'restrict', tr('challenge.' + c.id + '.restrict', { goal })));
            card.appendChild(h('p', 'goal-line', tr('challenges.goal', { goal })));
          }
          const rw = h('p', 'reward');
          rw.appendChild(h('span', 'reward-k', tr('challenges.reward')));
          rw.appendChild(document.createTextNode(tr('challenge.' + c.id + '.reward', { goal })));
          card.appendChild(rw);
          const ref = { id: c.id, card, hd };
          if (st === 'active') {
            ref.bar = bar();
            ref.prog = h('p', 'prog');
            card.appendChild(ref.bar); card.appendChild(ref.prog);
            const row = h('div', 'buy-row');
            row.appendChild(btn('btn danger', tr('challenges.abandon'), () => onChallengeAbandon(c.id)));
            card.appendChild(row);
          } else if (st !== 'done') {
            const row = h('div', 'buy-row');
            ref.start = btn('btn', tr('challenges.start'), () => onChallengeStart(c.id));
            row.appendChild(ref.start);
            card.appendChild(row);
          }
          refs.cards.push(ref);
          grid.appendChild(card);
        });
        root.appendChild(grid);
      },
      update(refs) {
        const s = state;
        refs.cards.forEach(r => {
          if (r.bar) {
            const p = Engine.challengeProgress(s);
            if (p) { setBar(r.bar._fill, p.cur / p.goal); setText(r.prog, FC(Math.min(p.cur, p.goal)) + ' / ' + F(p.goal)); }
          }
          if (r.start) setAction(r.start, !s.challenge.active);
        });
      },
    },

    achievements: {
      sig() {
        const s = state;
        return Object.keys(s.ach).length + '|' + automationSig() + '|' + Array.from(achFresh).join(',');
      },
      build(root, refs) {
        const s = state;
        refs.countN = h('span', 'card-extra');
        root.appendChild(paneHead(tr('ach.title'), [refs.countN]));
        refs.bonus = h('p', 'pane-intro');
        root.appendChild(refs.bonus);
        // automation + QoL
        const autos = buildAutomation();
        if (autos) {
          const sh = h('div', 'section-head');
          sh.appendChild(h('h3', 'section-title', tr('feast.automationTitle')));
          root.appendChild(sh);
          root.appendChild(autos);
          refs.autos = autos;
        }
        const q = ACHIEVEMENTS.filter(a => a.unlock && s.ach[a.id]);
        if (q.length) {
          const ql = h('div', 'qol-list');
          q.forEach(a => { const c = h('span', 'qol-chip'); c.appendChild(icon('check')); c.appendChild(document.createTextNode(tr('qol.' + a.unlock))); ql.appendChild(c); });
          root.appendChild(ql);
        }
        const grid = h('div', 'ach-grid');
        const isFresh = (a) => !!s.ach[a.id] && achFresh.has(a.id);
        ACHIEVEMENTS.filter(isFresh).concat(ACHIEVEMENTS.filter(a => !isFresh(a))).forEach(a => {
          const got = !!s.ach[a.id];
          const fresh = got && achFresh.has(a.id);
          const card = h('div', 'ach ' + (got ? 'got' : 'locked') + (fresh ? ' fresh' : ''));
          card.appendChild(icon(got ? 'trophy' : 'lock', 'ach-icon'));
          const txt = h('div', 'ach-text');
          const nm = h('strong', null, got ? tr('ach.' + a.id + '.name') : tr('ach.hidden'));
          if (fresh) nm.appendChild(h('span', 'new-tag', tr('ui.new')));
          txt.appendChild(nm);
          txt.appendChild(h('span', 'ach-desc', tr('ach.' + a.id + '.desc', { n: F(a.n) })));
          if (a.unlock) txt.appendChild(h('span', 'ach-unlock', tr('ach.unlocks', { name: tr('qol.' + a.unlock) })));
          card.appendChild(txt);
          card.title = tr('ach.' + a.id + '.name');
          grid.appendChild(card);
        });
        root.appendChild(grid);
      },
      update(refs) {
        const s = state;
        const n = Object.keys(s.ach).length;
        setText(refs.countN, tr('ach.count', { n, x: ACHIEVEMENTS.length }));
        setText(refs.bonus, tr('ach.bonus', { n: Math.round((Engine.achMult(s) - 1) * 100) }));
        if (refs.autos) refs.autos.querySelectorAll('.toggle').forEach(b => b._upd && b._upd());
        if (refs.autos && refs.autos._thr) refs.autos._thr.forEach(b => setFlag(b, 'on', state.auto.feastThreshold === b._v));
      },
    },

    stats: {
      sig() { return Engine.qol(state, 'eventLog') ? 'L' + state.events.log.length + ':' + (state.events.log[0] ? state.events.log[0].t + '' + state.events.log[0].claimed : '') : 'n'; },
      build(root, refs) {
        root.appendChild(paneHead(tr('stats.title')));
        const tbl = h('div', 'stats-list');
        refs.rows = {};
        ['clicks', 'lifetimeTrash', 'playTime', 'runTime', 'bestRun', 'feasts', 'harvests', 'tangerinesEarned', 'grapesEarned', 'skunkUses', 'crafts', 'goodEvents', 'badEvents'].forEach(k => {
          const row = h('div', 'stat-row');
          row.appendChild(h('span', 'stat-k', tr('stats.' + k)));
          const v = h('span', 'stat-v');
          row.appendChild(v);
          refs.rows[k] = v;
          tbl.appendChild(row);
        });
        root.appendChild(tbl);
        if (Engine.qol(state, 'eventLog')) {
          root.appendChild(h('h3', 'section-title', tr('stats.eventLog')));
          const log = h('ul', 'event-log');
          state.events.log.forEach(e => {
            const ev = EV[e.id];
            const li = h('li', 'log-' + (e.kind || 'good'));
            li.appendChild(h('span', 'log-t', FT(e.t || 0)));
            li.appendChild(icon(EV_ICON[e.id] || 'alert', 'log-i'));
            li.appendChild(h('span', 'log-n', tr('event.' + e.id + '.title')));
            const st = e.kind === 'bad' ? tr('stats.eventBad') : (e.claimed === true ? tr('stats.eventClaimed') : (e.claimed === false ? tr('stats.eventMissed') : '…'));
            li.appendChild(h('span', 'log-s', st));
            log.appendChild(li);
          });
          root.appendChild(log);
        }
      },
      update(refs) {
        const s = state, st = s.stats, r = refs.rows;
        setText(r.clicks, F(st.clicks));
        setText(r.lifetimeTrash, F(st.lifetimeTrash));
        setText(r.playTime, FT(st.playTime));
        setText(r.runTime, FT(s.runTime));
        setText(r.bestRun, F(st.bestRunTotal));
        setText(r.feasts, F(st.feasts));
        setText(r.harvests, F(st.harvests));
        setText(r.tangerinesEarned, F(st.tangerinesEarned));
        setText(r.grapesEarned, F(st.grapesEarned));
        setText(r.skunkUses, F(st.skunkUses));
        setText(r.crafts, F(st.craftsTotal));
        setText(r.goodEvents, F(st.goodEvents));
        setText(r.badEvents, F(st.badEvents));
      },
    },

    options: {
      sig() { return 'o'; },
      build(root) {
        root.appendChild(paneHead(tr('options.title')));
        const form = h('div', 'options');
        // language
        const langs = (typeof LANGS !== 'undefined' && LANGS) ? LANGS : { en: 'English', es: 'Español' };
        form.appendChild(optRow(tr('options.language'), selectEl(Object.keys(langs).map(k => [k, langs[k]]), settings.lang, v => {
          settings.lang = v; saveSettings(); applyLang(); sfx('toggle'); renderNow();
        })));
        form.appendChild(optRow(tr('options.theme'), selectEl(THEMES.map(k => [k, tr('theme.' + k)]), settings.theme, v => {
          settings.theme = v; saveSettings(); applySettings(); sfx('toggle');
        })));
        form.appendChild(optRow(tr('options.notation'), selectEl([['suffix', tr('options.notationSuffix')], ['sci', tr('options.notationSci')]], settings.notation, v => {
          settings.notation = v; saveSettings(); structVer++; sfx('toggle');
        })));
        form.appendChild(optRow(tr('options.music'), sliderEl(settings.musicVolume, v => {
          settings.musicVolume = v; musicCall('setVolume', v / 100); saveSettings();
        })));
        form.appendChild(optRow(tr('options.sfx'), sliderEl(settings.sfxVolume, v => {
          settings.sfxVolume = v; musicCall('setSfxVolume', v / 100); saveSettings(); sfx('click');
        })));
        root.appendChild(form);
        const row = h('div', 'opt-buttons');
        const ib = (cls, ico, label, fn) => { const b = btn(cls, '', fn); b.appendChild(icon(ico)); b.appendChild(document.createTextNode(label)); return b; };
        row.appendChild(ib('btn', 'save', tr('options.save'), () => { save(true); toast(tr('ui.saved'), '', 'check'); }));
        row.appendChild(ib('btn', 'upload', tr('options.export'), onExport));
        row.appendChild(ib('btn', 'download', tr('options.import'), onImport));
        row.appendChild(ib('btn danger', 'reset', tr('options.reset'), onReset));
        root.appendChild(row);
      },
      update() { /* static */ },
    },
  };

  // ---------------------------------------------------------------- feedback tab
  // Ideas, complaints and bugs go to the author's Google Form: a hidden POST to its formResponse
  // address (configuration and how to fill it in: feedback-config.js). Always visible, last tab.
  // The draft lives here, not in the DOM, so a pane rebuild (prestige, language) never loses it.
  Object.assign(LUCIDE, {
    send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>',
    wifiOff: '<path d="M12 20h.01"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/><path d="M5 12.859a10 10 0 0 1 5.17-2.69"/><path d="M19 12.859a10 10 0 0 0-2.007-1.523"/><path d="M2 8.82a15 15 0 0 1 4.177-2.643"/><path d="M22 8.82a15 15 0 0 0-11.288-3.764"/><path d="m2 2 20 20"/>',
  });
  // [id, value sent to the form] — the form's multiple-choice options are the English words
  const FB_TYPES = [['idea', 'Idea'], ['complaint', 'Complaint'], ['bug', 'Bug'], ['other', 'Other']];
  const FB_SENT_KEY = 'bandaContenedor.feedbackSent';
  const FB_MAX_SENT = 20;
  const FB_CONTACT_MAX = 200;
  const fbDraft = { type: 'idea', message: '', contact: '' };
  let fbStatus = null;      // null | 'sending' | 'sent' | 'error' | 'offline' | 'empty' | 'wait'
  let fbSending = false;

  function fbConfig() {
    const c = (typeof FEEDBACK !== 'undefined' && FEEDBACK && typeof FEEDBACK === 'object') ? FEEDBACK : {};
    const f = c.fields || {};
    const entry = (v) => { v = String(v || '').trim(); return /^\d+$/.test(v) ? 'entry.' + v : v; };
    return {
      action: String(c.formAction || '').trim().replace(/\/viewform(\?.*)?$/, '/formResponse'),
      fields: { type: entry(f.type), message: entry(f.message), contact: entry(f.contact), meta: entry(f.meta) },
      version: String(c.version || '').trim(),
      maxLength: c.maxLength > 0 ? Math.floor(c.maxLength) : 1000,
      cooldown: c.cooldownSeconds >= 0 ? Number(c.cooldownSeconds) : 60,
    };
  }
  function fbConfigured(cfg) { return /^https:\/\/\S+$/.test(cfg.action) && !!cfg.fields.message; }
  function fbLoadSent() {
    try {
      const a = JSON.parse(localStorage.getItem(FB_SENT_KEY));
      return Array.isArray(a) ? a.filter(x => x && typeof x.m === 'string' && Number.isFinite(x.t)) : [];
    } catch (e) { return []; }
  }
  function fbStoreSent(list) { try { localStorage.setItem(FB_SENT_KEY, JSON.stringify(list.slice(0, FB_MAX_SENT))); } catch (e) { /* storage blocked */ } }
  function fbWaitLeft(cfg) {
    const last = fbLoadSent()[0];
    return last ? Math.max(0, Math.ceil(cfg.cooldown - (Date.now() - last.t) / 1000)) : 0;
  }
  // build number = the ?v= cache-buster on the game.js script tag
  function fbBuild() {
    const sc = document.querySelector('script[src*="game.js"]');
    const m = sc && /[?&]v=([^&#]+)/.exec(sc.getAttribute('src') || '');
    return m ? m[1] : '';
  }
  function fbAgent() {
    const ua = navigator.userAgent || '';
    const pick = (re, name) => { const m = re.exec(ua); return m ? name + ' ' + m[1] : null; };
    const br = pick(/Edg\/(\d+)/, 'Edge') || pick(/OPR\/(\d+)/, 'Opera') || pick(/Firefox\/(\d+)/, 'Firefox') ||
      pick(/Chrome\/(\d+)/, 'Chrome') || pick(/Version\/(\d+)[\d.]* (?:Mobile\/\S+ )?Safari/, 'Safari') || 'other browser';
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows'
      : /Mac OS X/.test(ua) ? 'macOS' : /CrOS/.test(ua) ? 'ChromeOS' : /Linux/.test(ua) ? 'Linux' : 'other OS';
    return br + ' · ' + os + ' · ' + window.innerWidth + '×' + window.innerHeight;
  }
  // "Game info": what helps the author place a report. Shown to the player before sending.
  function fbMeta(cfg) {
    const st = state.stats;
    const b = fbBuild();
    const ver = cfg.version ? cfg.version + (b ? ' (build ' + b + ')' : '') : (b ? 'build ' + b : 'unknown version');
    return [ver, 'lang ' + settings.lang, 'played ' + FT(st.playTime), 'feasts ' + st.feasts, 'harvests ' + st.harvests, fbAgent()].join(' · ');
  }
  function fbSend(refs) {
    const cfg = fbConfig();
    if (!fbConfigured(cfg) || fbSending) return;
    const msg = fbDraft.message.trim().slice(0, cfg.maxLength);
    if (!msg) { fbStatus = 'empty'; sfx('error'); fbUpdate(refs); return; }
    if (fbWaitLeft(cfg) > 0) { fbStatus = 'wait'; sfx('error'); fbUpdate(refs); return; }
    if (navigator.onLine === false) { fbStatus = 'offline'; sfx('error'); fbUpdate(refs); return; }
    const type = FB_TYPES.find(x => x[0] === fbDraft.type) || FB_TYPES[0];
    const contact = fbDraft.contact.trim().slice(0, FB_CONTACT_MAX);
    const body = new URLSearchParams();
    if (cfg.fields.type) body.append(cfg.fields.type, type[1]);
    body.append(cfg.fields.message, msg);
    if (cfg.fields.contact && contact) body.append(cfg.fields.contact, contact);
    if (cfg.fields.meta) body.append(cfg.fields.meta, fbMeta(cfg));
    fbSending = true; fbStatus = 'sending'; fbUpdate(refs);
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = setTimeout(() => { if (ctrl) ctrl.abort(); }, 15000);
    let req;
    try {
      req = fetch(cfg.action, {
        method: 'POST', mode: 'no-cors',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(), signal: ctrl ? ctrl.signal : undefined,
      });
    } catch (e) { req = Promise.reject(e); }
    req.then(() => {
      // no-cors: the answer is opaque, so reaching the server is the only success signal there is
      const list = fbLoadSent();
      list.unshift({ t: Date.now(), type: type[0], m: msg });
      fbStoreSent(list);
      fbDraft.message = '';
      fbStatus = 'sent';
      sfx('claim');
    }, () => {
      fbStatus = navigator.onLine === false ? 'offline' : 'error';
      sfx('error');
    }).then(() => {
      clearTimeout(timer);
      fbSending = false;
      if (activeTab === 'feedback') renderPane(true);
    });
  }
  function fbUpdate(refs) {
    if (!refs || !refs.ta) return;
    const cfg = fbConfig();
    refs.typeBtns.forEach(b => {
      const on = fbDraft.type === b._k;
      setFlag(b, 'on', on);
      if (b._p !== on) { b._p = on; b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    });
    const ph = tr('feedback.placeholder.' + fbDraft.type);
    if (refs.ta.placeholder !== ph) refs.ta.placeholder = ph;
    const len = refs.ta.value.length;
    setText(refs.count, tr('feedback.count', { n: len, x: cfg.maxLength }));
    setFlag(refs.count, 'near', len >= cfg.maxLength * 0.9);
    if (refs.meta) setText(refs.meta, fbMeta(cfg));
    if (!refs.send) return;
    const wait = fbWaitLeft(cfg);
    const empty = !fbDraft.message.trim();
    setText(refs.sendLabel, tr(fbSending ? 'feedback.sending' : 'feedback.send'));
    setAction(refs.send, !fbSending && !empty && wait <= 0);
    refs.send.setAttribute('aria-disabled', (fbSending || empty || wait > 0) ? 'true' : 'false');
    // one status line: what just happened first, then the cooldown
    let kind = fbStatus;
    if (kind === 'wait' && wait <= 0) kind = fbStatus = null;
    if (!kind && wait > 0) kind = 'wait';
    const text = !kind ? '' : kind === 'wait' ? tr('feedback.wait', { s: wait }) : tr('feedback.' + kind);
    const st = refs.status;
    if (st._k !== kind || st._t2 !== text) {
      st._k = kind; st._t2 = text;
      st.innerHTML = '';
      st.className = 'fb-status' + (kind ? ' ' + kind : '');
      if (kind) {
        const ico = { sending: 'send', sent: 'check', error: 'alert', offline: 'wifiOff', empty: 'info', wait: 'hourglass' }[kind];
        st.appendChild(icon(ico));
        st.appendChild(h('span', null, text));
      }
    }
  }
  function fbField(labelText, control, id) {
    const wrap = h('div', 'fb-field');
    const lab = h('label', 'fb-label', labelText);
    lab.htmlFor = id;
    control.id = id;
    wrap.appendChild(lab);
    wrap.appendChild(control);
    return wrap;
  }
  PANES.feedback = {
    stable: true,
    sig() { return 'fb' + (fbConfigured(fbConfig()) ? 1 : 0); },
    build(root, refs) {
      const cfg = fbConfig();
      const ok = fbConfigured(cfg);
      root.appendChild(paneHead(tr('tab.feedback')));
      root.appendChild(h('p', 'pane-intro', tr('feedback.intro')));
      const form = h('div', 'fb-form');
      // type: a segmented control
      const typeWrap = h('div', 'fb-field');
      const typeLab = h('span', 'fb-label', tr('feedback.type'));
      typeLab.id = 'fbTypeLabel';
      typeWrap.appendChild(typeLab);
      const seg = h('div', 'fb-seg');
      seg.setAttribute('role', 'group');
      seg.setAttribute('aria-labelledby', 'fbTypeLabel');
      refs.typeBtns = FB_TYPES.map(([k]) => {
        const b = btn('fb-seg-btn', tr('feedback.type.' + k), () => {
          if (fbDraft.type === k) return;
          fbDraft.type = k; sfx('toggle'); fbUpdate(refs);
        });
        b._k = k;
        seg.appendChild(b);
        return b;
      });
      typeWrap.appendChild(seg);
      form.appendChild(typeWrap);
      // message + counter
      refs.ta = h('textarea', 'fb-text');
      refs.ta.maxLength = cfg.maxLength;
      refs.ta.rows = 6;
      refs.ta.value = fbDraft.message;
      refs.ta.addEventListener('input', () => {
        fbDraft.message = refs.ta.value;
        if (fbStatus && fbStatus !== 'sending') fbStatus = null;
        fbUpdate(refs);
      });
      const msgField = fbField(tr('feedback.message'), refs.ta, 'fbMessage');
      refs.count = h('span', 'fb-count');
      refs.count.setAttribute('aria-live', 'off');
      msgField.appendChild(refs.count);
      form.appendChild(msgField);
      // optional contact
      const contact = h('input', 'fb-input');
      contact.type = 'text';
      contact.maxLength = FB_CONTACT_MAX;
      contact.autocomplete = 'off';
      contact.spellcheck = false;
      contact.value = fbDraft.contact;
      contact.addEventListener('input', () => { fbDraft.contact = contact.value; });
      const cField = fbField(tr('feedback.contact'), contact, 'fbContact');
      const hint = h('p', 'fb-hint', tr('feedback.contactHint'));
      hint.id = 'fbContactHint';
      contact.setAttribute('aria-describedby', 'fbContactHint');
      cField.appendChild(hint);
      form.appendChild(cField);
      // what goes along with the message, in plain sight
      const meta = h('div', 'fb-meta');
      meta.appendChild(h('span', 'fb-label', tr('feedback.info')));
      refs.meta = h('code', 'fb-meta-v', fbMeta(cfg));
      meta.appendChild(refs.meta);
      form.appendChild(meta);
      // send, or a quiet note while the author has not set the form up
      const actions = h('div', 'fb-actions');
      if (ok) {
        refs.send = btn('btn', '', () => fbSend(refs));
        refs.send.appendChild(icon('send'));
        refs.sendLabel = h('span');
        refs.send.appendChild(refs.sendLabel);
        actions.appendChild(refs.send);
        refs.status = h('p', 'fb-status');
        refs.status.setAttribute('role', 'status');
        refs.status.setAttribute('aria-live', 'polite');
        actions.appendChild(refs.status);
      } else {
        const note = h('p', 'fb-note');
        note.appendChild(icon('info'));
        note.appendChild(h('span', null, tr('feedback.notConfigured')));
        actions.appendChild(note);
      }
      form.appendChild(actions);
      root.appendChild(form);
      // the player's own copy of what they sent (this device only)
      const sent = fbLoadSent();
      if (sent.length) {
        const head = h('div', 'section-head');
        head.appendChild(h('h3', 'section-title', tr('feedback.recent')));
        head.appendChild(h('span', 'fb-hint', tr('feedback.recentHint')));
        root.appendChild(head);
        const ul = h('ul', 'fb-recent');
        let when = null;
        try { when = new Intl.DateTimeFormat(settings.lang, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { when = null; }
        sent.forEach(x => {
          const li = h('li');
          const top = h('div', 'fb-recent-head');
          const kind = FB_TYPES.some(tp => tp[0] === x.type) ? x.type : 'other';
          top.appendChild(h('span', 'fb-recent-type', tr('feedback.type.' + kind)));
          top.appendChild(h('span', 'fb-recent-t', when ? when.format(new Date(x.t)) : new Date(x.t).toLocaleString()));
          li.appendChild(top);
          li.appendChild(h('p', 'fb-recent-m', x.m));
          ul.appendChild(li);
        });
        root.appendChild(ul);
      }
      fbUpdate(refs);
    },
    update(refs) { fbUpdate(refs); },
  };

  // ---------------------------------------------------------------- pane helpers
  function researchShown(id) {
    const s = state;
    if (s.research[id] > 0) return true;
    if (Engine.researchVisible(s, id)) { seenResearch.add(id); return true; }
    return seenResearch.has(id) && !Engine.restrict(s).noResearch;
  }
  function researchParams(rs) {
    const v = rs.effect.value;
    const p = { x: fmtMult(v), s: v, n: v };
    if (rs.effect.key === 'stickyClick') p.n = Math.round(v * 100);
    if (rs.effect.key === 'hireCostMult') p.n = Math.round((1 - v) * 100);
    return p;
  }
  function researchEffectLine(rs, lvl, capped) {
    const k = rs.effect.key, v = rs.effect.value;
    const val = (l) => {
      if (k === 'skunkDuration') return '+' + (v * l) + 's';
      if (k === 'skunkCooldown') return '−' + (v * l) + 's';
      if (k === 'stickyClick') return '+' + Math.round(v * l * 100) + '%';
      return '×' + fmtMult(Math.pow(v, l));
    };
    return capped ? val(lvl) + ' (' + tr('ui.max') + ')' : val(lvl) + ' → ' + val(lvl + 1);
  }
  function recipeParams(id) {
    const s = state;
    const rc = REC[id];
    const e = rc.effect;
    let n = 0, x = 0;
    if (id === 'coat') {
      n = e.trashPerSec * Math.pow(1.5, L('lining')) * (s.challenge.done.raccoonsOnly ? CH.raccoonsOnly.reward.coatMult : 1);
      x = e.clothesPerSec;
    } else if (id === 'gang') { n = e.trashPerSec * Math.pow(2, L('megaphone')); x = n; }
    else if (e.opossumMultAdd != null) { n = Math.round(e.opossumMultAdd * 100); x = 1 + e.opossumMultAdd; }
    else if (e.secondaryMultAdd != null) { n = Math.round(e.secondaryMultAdd * 100); x = Math.round(e.allMultAdd * 100); }
    else if (e.clickMultAdd != null) { n = Math.round(e.clickMultAdd * 100); x = 1 + e.clickMultAdd; }
    else if (e.allMultPow != null) { n = e.allMultPow; x = e.allMultPow; }
    return { n: F(n), x: typeof x === 'number' ? fmtMult(x) : x };
  }
  function shopParams(item, lvl) {
    const e = item.effect;
    const p = { x: '', n: '' };
    if (e.values) {
      const v = e.values[Math.min(lvl, e.values.length - 1)];
      p.n = v < 1 ? Math.round(v * 100) : F(v); p.x = p.n;
    } else if (typeof e.value === 'number') {
      p.x = fmtMult(e.value);
      p.n = e.value < 1 ? Math.round(e.value * 100) : e.value;
      if (e.key === 'eventNose') { p.x = fmtMult(CONFIG.EVENTS.noseIntervalMult); p.n = Math.round((1 - CONFIG.EVENTS.noseIntervalMult) * 100); p.s = CONFIG.EVENTS.noseClaimBonus; }
    } else if (e.value && typeof e.value === 'object') {
      const k = Object.keys(e.value)[0]; p.n = e.value[k]; p.x = p.n;
    } else if (typeof e.value === 'string') {
      p.name = tr('creature.' + e.value + '.name');
    }
    return p;
  }
  function buildShop(root, table, kind) {
    const grid = h('div', 'cards shop ' + kind);
    const refs = [];
    let lastCat = null;
    shopOrder(table, kind).forEach(item => {
      if (kind === 'tshop' && item.category !== lastCat) {
        lastCat = item.category;
        if (item.category === 'automation') grid.appendChild(h('div', 'grid-sep', tr('feast.automationTitle')));
      }
      const card = h('div', 'card shop-item');
      const hd = cardHead(null, tr(kind + '.' + item.id + '.name'));
      card.appendChild(hd);
      const desc = h('p', 'desc');
      card.appendChild(desc);
      const row = h('div', 'buy-row');
      const b = btn('btn', tr('ui.buy'), () => {
        const ok = kind === 'tshop' ? Engine.buyTshop(state, item.id) : Engine.buyGshop(state, item.id);
        if (!ok) { sfx('error'); return; }
        sfx('shop'); structVer++; save(false); renderNow();
      });
      const cost = costEl(kind === 'tshop' ? 'citrus' : 'grape');
      row.appendChild(b); row.appendChild(cost);
      card.appendChild(row);
      refs.push({ item, hd, desc, b, cost, card });
      grid.appendChild(card);
    });
    root.appendChild(grid);
    return refs;
  }
  function updateShop(refs, kind) {
    const s = state;
    const have = kind === 'tshop' ? s.tangerines : s.grapes;
    refs.forEach(r => {
      const lvl = s[kind][r.item.id] || 0;
      const cap = r.item.costs.length;
      setText(r.hd._extra, lvl + '/' + cap);
      setText(r.desc, tr(kind + '.' + r.item.id + '.desc', shopParams(r.item, lvl)));
      const c = kind === 'tshop' ? Engine.tshopCost(s, r.item.id) : Engine.gshopCost(s, r.item.id);
      if (c == null) {
        setCost(r.cost, null); setText(r.b, tr('ui.max')); setAction(r.b, false); setFlag(r.card, 'maxed', true);
      } else {
        setCost(r.cost, c, c > have);
        setText(r.b, tr('ui.buy'));
        setAction(r.b, c <= have);
        setFlag(r.card, 'maxed', false);
      }
    });
  }
  function challengeStatus(id) {
    const s = state;
    if (s.challenge.active === id) return 'active';
    if (s.challenge.done[id]) return 'done';
    if (!Engine.challengeUnlocked(s, id)) return 'locked';
    return 'available';
  }
  function automationSig() {
    const s = state;
    return ['alarm', 'autoOpossum', 'autoRaccoon', 'autoSkunk', 'autoResearch', 'workshop'].map(k => s.tshop[k] ? 1 : 0).join('') +
      (s.gshop.catcher ? 1 : 0) + (s.gshop.autoFeast ? 1 : 0) +
      (s.tshop.workshop ? RECIPES.map(r => Engine.recipeVisible(s, r.id) ? 1 : 0).join('') : '');
  }
  function buildAutomation() {
    const s = state;
    const box = h('div', 'automation');
    let any = false;
    const add = (n) => { box.appendChild(n); any = true; };
    if (s.tshop.alarm >= 1) add(toggleBtn(() => state.auto.skunk, v => { state.auto.skunk = v; }, tr('auto.skunk')));
    CREATURES.forEach(c => {
      const k = 'auto' + c.id[0].toUpperCase() + c.id.slice(1);
      if (s.tshop[k] >= 1) add(toggleBtn(() => state.auto.hire[c.id], v => { state.auto.hire[c.id] = v; }, tr('auto.hire', { name: tr('creature.' + c.id + '.name') })));
    });
    if (s.tshop.autoResearch >= 1) add(toggleBtn(() => state.auto.research, v => { state.auto.research = v; }, tr('auto.research')));
    if (s.tshop.workshop >= 1) {
      // Only recipes the player has discovered this run; hidden ones would spoil the workshop.
      RECIPES.filter(r => Engine.recipeVisible(s, r.id)).forEach(r => add(toggleBtn(() => state.auto.craft[r.id], v => { state.auto.craft[r.id] = v; }, tr('auto.craft', { name: tr('recipe.' + r.id + '.name') }))));
    }
    if (s.gshop.catcher >= 1) add(toggleBtn(() => state.auto.claim, v => { state.auto.claim = v; }, tr('auto.claim')));
    if (s.gshop.autoFeast >= 1) {
      add(toggleBtn(() => state.auto.feast, v => { state.auto.feast = v; }, tr('auto.feast')));
      const thr = h('div', 'buy-amount');
      box._thr = [];
      (CONFIG.AUTO.feastThresholds || [0.5, 1, 2, 4]).forEach(v => {
        const b = btn('chipbtn', tr('auto.feastThreshold', { x: v }), () => { state.auto.feastThreshold = v; sfx('toggle'); });
        b._v = v; box._thr.push(b); thr.appendChild(b);
      });
      add(thr);
    }
    return any ? box : null;
  }
  function optRow(label, control) {
    const row = h('label', 'opt-row');
    row.appendChild(h('span', 'opt-label', label));
    row.appendChild(control);
    return row;
  }
  function selectEl(options, value, onChange) {
    const sel = h('select');
    options.forEach(([v, l]) => { const o = h('option', null, l); o.value = v; if (v === value) o.selected = true; sel.appendChild(o); });
    sel.addEventListener('change', () => onChange(sel.value));
    return sel;
  }
  function sliderEl(value, onInput) {
    const wrap = h('span', 'slider');
    const r = h('input');
    r.type = 'range'; r.min = 0; r.max = 100; r.step = 1; r.value = value;
    const v = h('span', 'slider-v', value + '%');
    r.addEventListener('input', () => { const n = Number(r.value); v.textContent = n + '%'; onInput(n); });
    wrap.appendChild(r); wrap.appendChild(v);
    return wrap;
  }

  // ---------------------------------------------------------------- prestige / challenge actions
  function resetList(keys) {
    const ul = h('ul', 'reset-list');
    keys.forEach(k => ul.appendChild(h('li', null, k)));
    return ul;
  }
  function onFeastClick() {
    const s = state;
    if (!Engine.canFeast(s)) { sfx('error'); toast(tr('feast.notReady', { next: F(Engine.nextTangerineAt(s)) })); return; }
    const body = h('div');
    const fig = gainFigure('citrus'); fig.classList.add('tangerine', 'big-gain');
    fig._n.textContent = tr('feast.gain', { gain: F(Engine.feastGain(s)) });
    body.appendChild(fig);
    body.appendChild(h('p', null, tr('feast.confirmBody', { gain: F(Engine.feastGain(s)) })));
    confirmModal(tr('feast.confirmTitle'), body, () => {
      const g = Engine.doFeast(state);
      if (g > 0) { sfx('feast'); toast(tr('feast.gain', { gain: F(g) }), 'tangerine', 'citrus'); afterPrestige(); }
    });
  }
  function onHarvestClick() {
    const s = state;
    if (!Engine.canHarvest(s)) { sfx('error'); return; }
    const body = h('div');
    const fig = gainFigure('grape'); fig.classList.add('grape', 'big-gain');
    fig._n.textContent = tr('harvest.gain', { gain: F(Engine.harvestGain(s)) });
    body.appendChild(fig);
    body.appendChild(h('p', null, tr('harvest.confirmBody', { gain: F(Engine.harvestGain(s)) })));
    confirmModal(tr('harvest.confirmTitle'), body, () => {
      const g = Engine.doHarvest(state);
      if (g > 0) { sfx('harvest'); toast(tr('harvest.gain', { gain: F(g) }), 'grape', 'grape'); afterPrestige(); }
    });
  }
  function onChallengeAbandon(id) {
    confirmModal(tr('challenges.abandonTitle'), tr('challenges.abandonBody'), () => {
      if (state.challenge.active !== id) return;
      Engine.abandonChallenge(state); sfx('toggle'); structVer++; renderNow();
    }, true);
  }
  function onChallengeStart(id) {
    const s = state;
    if (s.challenge.active) { sfx('error'); return; }
    const body = h('div');
    body.appendChild(h('p', 'restrict', tr('challenge.' + id + '.restrict', { goal: F(Engine.challengeGoal(state, id)) })));
    body.appendChild(h('p', null, tr('challenges.confirmBody', { gain: F(Engine.feastGain(s)) })));
    confirmModal(tr('challenges.confirmTitle') + ' — ' + tr('challenge.' + id + '.name'), body, () => {
      if (Engine.startChallenge(state, id)) { sfx('challengeStart'); afterPrestige(); }
      else sfx('error');
    });
  }
  function afterPrestige() {
    seenResearch.clear();
    structVer++;
    updateLayer();
    save(false);
    renderNow();
  }
  function updateLayer() {
    musicCall('setLayer', state.stats.harvests >= 1 ? 2 : (state.stats.feasts >= 1 ? 1 : 0));
  }
  function showWon() {
    if (wonShown) return;
    wonShown = true;
    sfx('won');
    showModal({ cls: 'won', icon: 'crown', title: tr('monument.won.title'), body: tr('monument.won.desc'), buttons: [{ label: tr('ui.close'), primary: true }] });
    toast(tr('notice.won'), 'grape', 'crown');
  }

  // ---------------------------------------------------------------- options actions
  function encodeSave() {
    const str = Engine.serialize(state);
    return btoa(unescape(encodeURIComponent(str)));
  }
  function onExport() {
    save(false);
    const wrap = h('div');
    wrap.appendChild(h('p', 'modal-hint', tr('options.exportHint')));
    const ta = h('textarea', 'save-text');
    ta.readOnly = true;
    ta.value = encodeSave();
    ta.setAttribute('aria-label', tr('options.export'));
    wrap.appendChild(ta);
    const status = h('p', 'copy-status');
    status.setAttribute('aria-live', 'polite');
    wrap.appendChild(status);
    const copy = () => {
      const done = () => { status.textContent = ''; status.appendChild(icon('check')); status.appendChild(document.createTextNode(tr('options.copied'))); };
      ta.select();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ta.value).then(done, () => { if (document.execCommand('copy')) done(); });
        else if (document.execCommand('copy')) done();
      } catch (e) { /* the text stays selected for a manual copy */ }
      return true;   // keep the dialog open
    };
    showModal({ title: tr('options.export'), icon: 'upload', body: wrap, buttons: [
      { label: tr('ui.close') },
      { label: tr('options.copy'), primary: true, fn: copy },
    ] });
    setTimeout(() => { ta.select(); }, 30);
  }
  function onImport() {
    const wrap = h('div');
    wrap.appendChild(h('p', 'modal-hint', tr('options.importPrompt')));
    const ta = h('textarea', 'save-text');
    ta.setAttribute('aria-label', tr('options.import'));
    wrap.appendChild(ta);
    showModal({ title: tr('options.import'), icon: 'download', body: wrap, buttons: [
      { label: tr('ui.cancel') },
      { label: tr('ui.confirm'), primary: true, fn: () => {
        let str = null;
        try {
          str = decodeURIComponent(escape(atob(ta.value.trim())));
          const obj = JSON.parse(str);
          if (!obj || typeof obj !== 'object' || obj.v !== CONFIG.SAVE_VERSION) throw new Error('bad');
        } catch (e) { toast(tr('options.importError'), 'bad', 'alert'); sfx('error'); return true; }
        state = Engine.deserialize(str);
        resetUiForNewState();
        save(false);
        toast(tr('options.importOk'), 'good', 'check');
        return false;
      } },
    ] });
  }
  function onReset() {
    confirmModal(tr('options.reset'), tr('options.resetConfirm1'), () => {
      setTimeout(() => {
        confirmModal(tr('options.reset'), tr('options.resetConfirm2'), () => {
          settings.achSeen = []; saveSettings();
          resetting = true;
          try { localStorage.removeItem(CONFIG.SAVE_KEY); } catch (e) { /* ignore */ }
          location.reload();
        }, true);
      }, 0);
    }, true);
  }
  function resetUiForNewState() {
    seenResearch.clear();
    removeGoodCard();
    badCards.slice().forEach(dropBad);
    knownTabs.clear(); newTabs.clear();
    TABS.forEach(id => { if (tabUnlocked(id)) knownTabs.add(id); });
    wonShown = !!state.won;
    lastRunTime = state.runTime;
    settings.achSeen = Object.keys(state.ach).filter(id => state.ach[id]); saveSettings();
    achFresh.clear(); attnTabs.clear();
    Object.keys(attnPrev).forEach(k => delete attnPrev[k]);
    structVer++;
    updateLayer();
    renderNow();
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (state.runTime < lastRunTime - 0.5) { seenResearch.clear(); structVer++; }
    lastRunTime = state.runTime;
    const now = Date.now();
    if (activeTab === 'achievements') markAchievementsSeen();
    updateAttention(now);
    autoClickFeedback(now);
    renderTop();
    renderGoal();
    renderAlley();
    renderEvents();
    renderTabs();
    renderPane(false);
  }
  function renderNow() { lastRender = Date.now(); render(); }

  // ---------------------------------------------------------------- input
  function bindInput() {
    const dump = $('dumpster');
    dump.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      doClick(e.clientX, e.clientY);
    });
    dump.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) doClick(null, null);
      }
    });
    dump.addEventListener('click', (e) => e.preventDefault());
    $('goalHelp').addEventListener('click', (e) => { e.stopPropagation(); showGoalHelp(); });
    $('goalbar').addEventListener('click', () => { if (goalTarget) selectTab(goalTarget); });
    $('skunkBtn').addEventListener('click', () => {
      if (!Engine.activateSkunks(state)) { sfx('error'); return; }
      sfx('skunkOn');
      renderNow();
    });
    document.addEventListener('keydown', (e) => {
      if (modalOpen) {
        if (e.key === 'Escape') nextModal();
        return;
      }
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^[1-9]$/.test(e.key)) {
        const vis = visibleTabs();
        const id = vis[Number(e.key) - 1];
        if (id) selectTab(id);
      }
    });
    $('modalRoot').addEventListener('pointerdown', (e) => {
      if (e.target === $('modalRoot')) nextModal();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) save(false);
    });
    window.addEventListener('beforeunload', () => save(false));
    window.addEventListener('pagehide', () => save(false));
    window.addEventListener('resize', measureChrome);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(measureChrome);
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    applyLang();
    applySettings();
    loadGame();
    lastRunTime = state.runTime;
    wonShown = !!state.won;
    handleNotices((Engine.checkAchievements(state) || []).map(id => ({ type: 'achievement', id })));
    updateLayer();
    buildTop();
    buildTabs();
    bindInput();
    if (state.events.pending) ensureGoodCard();
    if (!Array.isArray(settings.achSeen)) {
      // older saves: what is already earned counts as seen, so the tab does not light up with old news
      settings.achSeen = Object.keys(state.ach).filter(id => state.ach[id]);
      if (hadSettings || hadSave) saveSettings();
    }
    renderNow();
    if (!hadSave && !hadSettings) showFirstRun();
    lastTick = Date.now();
    requestAnimationFrame(frame);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
