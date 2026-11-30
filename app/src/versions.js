// "Torna a ieri": copie locali delle versioni dei file, manuali o automatiche quando il file cambia.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { app } = require('electron');

const MAX_SIZE = 300 * 1024 * 1024;
const root = () => path.join(app.getPath('userData'), 'versions');
const keyFor = (p) => crypto.createHash('sha1').update(path.resolve(p).toLowerCase()).digest('hex').slice(0, 20);
const folderFor = (p) => path.join(root(), keyFor(p));

async function hashFile(p) {
  return new Promise((res, rej) => {
    const h = crypto.createHash('sha1');
    fs.createReadStream(p).on('data', (d) => h.update(d)).on('end', () => res(h.digest('hex'))).on('error', rej);
  });
}

async function readIndex(p) {
  try { return JSON.parse(await fsp.readFile(path.join(folderFor(p), 'index.json'), 'utf8')); }
  catch { return { path: p, versions: [] }; }
}

async function writeIndex(p, idx) {
  await fsp.mkdir(folderFor(p), { recursive: true });
  await fsp.writeFile(path.join(folderFor(p), 'index.json'), JSON.stringify(idx, null, 2));
}

async function snapshot(p, reason = 'manuale', maxVersions = 30) {
  const st = await fsp.stat(p);
  if (!st.isFile() || st.size > MAX_SIZE) return null;
  const idx = await readIndex(p);
  const hash = await hashFile(p);
  if (idx.versions[0] && idx.versions[0].hash === hash) return idx.versions[0]; // nessuna modifica
  const id = Date.now().toString(36);
  const file = id + path.extname(p);
  await fsp.mkdir(folderFor(p), { recursive: true });
  await fsp.copyFile(p, path.join(folderFor(p), file));
  const v = { id, file, time: Date.now(), size: st.size, hash, reason };
  idx.path = p;
  idx.versions.unshift(v);
  for (const old of idx.versions.splice(maxVersions)) {
    await fsp.rm(path.join(folderFor(p), old.file), { force: true });
  }
  await writeIndex(p, idx);
  return v;
}

async function list(p) {
  const idx = await readIndex(p);
  return idx.versions.map((v) => ({ ...v, full: path.join(folderFor(p), v.file) }));
}

async function restore(p, id, maxVersions) {
  const idx = await readIndex(p);
  const v = idx.versions.find((x) => x.id === id);
  if (!v) throw new Error('Versione non trovata');
  if (fs.existsSync(p)) await snapshot(p, 'prima del ripristino', maxVersions);
  await fsp.copyFile(path.join(folderFor(p), v.file), p);
  return v;
}

async function allTracked() {
  try {
    const dirs = await fsp.readdir(root());
    const out = [];
    for (const d of dirs) {
      try {
        const idx = JSON.parse(await fsp.readFile(path.join(root(), d, 'index.json'), 'utf8'));
        if (idx.versions.length) out.push({ path: idx.path, count: idx.versions.length, last: idx.versions[0].time });
      } catch {}
    }
    return out.sort((a, b) => b.last - a.last);
  } catch { return []; }
}

// Sorveglianza: copia automatica ad ogni salvataggio
const watchers = new Map();
function watch(p, getMax) {
  if (watchers.has(p)) return;
  let t = null;
  const dir = path.dirname(p);
  const base = path.basename(p).toLowerCase();
  try {
    // si osserva la cartella: molti programmi (Excel, Word) salvano sostituendo il file
    const w = fs.watch(dir, (ev, name) => {
      if (!name || name.toLowerCase() !== base) return;
      clearTimeout(t);
      t = setTimeout(() => { if (fs.existsSync(p)) snapshot(p, 'automatica', getMax()).catch(() => {}); }, 2500);
    });
    watchers.set(p, w);
    snapshot(p, 'inizio sorveglianza', getMax()).catch(() => {});
  } catch {}
}
function unwatch(p) { const w = watchers.get(p); if (w) { w.close(); watchers.delete(p); } }

module.exports = { snapshot, list, restore, allTracked, watch, unwatch };
