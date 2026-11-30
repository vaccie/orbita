// Finestra invisibile che fa i lavori "grafici": immagini (canvas) e PDF (pdf.js).
const { ipcRenderer } = require('electron');
const fs = require('fs');
const { pathToFileURL } = require('url');
const pdfjsLib = require('pdfjs-dist/build/pdf.js');

pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(require.resolve('pdfjs-dist/build/pdf.worker.min.js')).href;

const MIME = { jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

async function loadBitmap(src) {
  const buf = fs.readFileSync(src);
  return createImageBitmap(new Blob([buf]), { imageOrientation: 'from-image' });
}

async function encode(canvas, format, quality) {
  const blob = await canvas.convertToBlob({ type: MIME[format] || 'image/png', quality });
  return new Uint8Array(await blob.arrayBuffer());
}

function fit(w, h, maxSide, scale) {
  let k = scale || 1;
  if (maxSide && Math.max(w, h) * k > maxSide) k = maxSide / Math.max(w, h);
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}

const jobs = {
  async imageConvert({ src, dest, format, quality = 0.85, maxSide, scale }) {
    const bmp = await loadBitmap(src);
    const [w, h] = fit(bmp.width, bmp.height, maxSide, scale);
    const c = new OffscreenCanvas(w, h);
    const ctx = c.getContext('2d');
    if (format === 'jpeg' || format === 'jpg') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bmp, 0, 0, w, h);
    fs.writeFileSync(dest, await encode(c, format, quality));
    return { dest, width: w, height: h };
  },

  async imageInfo({ src }) {
    const bmp = await loadBitmap(src);
    const s = 96;
    const c = new OffscreenCanvas(s, s);
    const ctx = c.getContext('2d');
    ctx.drawImage(bmp, 0, 0, s, s);
    const px = ctx.getImageData(0, 0, s, s).data;
    let alpha = false;
    for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { alpha = true; break; }
    return { width: bmp.width, height: bmp.height, hasAlpha: alpha };
  },

  async imagePng({ src }) {
    const bmp = await loadBitmap(src);
    const c = new OffscreenCanvas(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, 0, 0);
    return { data: await encode(c, 'png'), width: bmp.width, height: bmp.height };
  },

  async pdfText({ src, maxPages = 50 }) {
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(src)) }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let s = '';
      for (const it of tc.items) s += it.str + (it.hasEOL ? '\n' : ' ');
      pages.push(s.replace(/[ \t]+/g, ' ').trim());
    }
    const n = doc.numPages;
    await doc.destroy();
    return { pages, numPages: n };
  },

  async pdfRender({ src, scale = 2, maxPages = 500, format = 'png', quality = 0.8 }) {
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(fs.readFileSync(src)) }).promise;
    const out = [];
    for (let i = 1; i <= Math.min(doc.numPages, maxPages); i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale });
      const c = new OffscreenCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      out.push({ page: i, data: await encode(c, format, quality), width: c.width, height: c.height });
    }
    await doc.destroy();
    return out;
  },
};

ipcRenderer.on('job', async (_e, { id, type, args }) => {
  try {
    const result = await jobs[type](args);
    ipcRenderer.send('job-done', { id, ok: true, result });
  } catch (err) {
    ipcRenderer.send('job-done', { id, ok: false, error: String(err && err.message || err) });
  }
});
ipcRenderer.send('worker-ready');
