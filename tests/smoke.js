const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const root = path.resolve(__dirname, '..');
const errors = [];
const virtualConsole = new VirtualConsole();
virtualConsole.on('jsdomError', (e) => errors.push('jsdom: ' + (e.stack || e.message)));

const appCode = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const serviceWorkerCode = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
const versionCode = fs.readFileSync(path.join(root, 'nexa-version.js'), 'utf8');
const rawHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const version = (versionCode.match(/NEXA_VERSION = '([^']+)'/) || [])[1];
const html = rawHtml
  .replace(/<script src="vendor\/[^"]+"><\/script>/g, '')
  .replace(/<script src="nexa-version\.js"><\/script>/g, '')
  .replace(/<script src="app\.js"><\/script>/g, '');

function check(name, fn) {
  try {
    const ok = fn();
    console.log((ok ? 'PASS' : 'FAIL') + ' ' + name);
    if (!ok) errors.push('check failed: ' + name);
  } catch (e) {
    console.log('ERROR ' + name);
    errors.push('check error: ' + name + ': ' + e.stack);
  }
}

check('single source version', () => !!version && serviceWorkerCode.includes("'nexa-shell-' + NEXA_VERSION") && rawHtml.includes('<script src="nexa-version.js"></script>') && !rawHtml.includes('?v='));
check('app shell uses unversioned assets', () => ["'./app.js'", "'./styles.css'", "'./nexa-version.js'"].every((marker) => serviceWorkerCode.includes(marker)));
check('new features present in app.js', () => ['nexa-stats', 'data-queue-play', 'data-advanced', 'renderStatsView'].every((marker) => appCode.includes(marker)));

const dom = new JSDOM(html, { url: 'http://localhost/', runScripts: 'dangerously', pretendToBeVisual: true, virtualConsole });
const { window } = dom;
window.addEventListener('error', (e) => errors.push('window error: ' + ((e.error && e.error.stack) || e.message)));

window.scrollTo = function () {};
const media = window.HTMLMediaElement.prototype;
media.play = function () { this.dispatchEvent(new window.Event('play')); return Promise.resolve(); };
media.pause = function () { this.dispatchEvent(new window.Event('pause')); };
media.load = function () {};
window.HTMLElement.prototype.requestFullscreen = function () { return Promise.resolve(); };
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.HTMLDialogElement.prototype.close = function () {
  if (this.open) {
    this.open = false;
    this.dispatchEvent(new window.Event('close'));
  }
};

check('view announcer exists', () => !!window.document.getElementById('view-announcer'));

for (const file of ['nexa-version.js', 'vendor/compat.js', 'app.js']) {
  try { window.eval(fs.readFileSync(path.join(root, file), 'utf8')); }
  catch (e) { errors.push('eval ' + file + ': ' + e.stack); }
}

const $ = (id) => window.document.getElementById(id);
const click = (el) => el.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
const change = (el, value) => { el.value = value; el.dispatchEvent(new window.Event('change', { bubbles: true })); };

check('home renders', () => $('main-content').innerHTML.includes('hero'));
check('queue count hidden initially', () => $('queue-nav-count').hidden === true);
check('stats navigation exists', () => !!window.document.querySelector('[data-view="estatisticas"]'));

click(window.document.querySelector('[data-view="estatisticas"]'));
check('stats view renders', () => $('main-content').innerHTML.includes('Estat'));
check('stats start empty', () => $('main-content').innerHTML.includes('<strong>0</strong>'));

click(window.document.querySelector('[data-view="filmes"]'));
check('browse view renders', () => !!$('sort-select') && !!$('advanced-toggle'));
click($('advanced-toggle'));
check('advanced filters open', () => $('advanced-filters').hidden === false);
change(window.document.querySelector('[data-advanced="year"]'), 'classicos');
check('advanced filters apply', () => window.document.querySelectorAll('.media-card').length < 25);
click($('advanced-reset'));
check('advanced filters reset', () => window.document.querySelectorAll('.media-card').length > 5);

