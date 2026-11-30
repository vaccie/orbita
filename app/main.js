// Orbita - processo principale
const { app, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, shell, dialog, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { execFile } = require('child_process');

const store = require('./src/store');
const native = require('./src/native');
const Trigger = require('./src/trigger');
const actions = require('./src/actions');
const versions = require('./src/versions');
const rules = require('./src/rules');
const updater = require('./src/updater');

// La prova automatica gira come copia separata, con dati a parte: non tocca l'Orbita in uso
const SELFTEST = process.argv.includes('--selftest');
if (SELFTEST) app.setPath('userData', path.join(os.tmpdir(), 'orbita-selftest-data'));
if (!SELFTEST && !app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }
app.setAppUserModelId('app.orbita.desktop');

const UI = (f) => path.join(__dirname, 'ui', f);
const ASSET = (f) => path.join(__dirname, 'assets', f);
const RING_SIZE = 640;

let ringWin, workerWin, panelWin, toastWin, tray, trigger;
let ring = null;            // stato del cerchio aperto: { files, items, mode, origin }
let workerReady;
let toastTimer;

// ---------------------------------------------------------------- finestre
function createRing() {
  ringWin = new BrowserWindow({
    width: RING_SIZE, height: RING_SIZE, show: false, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, movable: false,
    backgroundColor: '#00000000',
    webPreferences: { preload: UI('preload.js'), backgroundThrottling: false },
  });
  ringWin.setAlwaysOnTop(true, 'screen-saver');
  ringWin.loadFile(UI('ring.html'));
}

function createWorker() {
  workerWin = new BrowserWindow({
    show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, backgroundThrottling: false },
  });
  workerReady = new Promise((res) => ipcMain.once('worker-ready', res));
  workerWin.loadFile(UI('worker.html'));
}

function createToast() {
  toastWin = new BrowserWindow({
    width: 400, height: 150, show: false, frame: false, transparent: true, resizable: false,
    alwaysOnTop: true, skipTaskbar: true, focusable: false, hasShadow: false, backgroundColor: '#00000000',
    webPreferences: { preload: UI('preload.js') },
  });
  toastWin.setAlwaysOnTop(true, 'screen-saver');
  toastWin.loadFile(UI('toast.html'));
}

function openPanel(view = 'home', payload = null) {
  if (!panelWin || panelWin.isDestroyed()) {
    panelWin = new BrowserWindow({
      width: 1080, height: 720, minWidth: 820, minHeight: 560, show: false,
      title: 'Orbita', icon: ASSET('icon.png'), backgroundColor: '#0b0b14',
      titleBarStyle: 'hidden', titleBarOverlay: { color: '#00000000', symbolColor: '#b9b6d3', height: 42 },
      webPreferences: { preload: UI('preload.js') },
    });
    panelWin.loadFile(UI('panel.html'));
    panelWin.webContents.once('did-finish-load', () => {
      panelWin.webContents.send('panel:show', { view, payload });
      bringToFront(panelWin);
    });
  } else {
    panelWin.webContents.send('panel:show', { view, payload });
    if (panelWin.isMinimized()) panelWin.restore();
    bringToFront(panelWin);
  }
}

// Windows impedisce alle app di rubare il focus: un attimo "sempre in primo piano" lo porta davanti
function bringToFront(win) {
  win.show();
  win.setAlwaysOnTop(true);
  win.focus();
  win.moveTop();
  setTimeout(() => { if (!win.isDestroyed()) win.setAlwaysOnTop(false); }, 400);
}

// ---------------------------------------------------------------- toast
function toast(msg) {
  if (!toastWin) return;
  const wa = screen.getPrimaryDisplay().workArea;
  toastWin.setBounds({ x: wa.x + wa.width - 416, y: wa.y + wa.height - 166, width: 400, height: 150 });
  toastWin.webContents.send('toast', msg);
  toastWin.showInactive();
  clearTimeout(toastTimer);
  if (msg.state !== 'progress' && msg.state !== 'update') toastTimer = setTimeout(() => toastWin.webContents.send('toast:hide'), msg.state === 'error' ? 9000 : 6000);
}
ipcMain.on('toast:hidden', () => toastWin && toastWin.hide());

