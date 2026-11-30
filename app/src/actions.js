// Tutte le azioni del cerchio. Ogni azione lavora in locale con librerie gratuite.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { execFile, spawn } = require('child_process');
const { clipboard, shell, dialog } = require('electron');
const { PDFDocument, degrees, PageSizes } = require('pdf-lib');
const JSZip = require('jszip');
const XLSX = require('xlsx');
const rules = require('./rules');

// ---------- tipi di file ----------
const EXT = {
  image: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'ico', 'jfif'],
  pdf: ['pdf'],
  sheet: ['xlsx', 'xls', 'xlsm', 'csv', 'ods', 'tsv'],
  doc: ['docx', 'doc', 'odt', 'rtf', 'pptx', 'ppt'],
  text: ['txt', 'md', 'json', 'log', 'xml', 'html', 'htm', 'css', 'js', 'ts', 'py', 'ini', 'yml', 'yaml', 'sql', 'bat', 'ps1'],
};
const extOf = (p) => path.extname(p).slice(1).toLowerCase();

function categoryOf(p) {
  try { if (fs.statSync(p).isDirectory()) return 'folder'; } catch {}
  const e = extOf(p);
  for (const [k, list] of Object.entries(EXT)) if (list.includes(e)) return k;
  return 'other';
}

function categoryOfAll(files) {
  const cats = [...new Set(files.map(categoryOf))];
  return cats.length === 1 ? cats[0] : 'mixed';
}

// ---------- utilità ----------
function uniquePath(p) {
  if (!fs.existsSync(p)) return p;
  const dir = path.dirname(p), ext = path.extname(p), base = path.basename(p, ext);
  for (let i = 2; ; i++) {
    const c = path.join(dir, `${base} (${i})${ext}`);
    if (!fs.existsSync(c)) return c;
  }
}
const sibling = (p, suffix, ext) =>
  uniquePath(path.join(path.dirname(p), path.basename(p, path.extname(p)) + suffix + '.' + ext));
const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const today = () => rules.fmtDate(new Date(), 'YYYY-MM-DD');

async function walk(p, base = path.dirname(p), out = []) {
  const st = await fsp.stat(p);
  if (st.isDirectory()) {
    for (const n of await fsp.readdir(p)) await walk(path.join(p, n), base, out);
  } else out.push({ full: p, rel: path.relative(base, p) });
  return out;
}