const firstCard = window.document.querySelector('.media-card');
click(firstCard.querySelector('.card-queue'));
check('queue receives item', () => $('queue-nav-count').hidden === false && $('queue-nav-count').textContent === '1');

click($('queue-nav'));
check('queue dialog opens', () => $('queue-dialog').open === true && $('queue-dialog-list').innerHTML.includes('queue-item'));
click($('queue-dialog-close'));

click(firstCard.querySelector('.card-play'));
check('player opens', () => $('player-dialog').open === true);
check('queue badge updated', () => $('player-queue-count').textContent !== '');

const video = $('video-player');
Object.defineProperty(video, 'duration', { value: 100, configurable: true });
video.currentTime = 10;
video.dispatchEvent(new window.Event('play'));
video.currentTime = 25;
video.dispatchEvent(new window.Event('timeupdate'));
check('play recorded in stats', () => window.localStorage.getItem('nexa-stats') !== null);

click($('player-queue'));
check('queue panel toggles', () => $('queue-panel').hidden === false);
click($('player-close'));
check('player closes', () => $('player-dialog').open === false);

click(window.document.querySelector('[data-view="estatisticas"]'));
check('stats show play count', () => $('main-content').innerHTML.includes('títulos iniciados'));
check('stats show history', () => $('main-content').innerHTML.includes('history-list'));

click(window.document.querySelector('[data-view="filmes"]'));
const cards = window.document.querySelectorAll('.media-card');
click(cards[0].querySelector('.card-play'));
check('queue built from view', () => $('player-queue-count').textContent === String(cards.length));
const nextVideo = $('video-player');
Object.defineProperty(nextVideo, 'duration', { value: 100, configurable: true });
nextVideo.currentTime = 99;
nextVideo.dispatchEvent(new window.Event('ended'));
check('autoplay advances queue', () => $('player-title').textContent === cards[1].querySelector('.poster-title').textContent);
click($('player-close'));

click(window.document.querySelector('[data-view="estatisticas"]'));
const clear = $('stats-clear');
click(clear);
check('stats clear asks confirmation', () => clear.textContent.includes('Confirmar'));
click(clear);
check('stats clear works', () => window.document.querySelectorAll('.history-list').length === 0);

// ---- Backup e restauração (ideia #2) ----
// O download em si é API de navegador (URL.createObjectURL + clique no <a download>),
// que o jsdom não tem — aqui testam-se o núcleo puro (build/parse/merge) e o apply,
// que é o que de fato grava o storage e o estado vivo.

function seedBackupFixtures() {
  window.localStorage.setItem('nexa-profiles', JSON.stringify([
    { id: 'principal', name: 'Cleber', color: '#e50914', list: ['a-cidade-do-eco', 'b'], liked: ['a-cidade-do-eco'], progress: { 'a-cidade-do-eco': { percent: 50, seconds: 100 } }, queue: [], queueIndex: -1 },
    { id: 'kids', name: 'Kids', kids: true, pin: '1234', color: '#39c07c', list: ['c'], liked: [], progress: {}, queue: [], queueIndex: -1 }
  ]));
  window.localStorage.setItem('nexa-active-profile', 'principal');
  window.localStorage.setItem('nexa-stats', JSON.stringify({
    principal: { plays: { 'a-cidade-do-eco': 2 }, seconds: { 'a-cidade-do-eco': 100 }, history: [{ id: 'a-cidade-do-eco', title: 'A', at: 1, episode: null, seconds: 10 }], titles: {} },
    kids: { plays: {}, seconds: {}, history: [], titles: {} }
  }));
  window.localStorage.setItem('nexa-search-history', JSON.stringify(['matrix']));
  window.localStorage.setItem('nexa-quality', '4K');
}

