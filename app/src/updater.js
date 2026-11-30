// Controllo aggiornamenti: confronta la versione installata con l'ultima Release su GitHub.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const REPO = 'vaccie/orbita';
const PAGE = `https://github.com/${REPO}/releases/latest`;

// "1.2.10" > "1.2.9"; ignora la "v" iniziale
function newer(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_FILE;
const current = () => process.env.ORBITA_FAKE_VERSION || app.getVersion();

async function check() {
  const res = await net.fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'Orbita-updater' },
  });
  if (!res.ok) throw new Error(`GitHub ha risposto ${res.status}`);
  const rel = await res.json();
  const version = String(rel.tag_name || '').replace(/^v/, '');
  const setup = (rel.assets || []).find((a) => /setup.*\.exe$/i.test(a.name));
  const notes = String(rel.body || '').split('\n').map((l) => l.replace(/^[-*#\s]+/, '').trim()).filter(Boolean)[0] || '';
  return {
    current: current(),
    version,
    available: !!version && newer(version, current()),
    notes,
    setupUrl: setup ? setup.browser_download_url : null,
    setupSize: setup ? setup.size : 0,
    page: rel.html_url || PAGE,
  };
}

// Scarica l'installer nella cartella temporanea, con avanzamento
async function download(url, size, onProgress) {
  const res = await net.fetch(url, { headers: { 'User-Agent': 'Orbita-updater' } });
  if (!res.ok || !res.body) throw new Error(`Download non riuscito (${res.status})`);
  const total = Number(res.headers.get('content-length')) || size || 0;
  const dest = path.join(os.tmpdir(), `Orbita-Setup-${Date.now()}.exe`);
  const out = fs.createWriteStream(dest);
  const reader = res.body.getReader();
  let got = 0, lastPct = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== lastPct) { lastPct = pct; onProgress(pct, got, total); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (total && got < total) throw new Error('Download incompleto');
  return dest;
}

// Avvia l'installer e chiude Orbita, così i file possono essere sostituiti
function install(file) {
  spawn(file, [], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
}

module.exports = { check, download, install, newer, isPortable, PAGE };
