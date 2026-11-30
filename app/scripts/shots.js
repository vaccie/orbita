// Screenshot di controllo, renderizzati fuori schermo: `npx electron scripts/shots.js <cartella>`
const { app, BrowserWindow, ipcMain, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');

const out = process.argv[2] || path.join(__dirname, '..', 'shots');
fs.mkdirSync(out, { recursive: true });
const UI = (f) => path.join(__dirname, '..', 'ui', f);
const SITE = path.join(__dirname, '..', '..', 'site', 'index.html');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const fakeState = {
  settings: { ...require('../src/store').DEFAULT_SETTINGS },
  notes: { 'C:\\Lavoro\\contratto_v3.docx': { text: 'Da firmare entro venerdì', due: '2026-12-05' } },
  watched: ['C:\\Lavoro\\budget.xlsx'],
  usage: { pdf: { 'pdf-merge': { n: 12, wd: [0, 0, 0, 0, 0, 0, 0], last: 0 } } },
  catalog: [],
  tracked: [{ path: 'C:\\Lavoro\\budget.xlsx', count: 7, last: Date.now() - 3600e3 }],
  version: '1.0.0',
};
ipcMain.handle('state', () => fakeState);
ipcMain.handle('menu:preview', () => ({ all: [] }));

async function shoot(win, name) {
  const img = await win.webContents.capturePage();
  fs.writeFileSync(path.join(out, name), img.toPNG());
}

function win(w, h, opts = {}) {
  return new BrowserWindow({ width: w, height: h, show: false, ...opts, webPreferences: { offscreen: true, preload: UI('preload.js'), ...(opts.webPreferences || {}) } });
}

app.whenReady().then(async () => {
  // cerchio
  for (const theme of ['dark']) {
    const r = win(640, 640, { transparent: true, frame: false, backgroundColor: '#00000000' });
    await r.loadFile(UI('ring.html'));
    r.webContents.send('ring:open', {
      mode: 'click', center: { x: 320, y: 300 },
      items: [
        { id: 'pdf-merge', label: 'Unisci PDF', icon: 'merge' }, { id: 'smart-rename', label: 'Rinomina dal contenuto', icon: 'tag', hint: 'Legge il documento e propone un nome' },
        { id: 'pdf-compress', label: 'Comprimi', icon: 'compress' }, { id: 'pdf-text', label: 'Copia testo', icon: 'scan' },
        { id: 'pdf-split', label: 'Dividi pagine', icon: 'split' }, { id: 'pdf-images', label: 'In immagini', icon: 'image' },
        { id: 'copy-files', label: 'Copia per inviare', icon: 'send' }, { id: 'more', label: 'Altro…', icon: 'more' },
      ],
      info: { count: 1, name: 'scan_0012.pdf', cat: 'pdf', note: { text: 'Da firmare entro venerdì', due: '2026-12-05' }, watched: false },
    });
    await wait(400);
    await shoot(r, 'ring-idle.png');
    r.webContents.send('ring:pointer', { x: 440, y: 230 });
    await wait(200);
    await shoot(r, 'ring-hover.png');
  }

  // pannello chiaro e scuro
  for (const theme of ['light', 'dark']) {
    nativeTheme.themeSource = theme;
    const p = win(1080, 720, { backgroundColor: theme === 'dark' ? '#1c1c1c' : '#f3f3f3' });
    await p.loadFile(UI('panel.html'));
    for (const v of ['home', 'settings', 'notes']) {
      p.webContents.send('panel:show', { view: v });
      await wait(500);
      await shoot(p, `panel-${v}-${theme}.png`);
    }
  }
  nativeTheme.themeSource = 'system';

  // toast
  const t = win(400, 150, { transparent: true, frame: false, backgroundColor: '#00000000' });
  await t.loadFile(UI('toast.html'));
  t.webContents.send('toast', { state: 'done', title: 'Riduci per email', body: '4,8 MB → 412 KB (−91%)', reveal: 'C:\\x.jpg' });
  await wait(400);
  await shoot(t, 'toast.png');

  // sito: desktop, mobile e menu aperto nella demo
  for (const [w, name] of [[1280, 'site-desktop'], [390, 'site-mobile']]) {
    const s = new BrowserWindow({ width: w, height: 900, show: false, webPreferences: { offscreen: true } });
    await s.loadFile(SITE);
    await wait(1200);
    const height = await s.webContents.executeJavaScript('document.documentElement.scrollHeight');
    s.setContentSize(w, Math.min(height, 7000));
    await wait(600);
    await shoot(s, name + '.png');
    s.setContentSize(w, 900);
    await s.webContents.executeJavaScript(`
      document.getElementById('demo').scrollIntoView();
      const r = document.querySelector('.ex-row').getBoundingClientRect();
      openRing(r.left + Math.min(260, r.width / 2), r.top + 120);
      const b = document.getElementById('demo').getBoundingClientRect();
      pointRing(r.left + Math.min(260, r.width / 2) + 120, r.top + 120 - 60);
      true;`);
    await wait(500);
    await shoot(s, name + '-ring.png');
  }
  app.quit();
});