// Estrae il testo da qualsiasi file supportato (serve per rinomina intelligente, confronto, copia testo)
async function getText(file, ctx, { maxPages = 3, ocr = true } = {}) {
  const cat = categoryOf(file);
  if (cat === 'pdf') {
    const r = await ctx.worker('pdfText', { src: file, maxPages });
    let text = r.pages.join('\n\n');
    if (text.replace(/\s/g, '').length < 30 && ocr) {
      const imgs = await ctx.worker('pdfRender', { src: file, scale: 2, maxPages: Math.min(maxPages, 2) });
      const parts = [];
      for (const im of imgs) parts.push(await ctx.ocr(Buffer.from(im.data)));
      text = parts.join('\n\n');
    }
    return text;
  }
  if (cat === 'image') {
    if (!ocr) return '';
    const png = await ctx.worker('imagePng', { src: file });
    return ctx.ocr(Buffer.from(png.data));
  }
  if (cat === 'sheet') {
    const wb = XLSX.readFile(file);
    return wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n');
  }
  if (extOf(file) === 'docx' || extOf(file) === 'pptx' || extOf(file) === 'odt') {
    const zip = await JSZip.loadAsync(await fsp.readFile(file));
    const names = Object.keys(zip.files).filter((n) => /^(word\/document|ppt\/slides\/slide\d+|content)\.xml$/.test(n));
    let s = '';
    for (const n of names) {
      const xml = await zip.file(n).async('string');
      s += xml.replace(/<\/(w:p|a:p|text:p)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>') + '\n';
    }
    return s;
  }
  const fd = await fsp.open(file, 'r');
  const buf = Buffer.alloc(400 * 1024);
  const { bytesRead } = await fd.read(buf, 0, buf.length, 0);
  await fd.close();
  return buf.slice(0, bytesRead).toString('utf8');
}

async function proposeName(file, ctx) {
  const st = await fsp.stat(file);
  const text = await getText(file, ctx).catch(() => '');
  const info = rules.analyze(text, { fallbackDate: st.mtime, known: ctx.settings.knownSenders });
  const ext = path.extname(file);
  const base = path.basename(file, ext);
  const name = rules.buildName(info, ctx.settings.renameTemplate, { dateFormat: ctx.settings.dateFormat, originalBase: base });
  return { path: file, ext, oldName: base, newName: name, info: { ...info, date: info.date && info.date.toISOString() }, found: !!(info.tipo || info.mittente) };
}

async function renameTo(file, newBase) {
  const ext = path.extname(file);
  const target = path.join(path.dirname(file), newBase + ext);
  if (path.resolve(target).toLowerCase() === path.resolve(file).toLowerCase()) {
    await fsp.rename(file, target); // cambia solo maiuscole/minuscole
    return target;
  }
  const dest = uniquePath(target);
  await fsp.rename(file, dest);
  return dest;
}

async function imagesToPdf(files, ctx) {
  const pdf = await PDFDocument.create();
  for (const f of files) {
    const e = extOf(f);
    let img;
    if (e === 'jpg' || e === 'jpeg' || e === 'jfif') img = await pdf.embedJpg(await fsp.readFile(f));
    else if (e === 'png') img = await pdf.embedPng(await fsp.readFile(f));
    else { const r = await ctx.worker('imagePng', { src: f }); img = await pdf.embedPng(Buffer.from(r.data)); }
    const landscape = img.width > img.height;
    const [W, H] = landscape ? [PageSizes.A4[1], PageSizes.A4[0]] : PageSizes.A4;
    const k = Math.min(W / img.width, H / img.height);
    const page = pdf.addPage([W, H]);
    page.drawImage(img, { x: (W - img.width * k) / 2, y: (H - img.height * k) / 2, width: img.width * k, height: img.height * k });
  }
  return pdf.save();
}

function findOutlook() {
  return new Promise((res) => {
    execFile('reg', ['query', 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\OUTLOOK.EXE', '/ve'], { windowsHide: true }, (err, out) => {
      if (err) return res(null);
      const m = out.match(/REG_SZ\s+(.+\.exe)/i);
      res(m ? m[1].trim().replace(/^"|"$/g, '') : null);
    });
  });
}

async function convertImages(files, ctx, { format, suffix = '', quality, maxSide, scale }) {
  const outputs = [];
  let before = 0, after = 0;
  for (const f of files) {
    const ext = format === 'jpeg' ? 'jpg' : format;
    const same = extOf(f) === ext || (ext === 'jpg' && extOf(f) === 'jpeg');
    const dest = sibling(f, same && !suffix ? '-copia' : suffix, ext);
    await ctx.worker('imageConvert', { src: f, dest, format, quality: quality ?? ctx.settings.imageQuality, maxSide, scale });
    before += (await fsp.stat(f)).size;
    after += (await fsp.stat(dest)).size;
    outputs.push(dest);
  }
  return { outputs, before, after };
}

// ---------- definizione azioni ----------
// count: 'any' (1+), 'one', 'many' (2+), 'two'
const A = [];
const def = (a) => A.push({ count: 'any', types: ['*'], pipe: false, ...a });

/* ---------------- universali ---------------- */
def({
  id: 'smart-rename', label: 'Rinomina smart', icon: 'tag', hue: 275,
  types: ['pdf', 'image', 'doc', 'text', 'sheet'],
  hint: 'Legge il documento e propone un nome',
  async run(ctx) {
    ctx.progress(`Leggo ${plural(ctx.files.length, 'documento', 'documenti')}…`);
    const proposals = [];
    for (const f of ctx.files) proposals.push(await proposeName(f, ctx));
    ctx.panel('rename', { proposals, template: ctx.settings.renameTemplate });
    return { silent: true };
  },
});

def({
  id: 'auto-rename', label: 'Rinomina smart (automatica)', icon: 'tag', hue: 285, pipe: true, hidden: true,
  types: ['pdf', 'image', 'doc', 'text', 'sheet'],
  async run(ctx) {
    const outputs = [];
    for (const f of ctx.files) {
      const p = await proposeName(f, ctx);
      outputs.push(p.found ? await renameTo(f, p.newName) : f);
    }
    return { outputs, message: `${plural(outputs.length, 'file rinominato', 'file rinominati')}` };
  },
});

def({
  id: 'rename-date', label: 'Data davanti', icon: 'calendar', hue: 200, pipe: true,
  hint: 'Aggiunge la data al nome (2026-11-30_nome)',
  async run(ctx) {
    const outputs = [];
    for (const f of ctx.files) {
      const st = await fsp.stat(f);
      const d = rules.fmtDate(st.mtime, 'YYYY-MM-DD');
      const base = path.basename(f, path.extname(f));
      outputs.push(base.startsWith(d) ? f : await renameTo(f, `${d}_${base}`));
    }
    return { outputs, message: `Data aggiunta a ${plural(outputs.length, 'file', 'file')}` };
  },
});

def({
  id: 'zip', label: 'Crea ZIP', icon: 'archive', hue: 35, pipe: true,
  async run(ctx) {
    const zip = new JSZip();
    let total = 0;
    for (const f of ctx.files) for (const e of await walk(f)) {
      zip.file(e.rel.split(path.sep).join('/'), await fsp.readFile(e.full));
      total++;
    }
    const first = ctx.files[0];
    const name = ctx.files.length === 1 ? path.basename(first, path.extname(first)) : `Archivio_${today()}`;
    const dest = uniquePath(path.join(path.dirname(first), name + '.zip'));
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    await fsp.writeFile(dest, buf);
    return { outputs: [dest], message: `${path.basename(dest)} · ${plural(total, 'file', 'file')} · ${kb(buf.length)}` };
  },
});

def({
  id: 'copy-files', label: 'Copia per inviare', icon: 'send', hue: 160, pipe: true,
  hint: 'Copia i file: incollali in Teams, WhatsApp o email con Ctrl+V',
  async run(ctx) {
    await ctx.native.copyFilesToClipboard(ctx.files);
    return { outputs: ctx.files, message: 'Copiati! Incollali in Teams, WhatsApp o in una mail con Ctrl+V', noReveal: true };
  },
});

def({
  id: 'email', label: 'Nuova email', icon: 'mail', hue: 210,
  async run(ctx) {
    let files = ctx.files;
    const outlook = await findOutlook();
    if (outlook) {
      if (files.length > 1 || categoryOf(files[0]) === 'folder') {
        const z = await ctx.runAction('zip', files);
        files = z.outputs;
      }
      spawn(outlook, ['/a', files[0]], { detached: true, stdio: 'ignore' }).unref();
      return { message: 'Email aperta in Outlook con l\'allegato', noReveal: true };
    }
    await ctx.native.copyFilesToClipboard(files);
    shell.openExternal('mailto:?subject=' + encodeURIComponent(path.basename(files[0])));
    return { message: 'Email aperta. I file sono negli appunti: incollali con Ctrl+V', noReveal: true };
  },
});

def({
  id: 'copy-path', label: 'Copia percorso', icon: 'link', hue: 230,
  async run(ctx) {
    clipboard.writeText(ctx.files.join('\r\n'));
    return { message: plural(ctx.files.length, 'percorso copiato', 'percorsi copiati'), noReveal: true };
  },
});

def({
  id: 'move', label: 'Sposta in…', icon: 'folder', hue: 45, pipe: true,
  async run(ctx, params = {}) {
    let folder = params.folder;
    if (!folder) {
      const r = await dialog.showOpenDialog({ title: 'Sposta in…', properties: ['openDirectory', 'createDirectory'], defaultPath: ctx.settings.favoriteFolders[0] });
      if (r.canceled || !r.filePaths[0]) return { silent: true, outputs: ctx.files };
      folder = r.filePaths[0];
      const favs = [folder, ...ctx.settings.favoriteFolders.filter((x) => x !== folder)].slice(0, 6);
      ctx.setSettings({ favoriteFolders: favs });
    }
    await fsp.mkdir(folder, { recursive: true });
    const outputs = [];
    for (const f of ctx.files) {
      const dest = uniquePath(path.join(folder, path.basename(f)));
      try { await fsp.rename(f, dest); }
      catch { await fsp.cp(f, dest, { recursive: true }); await fsp.rm(f, { recursive: true, force: true }); }
      outputs.push(dest);
    }
    return { outputs, message: `${plural(outputs.length, 'file spostato', 'file spostati')} in ${path.basename(folder)}` };
  },
});

def({
  id: 'note', label: 'Nota / scadenza', icon: 'note', hue: 50, count: 'one',
  async run(ctx) { ctx.panel('note', { path: ctx.files[0], note: ctx.data.notes[ctx.files[0]] || null }); return { silent: true }; },
});

def({
  id: 'versions', label: 'Versioni', icon: 'history', hue: 190, count: 'one',
  types: ['image', 'pdf', 'sheet', 'doc', 'text', 'other'],
  async run(ctx) { ctx.panel('versions', { path: ctx.files[0] }); return { silent: true }; },
});

def({
  id: 'watch', label: 'Tieni d\'occhio', icon: 'eye', hue: 140,
  types: ['image', 'pdf', 'sheet', 'doc', 'text', 'other'],
  hint: 'Salva una versione ogni volta che il file cambia',
  async run(ctx) {
    const w = ctx.data.watched;
    const allOn = ctx.files.every((f) => w.includes(f));
    for (const f of ctx.files) {
      if (allOn) { ctx.versions.unwatch(f); w.splice(w.indexOf(f), 1); }
      else if (!w.includes(f)) { w.push(f); ctx.versions.watch(f, () => ctx.settings.maxVersions); }
    }
    ctx.saveData();
    return { noReveal: true, message: allOn ? 'Sorveglianza disattivata' : 'Da ora salvo una versione a ogni modifica. Per tornare indietro: cerchio → Versioni' };
  },
});

def({
  id: 'compare', label: 'Confronta', icon: 'compare', hue: 320, count: 'two',
  types: ['image', 'pdf', 'sheet', 'doc', 'text', 'other', 'mixed'],
  async run(ctx) {
    const [a, b] = ctx.files;
    if (categoryOf(a) === 'image' && categoryOf(b) === 'image') {
      ctx.panel('compare', { kind: 'image', a, b });
      return { silent: true };
    }
    ctx.progress('Confronto i file…');
    const [ta, tb] = await Promise.all([getText(a, ctx, { maxPages: 200, ocr: false }), getText(b, ctx, { maxPages: 200, ocr: false })]);
    const { diffLines } = require('diff');
    const parts = diffLines(ta, tb).map((p) => ({ v: p.value, add: !!p.added, del: !!p.removed }));
    ctx.panel('compare', { kind: 'text', a, b, parts });
    return { silent: true };
  },
});

/* ---------------- immagini ---------------- */
def({ id: 'img-jpg', label: 'In JPG', icon: 'convert', hue: 20, types: ['image'], pipe: true,
  async run(ctx) { const r = await convertImages(ctx.files, ctx, { format: 'jpeg', quality: 0.9 }); return { outputs: r.outputs, message: `${plural(r.outputs.length, 'immagine convertita', 'immagini convertite')} in JPG` }; } });
def({ id: 'img-png', label: 'In PNG', icon: 'convert', hue: 260, types: ['image'], pipe: true,
  async run(ctx) { const r = await convertImages(ctx.files, ctx, { format: 'png' }); return { outputs: r.outputs, message: `${plural(r.outputs.length, 'immagine convertita', 'immagini convertite')} in PNG` }; } });
def({ id: 'img-webp', label: 'In WEBP', icon: 'convert', hue: 150, types: ['image'], pipe: true,
  async run(ctx) { const r = await convertImages(ctx.files, ctx, { format: 'webp', quality: 0.85 }); return { outputs: r.outputs, message: `In WEBP: ${kb(r.before)} → ${kb(r.after)}` }; } });

def({
  id: 'img-email', label: 'Pronta per email', icon: 'compress', hue: 190, types: ['image'], pipe: true,
  hint: 'Riduce dimensioni e peso, mantiene la qualità',
  async run(ctx) {
    const r = await convertImages(ctx.files, ctx, { format: 'jpeg', suffix: '-email', maxSide: ctx.settings.imageMaxSide, quality: ctx.settings.imageQuality });
    return { outputs: r.outputs, message: `${kb(r.before)} → ${kb(r.after)} (−${Math.max(0, Math.round(100 - (r.after / r.before) * 100))}%)` };
  },
});

def({
  id: 'img-half', label: 'Dimezza', icon: 'resize', hue: 100, types: ['image'], pipe: true,
  async run(ctx) {
    const outputs = [];
    for (const f of ctx.files) {
      const fmt = ['jpg', 'jpeg', 'jfif'].includes(extOf(f)) ? 'jpeg' : extOf(f) === 'webp' ? 'webp' : 'png';
      const r = await convertImages([f], ctx, { format: fmt, suffix: '-50%', scale: 0.5, quality: 0.9 });
      outputs.push(...r.outputs);
    }
    return { outputs, message: `${plural(outputs.length, 'immagine ridotta', 'immagini ridotte')} al 50%` };
  },
});

def({
  id: 'img-compress', label: 'Comprimi', icon: 'compress', hue: 340, types: ['image'], pipe: true,
  async run(ctx) {
    const outputs = []; let before = 0, after = 0;
    for (const f of ctx.files) {
      const info = await ctx.worker('imageInfo', { src: f });
      const r = await convertImages([f], ctx, { format: info.hasAlpha ? 'webp' : 'jpeg', suffix: '-compressa', quality: 0.72 });
      outputs.push(...r.outputs); before += r.before; after += r.after;
    }
    return { outputs, message: `${kb(before)} → ${kb(after)} (−${Math.max(0, Math.round(100 - (after / before) * 100))}%)` };
  },
});

async function removeBackground(files, ctx, background) {
  const bg = require('./bgremove');
  if (!bg.hasModel()) {
    await bg.ensureModel((pct) => ctx.progress(`Scarico il modello per lo sfondo (solo la prima volta, 178 MB)… ${pct}%`));
  }
  const outputs = [], unclear = [];
  let i = 0;
  for (const f of files) {
    i++;
    ctx.progress(files.length > 1 ? `Rimuovo lo sfondo… ${i} di ${files.length}` : 'Rimuovo lo sfondo…');
    const { input } = await ctx.worker('bgPrepare', { src: f, side: bg.SIDE });
    const mask = await bg.predict(input);
    const dest = sibling(f, background ? '-sfondo-bianco' : '-senza-sfondo', background ? 'jpg' : 'png');
    const r = await ctx.worker('bgCompose', { src: f, dest, mask, side: bg.SIDE, background });
    outputs.push(dest);
    if (r.subject < 0.03) unclear.push(path.basename(f));
  }
  return { outputs, unclear };
}

const unclearNote = (u) => (u.length ? ` · Nessun soggetto chiaro in: ${u.join(', ')} (funziona meglio con persone e oggetti)` : '');

def({
  id: 'img-nobg', label: 'Rimuovi sfondo', icon: 'eraser', hue: 200, types: ['image'], pipe: true,
  hint: 'Salva un PNG con lo sfondo trasparente',
  async run(ctx) {
    const { outputs, unclear } = await removeBackground(ctx.files, ctx, null);
    return { outputs, message: `${plural(outputs.length, 'immagine', 'immagini')} senza sfondo (PNG trasparente)${unclearNote(unclear)}` };
  },
});

def({
  id: 'img-nobg-white', label: 'Sfondo bianco', icon: 'eraser', hue: 0, types: ['image'], pipe: true,
  hint: 'Sostituisce lo sfondo con il bianco',
  async run(ctx) {
    const { outputs, unclear } = await removeBackground(ctx.files, ctx, '#ffffff');
    return { outputs, message: `${plural(outputs.length, 'immagine', 'immagini')} con sfondo bianco${unclearNote(unclear)}` };
  },
});

def({
  id: 'img-ocr', label: 'Copia testo', icon: 'scan', hue: 60, types: ['image'],
  hint: 'Riconosce il testo nell\'immagine (OCR)',
  async run(ctx) {
    ctx.progress('Riconosco il testo… (la prima volta scarica il dizionario)');
    const parts = [];
    for (const f of ctx.files) parts.push((await getText(f, ctx)).trim());
    const text = parts.join('\n\n---\n\n');
    clipboard.writeText(text);
    return { message: text ? `Testo copiato (${text.length} caratteri)` : 'Nessun testo trovato', noReveal: true };
  },
});

def({
  id: 'img-pdf', label: 'Crea PDF', icon: 'pdf', hue: 0, types: ['image'], pipe: true,
  async run(ctx) {
    const bytes = await imagesToPdf(ctx.files, ctx);
    const first = ctx.files[0];
    const dest = ctx.files.length === 1 ? sibling(first, '', 'pdf') : uniquePath(path.join(path.dirname(first), `Documento_${today()}.pdf`));
    await fsp.writeFile(dest, bytes);
    return { outputs: [dest], message: `${path.basename(dest)} · ${plural(ctx.files.length, 'pagina', 'pagine')}` };
  },
});

/* ---------------- PDF ---------------- */
// Unisce i file nell'ordine dato (PDF e immagini). Usata dall'anteprima e dalle ricette.
async function mergeFiles(files, ctx, name) {
  const out = await PDFDocument.create();
  for (const f of files) {
    const c = categoryOf(f);
    if (c === 'pdf') {
      const src = await PDFDocument.load(await fsp.readFile(f), { ignoreEncryption: true });
      for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
    } else if (c === 'image') {
      const src = await PDFDocument.load(await imagesToPdf([f], ctx));
      for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
    }
  }
  const clean = String(name || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().replace(/\.pdf$/i, '') || `Unito_${today()}`;
  const dest = uniquePath(path.join(path.dirname(files[0]), clean + '.pdf'));
  await fsp.writeFile(dest, await out.save());
  return { outputs: [dest], message: `${path.basename(dest)} · ${out.getPageCount()} pagine` };
}

const byName = (a, b) => path.basename(a).localeCompare(path.basename(b), 'it', { numeric: true });

def({
  id: 'pdf-merge', label: 'Unisci PDF', icon: 'merge', hue: 0, types: ['pdf', 'mixed'], count: 'many', pipe: true,
  hint: "Scegli l'ordine prima di unire",
  async run(ctx) {
    const files = ctx.files.filter((f) => ['pdf', 'image'].includes(categoryOf(f))).sort(byName);
    if (files.length < 2) return { message: 'Servono almeno due PDF o immagini', noReveal: true };
    // dentro una ricetta: niente domande, ordine alfabetico
    if (ctx.inRecipe) return mergeFiles(files, ctx);
    const items = [];
    for (const f of files) {
      const st = await fsp.stat(f);
      let pages = 1;
      if (categoryOf(f) === 'pdf') {
        try { pages = (await PDFDocument.load(await fsp.readFile(f), { ignoreEncryption: true, updateMetadata: false })).getPageCount(); }
        catch { pages = null; }
      }
      items.push({ path: f, name: path.basename(f), cat: categoryOf(f), pages, size: st.size, mtime: st.mtimeMs });
    }
    ctx.panel('merge', { items, name: `Unito_${today()}` });
    return { silent: true };
  },
});

def({
  id: 'pdf-split', label: 'Dividi pagine', icon: 'split', hue: 30, types: ['pdf'], count: 'one', pipe: true,
  async run(ctx) {
    const f = ctx.files[0];
    const src = await PDFDocument.load(await fsp.readFile(f), { ignoreEncryption: true });
    const dir = uniquePath(path.join(path.dirname(f), path.basename(f, '.pdf') + ' - pagine'));
    await fsp.mkdir(dir);
    const outputs = [];
    for (const i of src.getPageIndices()) {
      const d = await PDFDocument.create();
      const [p] = await d.copyPages(src, [i]);
      d.addPage(p);
      const dest = path.join(dir, `Pagina ${String(i + 1).padStart(2, '0')}.pdf`);
      await fsp.writeFile(dest, await d.save());
      outputs.push(dest);
    }
    return { outputs, message: `${outputs.length} pagine separate`, reveal: dir };
  },
});

def({
  id: 'pdf-rotate', label: 'Ruota 90°', icon: 'rotate', hue: 250, types: ['pdf'], pipe: true,
  async run(ctx) {
    for (const f of ctx.files) {
      await ctx.versions.snapshot(f, 'prima di ruotare', ctx.settings.maxVersions);
      const d = await PDFDocument.load(await fsp.readFile(f), { ignoreEncryption: true });
      for (const p of d.getPages()) p.setRotation(degrees((p.getRotation().angle + 90) % 360));
      await fsp.writeFile(f, await d.save());
    }
    return { outputs: ctx.files, message: 'Ruotato. Per annullare: cerchio → Versioni' };
  },
});

def({
  id: 'pdf-text', label: 'Copia testo', icon: 'scan', hue: 60, types: ['pdf'],
  async run(ctx) {
    ctx.progress('Estraggo il testo…');
    const parts = [];
    for (const f of ctx.files) parts.push((await getText(f, ctx, { maxPages: 500 })).trim());
    const text = parts.join('\n\n---\n\n');
    clipboard.writeText(text);
    return { message: text ? `Testo copiato (${text.length} caratteri)` : 'Nessun testo trovato', noReveal: true };
  },
});

// PDF -> immagini. Una pagina: file accanto al PDF. Più pagine: cartella "nome - immagini".
async function pdfToImages(ctx, format) {
  const ext = format === 'png' ? 'png' : 'jpg';
  const outputs = [];
  let reveal = null;
  for (const f of ctx.files) {
    ctx.progress(`Trasformo ${path.basename(f)} in ${ext.toUpperCase()}…`);
    // scala 2 ≈ 144 dpi: leggibile e non troppo pesante
    const pages = await ctx.worker('pdfRender', { src: f, scale: 2, format: format === 'png' ? 'png' : 'jpeg', quality: 0.9 });
    const base = path.basename(f, path.extname(f));
    if (pages.length === 1) {
      const dest = uniquePath(path.join(path.dirname(f), `${base}.${ext}`));
      await fsp.writeFile(dest, Buffer.from(pages[0].data));
      outputs.push(dest);
      continue;
    }
    const dir = uniquePath(path.join(path.dirname(f), `${base} - immagini`));
    await fsp.mkdir(dir);
    reveal = reveal || dir;
    for (const pg of pages) {
      const dest = path.join(dir, `${base} - pagina ${String(pg.page).padStart(2, '0')}.${ext}`);
      await fsp.writeFile(dest, Buffer.from(pg.data));
      outputs.push(dest);
    }
  }
  return { outputs, reveal: reveal || undefined, message: `${plural(outputs.length, 'immagine ' + ext.toUpperCase() + ' creata', 'immagini ' + ext.toUpperCase() + ' create')}` };
}

def({
  id: 'pdf-png', label: 'In PNG', icon: 'image', hue: 260, types: ['pdf'], pipe: true,
  hint: 'Ogni pagina diventa un PNG',
  run: (ctx) => pdfToImages(ctx, 'png'),
});

def({
  id: 'pdf-images', label: 'In JPG', icon: 'image', hue: 120, types: ['pdf'], pipe: true,
  hint: 'Ogni pagina diventa un JPG (più leggero)',
  run: (ctx) => pdfToImages(ctx, 'jpeg'),
});

def({
  id: 'pdf-compress', label: 'Comprimi', icon: 'compress', hue: 340, types: ['pdf'], pipe: true,
  hint: 'Ideale per scansioni pesanti',
  async run(ctx) {
    const outputs = []; let before = 0, after = 0;
    for (const f of ctx.files) {
      ctx.progress(`Comprimo ${path.basename(f)}…`);
      const orig = await PDFDocument.load(await fsp.readFile(f), { ignoreEncryption: true });
      const sizes = orig.getPages().map((p) => p.getSize());
      const pages = await ctx.worker('pdfRender', { src: f, scale: 1.6, format: 'jpeg', quality: 0.62 });
      const out = await PDFDocument.create();
      for (let i = 0; i < pages.length; i++) {
        const img = await out.embedJpg(Buffer.from(pages[i].data));
        const { width, height } = sizes[i] || { width: img.width, height: img.height };
        out.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
      }
      const bytes = await out.save();
      const b = (await fsp.stat(f)).size;
      if (bytes.length >= b * 0.95) continue; // non conviene
      const dest = sibling(f, '-compresso', 'pdf');
      await fsp.writeFile(dest, bytes);
      outputs.push(dest); before += b; after += bytes.length;
    }
    if (!outputs.length) return { message: 'Il PDF è già leggero: nessun guadagno', noReveal: true, outputs: ctx.files };
    return { outputs, message: `${kb(before)} → ${kb(after)} (−${Math.round(100 - (after / before) * 100)}%)` };
  },
});

/* ---------------- Excel / CSV ---------------- */
def({
  id: 'sheet-csv', label: 'In CSV', icon: 'table', hue: 140, types: ['sheet'], pipe: true,
  async run(ctx) {
    const outputs = [];
    for (const f of ctx.files) {
      const wb = XLSX.readFile(f);
      for (const n of wb.SheetNames) {
        const suffix = wb.SheetNames.length > 1 ? ' - ' + n.replace(/[<>:"/\\|?*]/g, '') : '';
        const dest = sibling(f, suffix, 'csv');
        await fsp.writeFile(dest, '﻿' + XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: ';' }), 'utf8');
        outputs.push(dest);
      }
    }
    return { outputs, message: `${plural(outputs.length, 'file CSV creato', 'file CSV creati')}` };
  },
});

def({
  id: 'sheet-xlsx', label: 'In Excel', icon: 'table', hue: 120, types: ['sheet'], pipe: true,
  async run(ctx) {
    const outputs = [];
    for (const f of ctx.files) {
      const wb = XLSX.readFile(f, { raw: false });
      const dest = sibling(f, extOf(f) === 'xlsx' ? '-copia' : '', 'xlsx');
      XLSX.writeFile(wb, dest);
      outputs.push(dest);
    }
    return { outputs, message: `${plural(outputs.length, 'file Excel creato', 'file Excel creati')}` };
  },
});

def({
  id: 'sheet-dedupe', label: 'Togli duplicati', icon: 'filter', hue: 300, types: ['sheet'], pipe: true,
  async run(ctx) {
    const outputs = []; let removed = 0;
    for (const f of ctx.files) {
      const wb = XLSX.readFile(f);
      const nwb = XLSX.utils.book_new();
      for (const n of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
        const seen = new Set(); const keep = [];
        rows.forEach((r, i) => {
          const k = JSON.stringify(r.map((c) => String(c).trim().toLowerCase()));
          if (i === 0 || !seen.has(k)) { keep.push(r); seen.add(k); } else removed++;
        });
        XLSX.utils.book_append_sheet(nwb, XLSX.utils.aoa_to_sheet(keep), n);
      }
      const dest = sibling(f, '-senza-duplicati', extOf(f) === 'csv' ? 'csv' : 'xlsx');
      XLSX.writeFile(nwb, dest);
      outputs.push(dest);
    }
    return { outputs, message: removed ? `${plural(removed, 'riga duplicata rimossa', 'righe duplicate rimosse')}` : 'Nessun duplicato trovato' };
  },
});

def({
  id: 'sheet-merge', label: 'Unisci tabelle', icon: 'merge', hue: 100, types: ['sheet'], count: 'many', pipe: true,
  hint: 'Mette le righe di tutti i file in un unico Excel',
  async run(ctx) {
    const all = []; let header = null;
    for (const f of ctx.files) {
      const wb = XLSX.readFile(f);
      for (const n of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' });
        if (!rows.length) continue;
        const sameHeader = header && JSON.stringify(rows[0]) === JSON.stringify(header);
        if (!header) { header = rows[0]; all.push([...header, 'Origine']); }
        for (const r of rows.slice(sameHeader || all.length === 1 ? 1 : 0)) all.push([...r, path.basename(f)]);
      }
    }
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(all), 'Unito');
    const dest = uniquePath(path.join(path.dirname(ctx.files[0]), `Tabelle unite_${today()}.xlsx`));
    XLSX.writeFile(wb, dest);
    return { outputs: [dest], message: `${all.length - 1} righe in ${path.basename(dest)}` };
  },
});

/* ---------------- testo ---------------- */
def({
  id: 'text-copy', label: 'Copia contenuto', icon: 'copy', hue: 60, types: ['text', 'doc'],
  async run(ctx) {
    const parts = [];
    for (const f of ctx.files) parts.push(await getText(f, ctx));
    clipboard.writeText(parts.join('\n\n'));
    return { message: 'Contenuto copiato negli appunti', noReveal: true };
  },
});

// Ordine predefinito delle azioni per ogni tipo di file (prima versione del cerchio)
const DEFAULT_ORDER = {
  image: ['img-email', 'img-pdf', 'img-nobg', 'img-jpg', 'img-ocr', 'smart-rename', 'img-compress', 'img-nobg-white', 'img-webp', 'img-png', 'img-half', 'copy-files', 'zip', 'compare', 'note', 'versions', 'watch', 'move', 'email', 'rename-date', 'copy-path'],
  pdf: ['pdf-merge', 'smart-rename', 'pdf-compress', 'pdf-text', 'pdf-split', 'pdf-png', 'pdf-images', 'pdf-rotate', 'copy-files', 'compare', 'email', 'note', 'versions', 'watch', 'zip', 'move', 'rename-date', 'copy-path'],
  sheet: ['sheet-merge', 'sheet-dedupe', 'sheet-csv', 'sheet-xlsx', 'compare', 'smart-rename', 'copy-files', 'versions', 'watch', 'note', 'email', 'zip', 'move', 'rename-date', 'copy-path'],
  doc: ['smart-rename', 'text-copy', 'compare', 'versions', 'watch', 'copy-files', 'note', 'email', 'zip', 'move', 'rename-date', 'copy-path'],
  text: ['text-copy', 'compare', 'smart-rename', 'versions', 'watch', 'note', 'copy-files', 'zip', 'move', 'rename-date', 'copy-path'],
  folder: ['zip', 'copy-files', 'email', 'move', 'note', 'rename-date', 'copy-path'],
  mixed: ['zip', 'pdf-merge', 'copy-files', 'email', 'compare', 'move', 'rename-date', 'copy-path'],
  other: ['zip', 'copy-files', 'versions', 'watch', 'note', 'email', 'compare', 'move', 'rename-date', 'copy-path'],
};

function fits(a, cat, n) {
  if (a.hidden) return false;
  if (!(a.types.includes('*') || a.types.includes(cat))) return false;
  if (cat === 'mixed' && a.types.includes('*') === false && !a.types.includes('mixed')) return false;
  if (a.count === 'one' && n !== 1) return false;
  if (a.count === 'many' && n < 2) return false;
  if (a.count === 'two' && n !== 2) return false;
  return true;
}

function recipeActions(settings) {
  return (settings.recipes || []).map((r) => ({
    id: 'recipe:' + r.id, label: r.name, icon: r.icon || 'steps', hue: 290, types: r.types?.length ? r.types : ['*'],
    count: 'any', recipe: r, hint: 'Ricetta: ' + r.steps.map((s) => (A.find((a) => a.id === s.action) || {}).label || s.action).join(' → '),
  }));
}

function all(settings) { return [...A, ...recipeActions(settings)]; }

function available(files, settings) {
  const cat = categoryOfAll(files);
  const list = all(settings).filter((a) => fits(a, cat, files.length));
  const order = DEFAULT_ORDER[cat] || DEFAULT_ORDER.other;
  const rank = (a) => (a.recipe ? -1 : order.indexOf(a.id) === -1 ? 99 : order.indexOf(a.id));
  return { cat, list: list.sort((x, y) => rank(x) - rank(y)) };
}

module.exports = { all, available, categoryOf, categoryOfAll, renameTo, uniquePath, actions: A, getText, mergeFiles };