// ---------------------------------------------------------------- worker & OCR
let jobSeq = 0;
const jobs = new Map();
ipcMain.on('job-done', (_e, m) => {
  const j = jobs.get(m.id);
  if (!j) return;
  jobs.delete(m.id);
  m.ok ? j.resolve(m.result) : j.reject(new Error(m.error));
});
async function worker(type, args) {
  await workerReady;
  const id = ++jobSeq;
  return new Promise((resolve, reject) => {
    jobs.set(id, { resolve, reject });
    workerWin.webContents.send('job', { id, type, args });
  });
}

let ocrWorker = null;
async function ocr(buffer) {
  if (!ocrWorker) {
    const { createWorker } = require('tesseract.js');
    const cachePath = path.join(app.getPath('userData'), 'tessdata');
    fs.mkdirSync(cachePath, { recursive: true });
    ocrWorker = await createWorker(store.settings.ocrLanguages.split('+'), 1, { cachePath });
  }
  const { data } = await ocrWorker.recognize(buffer);
  return data.text || '';
}

// ---------------------------------------------------------------- il cerchio impara
const todayKey = () => new Date().toISOString().slice(0, 10);

function recordUse(cat, id) {
  const u = (store.data.usage[cat] ||= {});
  const r = (u[id] ||= { n: 0, wd: [0, 0, 0, 0, 0, 0, 0], last: 0 });
  r.n++; r.wd[new Date().getDay()]++; r.last = Date.now();
  store.saveData();
}

function dailyScores(cat) {
  // Punteggi ricalcolati una volta al giorno: le posizioni restano stabili e i gesti si memorizzano
  const cached = store.data.order[cat];
  if (cached && cached.day === todayKey() && cached.scores) return cached.scores;
  const u = store.data.usage[cat] || {};
  const wd = new Date().getDay();
  const scores = {};
  for (const [id, r] of Object.entries(u)) {
    const recent = Date.now() - r.last < 3 * 864e5 ? 2 : 0;
    scores[id] = Math.log2(1 + r.n) * 3 + r.wd[wd] * 1.5 + recent;
  }
  store.data.order[cat] = { day: todayKey(), scores };
  store.saveData();
  return scores;
}

function buildMenu(files) {
  const { cat, list } = actions.available(files, store.settings);
  let sorted = list;
  if (store.settings.smartOrder) {
    const scores = dailyScores(cat);
    sorted = list.map((a, i) => ({ a, s: (scores[a.id] || 0) - i * 0.01 })).sort((x, y) => y.s - x.s).map((x) => x.a);
  }
  let items = sorted.slice(0, 8);
  if (sorted.length > 8) items = [...sorted.slice(0, 7), { id: 'more', label: 'Altro…', icon: 'more', hue: 240, hint: `${sorted.length - 7} azioni in più` }];
  return { cat, all: sorted, items: items.map(({ id, label, icon, hue, hint }) => ({ id, label, icon, hue, hint })) };
}

// ---------------------------------------------------------------- apertura cerchio
async function openRing(mode, presetFiles) {
  if (ring) return;
  let files = presetFiles;
  if (!files) {
    let sel;
    try { sel = await native.getSelection(); } catch { return; }
    files = sel.paths;
  }
  if (!files || !files.length) return;
  if (mode === 'hold' && !trigger.shiftDown) mode = 'click'; // Shift già rilasciato mentre leggevamo la selezione

  const menu = buildMenu(files);
  const cur = screen.getCursorScreenPoint();
  const disp = screen.getDisplayNearestPoint(cur).bounds;
  const x = Math.min(Math.max(cur.x - RING_SIZE / 2, disp.x), disp.x + disp.width - RING_SIZE);
  const y = Math.min(Math.max(cur.y - RING_SIZE / 2, disp.y), disp.y + disp.height - RING_SIZE);
  const note = files.length === 1 ? store.data.notes[files[0]] : null;
  const watched = files.length === 1 && store.data.watched.includes(files[0]);

  ring = { files, menu, mode, origin: { x, y } };
  trigger.ringOpen = true;
  ringWin.setBounds({ x, y, width: RING_SIZE, height: RING_SIZE });
  ringWin.webContents.send('ring:open', {
    mode,
    center: { x: cur.x - x, y: cur.y - y },
    items: menu.items,
    info: {
      count: files.length,
      name: files.length === 1 ? path.basename(files[0]) : `${files.length} elementi`,
      cat: menu.cat,
      note: note ? { text: note.text, due: note.due } : null,
      watched,
    },
  });
  ringWin.showInactive();
}

