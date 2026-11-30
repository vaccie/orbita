// Rimozione sfondo in locale con il modello ISNet (Apache 2.0) e ONNX Runtime.
// Il modello si scarica una volta sola (178 MB) e poi funziona offline.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');

const MODEL = {
  name: 'isnet-general-use.onnx',
  url: 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx',
  size: 178648008,
};
const SIDE = 1024; // il modello lavora su immagini 1024x1024

const modelPath = () => path.join(app.getPath('userData'), 'models', MODEL.name);
const hasModel = () => { try { return fs.statSync(modelPath()).size === MODEL.size; } catch { return false; } };

let downloading = null;
async function ensureModel(onProgress) {
  if (hasModel()) return modelPath();
  if (downloading) return downloading;
  downloading = (async () => {
    fs.mkdirSync(path.dirname(modelPath()), { recursive: true });
    const part = modelPath() + '.part';
    const res = await net.fetch(MODEL.url, { headers: { 'User-Agent': 'Orbita' } });
    if (!res.ok || !res.body) throw new Error(`Download del modello non riuscito (${res.status})`);
    const out = fs.createWriteStream(part);
    const reader = res.body.getReader();
    let got = 0, last = -1;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      got += value.length;
      if (!out.write(Buffer.from(value))) await new Promise((r) => out.once('drain', r));
      const pct = Math.floor((got / MODEL.size) * 100);
      if (pct !== last) { last = pct; onProgress && onProgress(pct); }
    }
    await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
    if (got !== MODEL.size) { fs.rmSync(part, { force: true }); throw new Error('Download del modello incompleto, riprova'); }
    fs.renameSync(part, modelPath());
    return modelPath();
  })();
  try { return await downloading; } finally { downloading = null; }
}

let session = null;
async function getSession() {
  if (!session) {
    const ort = require('onnxruntime-node');
    session = await ort.InferenceSession.create(modelPath(), { executionProviders: ['cpu'], graphOptimizationLevel: 'all' });
  }
  return session;
}

// input: Float32Array 3x1024x1024 già normalizzato -> maschera Uint8Array 1024x1024 (0 = sfondo, 255 = soggetto)
async function predict(input) {
  const ort = require('onnxruntime-node');
  const s = await getSession();
  const tensor = new ort.Tensor('float32', input, [1, 3, SIDE, SIDE]);
  const out = await s.run({ [s.inputNames[0]]: tensor });
  const pred = out[s.outputNames[0]].data;
  let mi = Infinity, ma = -Infinity;
  for (let i = 0; i < SIDE * SIDE; i++) { const v = pred[i]; if (v < mi) mi = v; if (v > ma) ma = v; }
  const k = ma - mi > 1e-6 ? 255 / (ma - mi) : 0;
  const mask = new Uint8Array(SIDE * SIDE);
  for (let i = 0; i < mask.length; i++) mask[i] = Math.round((pred[i] - mi) * k);
  return mask;
}

module.exports = { ensureModel, hasModel, predict, SIDE, MODEL };