check('backup: build collects profiles, stats, search and settings', () => {
  seedBackupFixtures();
  const seedState = {
    profiles: String(window.localStorage.getItem('nexa-profiles')).slice(0, 40),
    active: window.localStorage.getItem('nexa-active-profile'),
    stats: String(window.localStorage.getItem('nexa-stats')).slice(0, 40),
    search: window.localStorage.getItem('nexa-search-history'),
    quality: window.localStorage.getItem('nexa-quality')
  };
  const backup = window.buildNexaBackup();
  const problems = [];
  if (backup.app !== 'nexa') problems.push('app=' + JSON.stringify(backup.app));
  if (backup.version !== 1) problems.push('version=' + JSON.stringify(backup.version));
  if (!backup.data) problems.push('data ausente');
  else {
    if (!Array.isArray(backup.data.profiles) || backup.data.profiles.length !== 2) problems.push('profiles=' + JSON.stringify(backup.data.profiles ? backup.data.profiles.length : null));
    if (!backup.data.stats || !backup.data.stats.principal) problems.push('stats.principal ausente');
    if (!Array.isArray(backup.data.searchHistory) || backup.data.searchHistory.indexOf('matrix') < 0) problems.push('search=' + JSON.stringify(backup.data.searchHistory));
    if (!backup.data.settings || backup.data.settings.quality !== '4K') problems.push('quality=' + JSON.stringify(backup.data.settings && backup.data.settings.quality));
  }
  console.log('DIAG build seed=' + JSON.stringify(seedState) + ' problems=' + (problems.join(' | ') || 'nenhum'));
  return problems.length === 0;
});

check('backup: parse rejects garbage, foreign files and future versions', () => {
  return window.parseNexaBackup('not json').ok === false &&
    window.parseNexaBackup('').ok === false &&
    window.parseNexaBackup(JSON.stringify({ app: 'outro', version: 1, data: { profiles: [] } })).ok === false &&
    window.parseNexaBackup(JSON.stringify({ app: 'nexa', version: 99, data: { profiles: [] } })).ok === false &&
    window.parseNexaBackup(JSON.stringify({ app: 'nexa', version: 1, data: { profiles: [] } })).ok === false;
});

check('backup: merge unions lists, keeps local queue and identity', () => {
  seedBackupFixtures();
  const backup = window.buildNexaBackup();
  // Local "empobrecido": o perfil principal perdeu a lista, a liked e o progresso,
  // mas tem uma fila que o merge NÃO pode tocar.
  window.localStorage.setItem('nexa-profiles', JSON.stringify([
    { id: 'principal', name: 'Cleber', list: ['a-cidade-do-eco'], liked: [], progress: {}, queue: [{ id: 'x', season: 0, episode: null }], queueIndex: 0 },
    { id: 'kids', name: 'Kids', list: ['c'], liked: [], progress: {}, queue: [], queueIndex: -1 }
  ]));
  window.localStorage.removeItem('nexa-stats');
  const parsed = window.parseNexaBackup(JSON.stringify(backup));
  const merged = window.mergeNexaBackup(window.collectNexaBackupData(), parsed.backup.data);
  const principal = merged.profiles.find((p) => p.id === 'principal');
  return merged.report.profilesMerged === 2 &&
    merged.report.listItemsAdded === 1 &&
    principal.list.indexOf('b') >= 0 &&
    principal.queue.length === 1 &&
    principal.queueIndex === 0 &&
    !!merged.stats.principal &&
    merged.searchHistory.indexOf('matrix') >= 0 &&
    merged.report.settingsApplied === true;
});