function closeRing() {
  if (!ring) return;
  ring = null;
  trigger.ringOpen = false;
  ringWin.webContents.send('ring:close');
  setTimeout(() => { if (!ring) ringWin.hide(); }, 180);
}

ipcMain.on('ring:choose', (_e, id) => {
  const r = ring;
  closeRing();
  if (!r || !id) return;
  if (id === 'more') { openPanel('actions', { files: r.files, items: r.menu.all.map(({ id, label, icon, hue, hint }) => ({ id, label, icon, hue, hint })) }); return; }
  recordUse(r.menu.cat, id);
  runAction(id, r.files, r.menu.cat);
});
ipcMain.on('ring:cancel', closeRing);

// ---------------------------------------------------------------- esecuzione azioni
function findAction(id) { return actions.all(store.settings).find((a) => a.id === id); }

function makeCtx(files) {
  return {
    files,
    settings: store.settings,
    data: store.data,
    setSettings: (p) => store.setSettings(p),
    saveData: () => store.saveData(),
    native, versions, worker, ocr,
    panel: openPanel,
    progress: (body) => toast({ state: 'progress', title: 'Orbita sta lavorando', body }),
    runAction: (id, f) => findAction(id).run(makeCtx(f)),
  };
}

async function runRecipe(recipe, files) {
  let cur = files;
  let last = {};
  for (const step of recipe.steps) {
    const a = findAction(step.action);
    if (!a) throw new Error('Passo sconosciuto: ' + step.action);
    toast({ state: 'progress', title: recipe.name, body: a.label + '…' });
    last = await a.run({ ...makeCtx(cur), inRecipe: true }, step.params || {});
    if (last.outputs && last.outputs.length) cur = last.outputs;
  }
  return { outputs: cur, message: `Ricetta completata · ${recipe.steps.length} passi`, noReveal: last.noReveal };
}

async function runAction(id, files, cat) {
  const a = findAction(id);
  if (!a) return;
  const slow = setTimeout(() => toast({ state: 'progress', title: a.label, body: 'Un momento…' }), 350);
  try {
    const res = a.recipe ? await runRecipe(a.recipe, files) : await a.run(makeCtx(files));
    clearTimeout(slow);
    if (res && res.silent) { toastWin.webContents.send('toast:hide'); return res; }
    toast({ state: 'done', title: a.label, body: res.message || 'Fatto', reveal: res.noReveal ? null : res.reveal || (res.outputs && res.outputs[0]) || null });
    return res;
  } catch (err) {
    clearTimeout(slow);
    toast({ state: 'error', title: a.label + ' non riuscito', body: String(err.message || err) });
    return { error: String(err.message || err) };
  }
}

// ---------------------------------------------------------------- IPC pannello
const catalog = () => actions.all(store.settings).map(({ id, label, icon, hue, pipe, types, count, hint, hidden, recipe }) =>
  ({ id, label, icon, hue, pipe: !!pipe, types, count, hint, hidden: !!hidden, recipe: !!recipe }));

ipcMain.handle('state', async () => ({
  settings: store.settings,
  notes: store.data.notes,
  watched: store.data.watched,
  usage: store.data.usage,
  catalog: catalog(),
  tracked: await versions.allTracked(),
  version: app.getVersion(),
}));

ipcMain.handle('settings:set', (_e, patch) => {
  const s = store.setSettings(patch);
  if ('openAtLogin' in patch) applyLogin();
  if ('contextMenu' in patch) applyContextMenu();
  if ('smartOrder' in patch || 'recipes' in patch) { store.data.order = {}; store.saveData(); }
  refreshTray();
  return s;
});
ipcMain.handle('settings:reset-learning', () => { store.data.usage = {}; store.data.order = {}; store.saveData(); return true; });

ipcMain.handle('rename:build', (_e, { proposals, template }) => proposals.map((p) => ({
  ...p,
  newName: rules.buildName({ ...p.info, date: p.info.date ? new Date(p.info.date) : null }, template, { dateFormat: store.settings.dateFormat, originalBase: p.oldName }),
})));
ipcMain.handle('rename:apply', async (_e, list) => {
  const out = [];
  for (const it of list) {
    try { out.push({ path: it.path, dest: await actions.renameTo(it.path, it.newName.trim()) }); }
    catch (e) { out.push({ path: it.path, error: e.message }); }
  }
  const ok = out.filter((x) => x.dest).length;
  toast({ state: 'done', title: 'Rinomina smart', body: `${ok} ${ok === 1 ? 'file rinominato' : 'file rinominati'}`, reveal: out[0] && out[0].dest });
  return out;
});

ipcMain.handle('merge:thumb', async (_e, p) => {
  try {
    const [pg] = await worker('pdfRender', { src: p, scale: 0.35, maxPages: 1, format: 'jpeg', quality: 0.7 });
    return 'data:image/jpeg;base64,' + Buffer.from(pg.data).toString('base64');
  } catch { return null; }
});
ipcMain.handle('merge:apply', async (_e, { files, name }) => {
  toast({ state: 'progress', title: 'Unisci PDF', body: `Unisco ${files.length} file…` });
  try {
    const res = await actions.mergeFiles(files, makeCtx(files), name);
    toast({ state: 'done', title: 'Unisci PDF', body: res.message, reveal: res.outputs[0] });
    return res;
  } catch (err) {
    toast({ state: 'error', title: 'Unisci PDF non riuscito', body: String(err.message || err) });
    return { error: String(err.message || err) };
  }
});

ipcMain.handle('note:save', (_e, { path: p, text, due }) => {
  if (!text && !due) delete store.data.notes[p];
  else store.data.notes[p] = { text, due: due || null, created: store.data.notes[p]?.created || Date.now(), notified: null };
  store.saveData();
  checkReminders();
  return store.data.notes;
});

ipcMain.handle('versions:list', (_e, p) => versions.list(p));
ipcMain.handle('versions:snapshot', (_e, p) => versions.snapshot(p, 'manuale', store.settings.maxVersions));
ipcMain.handle('versions:restore', async (_e, { path: p, id }) => {
  await versions.restore(p, id, store.settings.maxVersions);
  toast({ state: 'done', title: 'Versione ripristinata', body: path.basename(p), reveal: p });
  return versions.list(p);
});
ipcMain.handle('versions:open', async (_e, { full, name }) => {
  const tmp = path.join(os.tmpdir(), 'orbita-' + Date.now() + '-' + name);
  fs.copyFileSync(full, tmp);
  return shell.openPath(tmp);
});
ipcMain.handle('watch:remove', (_e, p) => {
  versions.unwatch(p);
  store.data.watched = store.data.watched.filter((x) => x !== p);
  store.saveData();
  return store.data.watched;
});