check('backup: apply restores a total loss (the Chromebook scenario)', () => {
  seedBackupFixtures();
  const backup = window.buildNexaBackup();
  ['nexa-profiles', 'nexa-active-profile', 'nexa-stats', 'nexa-search-history', 'nexa-quality', 'nexa-theme-mode']
    .forEach((k) => window.localStorage.removeItem(k));
  const parsed = window.parseNexaBackup(JSON.stringify(backup));
  const merged = window.mergeNexaBackup(window.collectNexaBackupData(), parsed.backup.data);
  window.applyNexaBackup(merged);
  const stored = JSON.parse(window.localStorage.getItem('nexa-profiles') || 'null');
  const storedStats = JSON.parse(window.localStorage.getItem('nexa-stats') || 'null');
  const problems = [];
  if (!stored || stored.length !== 2) problems.push('stored=' + JSON.stringify(stored ? stored.length : null));
  if (window.localStorage.getItem('nexa-quality') !== '4K') problems.push('quality=' + window.localStorage.getItem('nexa-quality'));
  if (!window.profiles || window.profiles.length !== 2) problems.push('win.profiles=' + (window.profiles ? window.profiles.length : 'ausente'));
  if (!window.state) problems.push('win.state ausente');
  else {
    const listHas = window.state.list && typeof window.state.list.has === 'function' && window.state.list.has('a-cidade-do-eco');
    if (!listHas) problems.push('state.list=' + JSON.stringify(window.state.list ? Array.from(window.state.list) : null));
    if (!window.state.stats || window.state.stats.plays['a-cidade-do-eco'] !== 2) problems.push('state.plays=' + JSON.stringify(window.state.stats ? window.state.stats.plays : null));
  }
  if (!storedStats || !storedStats.principal || storedStats.principal.plays['a-cidade-do-eco'] !== 2) {
    problems.push('storedStats.plays=' + JSON.stringify(storedStats && storedStats.principal ? storedStats.principal.plays : null));
  }
  console.log('DIAG apply activeProfileId=' + window.activeProfileId + ' problems=' + (problems.join(' | ') || 'nenhum'));
  return problems.length === 0;
});

check('backup: re-importing the same file does not double-count', () => {
  seedBackupFixtures();
  const backup = window.buildNexaBackup();
  const parsed = window.parseNexaBackup(JSON.stringify(backup));
  window.applyNexaBackup(window.mergeNexaBackup(window.collectNexaBackupData(), parsed.backup.data));
  const again = window.mergeNexaBackup(window.collectNexaBackupData(), parsed.backup.data);
  return again.report.profilesAdded === 0 &&
    again.report.profilesMerged === 2 &&
    again.report.listItemsAdded === 0 &&
    again.report.historyAdded === 0 &&
    again.stats.principal.plays['a-cidade-do-eco'] === 2;
});

check('backup: export sets a status without breaking (download is browser-only)', () => {
  seedBackupFixtures();
  const anchorClick = window.HTMLAnchorElement.prototype.click;
  const hadCreate = typeof window.URL.createObjectURL === 'function';
  const hadRevoke = typeof window.URL.revokeObjectURL === 'function';
  // jsdom não implementa createObjectURL: o stub coloca o caminho de download real
  // pra rodar (com o clique do <a> neutralizado) e o teste é determinístico nos dois
  // mundos. O download em si é API de navegador — fora do alcance do jsdom.
  if (!hadCreate) window.URL.createObjectURL = () => 'blob:stub';
  if (!hadRevoke) window.URL.revokeObjectURL = () => {};
  window.HTMLAnchorElement.prototype.click = function () {};
  let threw = null;
  try { window.exportNexaBackup(); } catch (e) { threw = e; }
  finally {
    window.HTMLAnchorElement.prototype.click = anchorClick;
    if (!hadCreate) delete window.URL.createObjectURL;
    if (!hadRevoke) delete window.URL.revokeObjectURL;
  }
  const status = window.document.getElementById('backup-status');
  return !threw && !!status && /Backup exportado/.test(status.textContent);
});

check('backup: settings dialog has the section wired', () => {
  return !!window.document.getElementById('backup-export') &&
    !!window.document.getElementById('backup-import') &&
    !!window.document.getElementById('backup-file') &&
    !!window.document.getElementById('backup-status');
});

console.log('\nErrors: ' + errors.length);
errors.forEach((e) => console.log(e));
process.exit(errors.length ? 1 : 0);