ipcMain.handle('action:run', (_e, { id, files }) => {
  const a = findAction(id);
  if (a) recordUse(actions.categoryOfAll(files), id);
  return runAction(id, files);
});
ipcMain.handle('pick:folder', async () => {
  const r = await dialog.showOpenDialog(panelWin, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick:files', async () => {
  const r = await dialog.showOpenDialog(panelWin, { properties: ['openFile', 'multiSelections'] });
  return r.canceled ? [] : r.filePaths;
});
ipcMain.handle('menu:preview', (_e, files) => buildMenu(files));
ipcMain.handle('reveal', (_e, p) => shell.showItemInFolder(p));
ipcMain.handle('open', (_e, p) => shell.openPath(p));
ipcMain.handle('exists', (_e, p) => fs.existsSync(p));

// ---------------------------------------------------------------- aggiornamenti
let pendingUpdate = null;
let updating = false;

async function checkUpdates(manual = false) {
  if (!manual && !store.settings.autoUpdate) return null;
  let info;
  try { info = await updater.check(); }
  catch (e) {
    if (manual) toast({ state: 'error', title: 'Controllo aggiornamenti non riuscito', body: String(e.message || e) });
    return { error: String(e.message || e) };
  }
  if (!info.available) {
    if (manual) toast({ state: 'done', title: 'Nessun aggiornamento', body: `Hai già l'ultima versione (${info.current}).` });
    return info;
  }
  if (!manual && store.data.skippedVersion === info.version) return info;
  pendingUpdate = info;
  const portable = updater.isPortable() || !info.setupUrl;
  toast({
    state: 'update',
    title: `Orbita ${info.version} disponibile`,
    body: `Hai la versione ${info.current}.${info.notes ? ' ' + info.notes : ''}`,
    buttons: [
      { id: 'upd-now', label: portable ? 'Scarica' : 'Aggiorna ora', primary: true, close: false },
      { id: 'upd-later', label: 'Più tardi' },
      { id: 'upd-skip', label: 'Salta questa versione' },
    ],
  });
  return info;
}

async function installUpdate() {
  const info = pendingUpdate;
  if (!info || updating) return;
  if (updater.isPortable() || !info.setupUrl) {
    shell.openExternal(info.page);
    toastWin.webContents.send('toast:hide');
    return;
  }
  updating = true;
  try {
    const file = await updater.download(info.setupUrl, info.setupSize, (pct) =>
      toast({ state: 'progress', title: `Scarico Orbita ${info.version}`, body: `${pct}%` }));
    toast({ state: 'progress', title: 'Installo l\'aggiornamento', body: "Orbita si chiude: segui l'installazione, alla fine riparte." });
    setTimeout(() => updater.install(file), 1200);
  } catch (e) {
    updating = false;
    toast({ state: 'error', title: 'Aggiornamento non riuscito', body: String(e.message || e), buttons: [{ id: 'upd-page', label: 'Scarica dal sito' }] });
  }
}

ipcMain.on('toast:button', (_e, id) => {
  if (id === 'upd-now') installUpdate();
  if (id === 'upd-skip' && pendingUpdate) { store.data.skippedVersion = pendingUpdate.version; store.saveData(); }
  if (id === 'upd-page') shell.openExternal(updater.PAGE);
});
ipcMain.handle('update:check', () => checkUpdates(true));

// ---------------------------------------------------------------- promemoria
function checkReminders() {
  const end = new Date(); end.setHours(23, 59, 59, 999);
  let changed = false;
  for (const [p, n] of Object.entries(store.data.notes)) {
    if (!n.due || n.notified === todayKey()) continue;
    if (new Date(n.due) <= end) {
      const late = new Date(n.due) < new Date(todayKey());
      const notif = new Notification({
        title: (late ? 'Scaduto: ' : 'Scade oggi: ') + path.basename(p),
        body: n.text || 'Hai una scadenza su questo file',
        icon: ASSET('icon.png'),
      });
      notif.on('click', () => shell.showItemInFolder(p));
      notif.show();
      n.notified = todayKey();
      changed = true;
    }
  }
  if (changed) store.saveData();
}

// ---------------------------------------------------------------- integrazione Windows
function applyLogin() {
  if (!app.isPackaged) return; // in sviluppo non tocchiamo l'avvio automatico di Windows
  app.setLoginItemSettings({ openAtLogin: !!store.settings.openAtLogin });
}

function reg(args) {
  return new Promise((res) => execFile('reg', args, { windowsHide: true }, (e) => res(!e)));
}
async function applyContextMenu() {
  const keys = ['HKCU\\Software\\Classes\\*\\shell\\Orbita', 'HKCU\\Software\\Classes\\Directory\\shell\\Orbita'];
  for (const k of keys) {
    if (store.settings.contextMenu) {
      const exe = process.execPath;
      const cmd = app.isPackaged ? `"${exe}" --files "%1"` : `"${exe}" "${app.getAppPath()}" --files "%1"`;
      await reg(['add', k, '/v', 'MUIVerb', '/d', 'Apri con Orbita', '/f']);
      await reg(['add', k, '/v', 'Icon', '/d', exe, '/f']);
      await reg(['add', k + '\\command', '/ve', '/d', cmd, '/f']);
    } else {
      await reg(['delete', k, '/f']);
    }
  }
}

// File arrivati dal menu del tasto destro: Explorer apre un processo per file, li raccolgo per 350 ms
let argBuffer = [], argTimer = null;
function filesFromArgv(argv) {
  const i = argv.indexOf('--files');
  return i === -1 ? [] : argv.slice(i + 1).filter((a) => a && !a.startsWith('--'));
}
function queueFiles(list) {
  if (!list.length) return false;
  argBuffer.push(...list);
  clearTimeout(argTimer);
  argTimer = setTimeout(() => {
    const files = [...new Set(argBuffer)];
    argBuffer = [];
    openRing('click', files);
  }, 350);
  return true;
}
app.on('second-instance', (_e, argv) => { if (!queueFiles(filesFromArgv(argv))) openPanel('home'); });

// ---------------------------------------------------------------- tray
function refreshTray() {
  if (!tray) return;
  const s = store.settings;
  tray.setToolTip(trigger.paused ? 'Orbita (in pausa)' : `Orbita · ${s.triggerMode === 'hold' ? 'tieni premuto Shift' : 'premi Shift due volte'}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Apri Orbita', click: () => openPanel('home') },
    { type: 'separator' },
    { label: 'Tieni premuto Shift', type: 'radio', checked: s.triggerMode === 'hold', click: () => { store.setSettings({ triggerMode: 'hold' }); refreshTray(); } },
    { label: 'Doppio Shift', type: 'radio', checked: s.triggerMode === 'double', click: () => { store.setSettings({ triggerMode: 'double' }); refreshTray(); } },
    { type: 'separator' },
    { label: 'Ricette', click: () => openPanel('recipes') },
    { label: 'Note e scadenze', click: () => openPanel('notes') },
    { label: 'Versioni dei file', click: () => openPanel('history') },
    { label: 'Impostazioni', click: () => openPanel('settings') },
    { label: 'Controlla aggiornamenti', click: () => checkUpdates(true) },
    { type: 'separator' },
    { label: 'Metti in pausa', type: 'checkbox', checked: trigger.paused, click: (m) => { trigger.paused = m.checked; refreshTray(); } },
    { label: 'Esci', click: () => app.quit() },
  ]));
}

// ---------------------------------------------------------------- avvio
app.whenReady().then(async () => {
  store.init();
  native.start();
  createRing();
  createWorker();
  createToast();

  if (process.argv.includes('--selftest')) {
    require('./scripts/selftest')({ makeCtx, findAction, versions, store });
    return;
  }

  trigger = new Trigger(() => store.settings);
  trigger.on('open', ({ mode }) => openRing(mode));
  trigger.on('release', () => ring && ringWin.webContents.send('ring:release'));
  trigger.on('cancel', closeRing);
  trigger.on('move', () => {
    if (!ring) return;
    const c = screen.getCursorScreenPoint();
    ringWin.webContents.send('ring:pointer', { x: c.x - ring.origin.x, y: c.y - ring.origin.y });
  });
  trigger.on('mousedown', () => {
    if (!ring) return;
    const c = screen.getCursorScreenPoint();
    const b = ringWin.getBounds();
    const inside = c.x >= b.x && c.x <= b.x + b.width && c.y >= b.y && c.y <= b.y + b.height;
    if (!inside) closeRing();
  });
  trigger.start();

  tray = new Tray(nativeImage.createFromPath(ASSET('tray.png')));
  tray.on('click', () => openPanel('home'));
  refreshTray();

  applyLogin();
  if (store.settings.contextMenu) applyContextMenu();
  for (const p of store.data.watched) if (fs.existsSync(p)) versions.watch(p, () => store.settings.maxVersions);
  checkReminders();
  setInterval(checkReminders, 10 * 60 * 1000);
  setTimeout(() => checkUpdates(false), 15 * 1000);
  setInterval(() => checkUpdates(false), 6 * 60 * 60 * 1000);

  if (!queueFiles(filesFromArgv(process.argv)) && !store.data.welcomed) {
    store.data.welcomed = true;
    store.saveData();
    openPanel('home');
  }
});

app.on('window-all-closed', (e) => e.preventDefault());
app.on('before-quit', () => { trigger && trigger.stop(); native.stop(); if (ocrWorker) ocrWorker.terminate(); });
