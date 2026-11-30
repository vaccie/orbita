// Orbita – sito. Demo del menu circolare.

// Link di download: puntano sempre all'ultima Release su GitHub
const DOWNLOAD = {
  setup: 'https://github.com/vaccie/orbita/releases/latest/download/Orbita-Setup.exe',
  portable: 'https://github.com/vaccie/orbita/releases/latest/download/Orbita-Portable.exe',
};
document.getElementById('dlSetup').href = DOWNLOAD.setup;
document.getElementById('dlPortable').href = DOWNLOAD.portable;
// numero dell'ultima versione, letto dalla Release di GitHub (se non risponde, non mostra niente)
fetch('https://api.github.com/repos/vaccie/orbita/releases/latest')
  .then((r) => (r.ok ? r.json() : null))
  .then((rel) => { if (rel && rel.tag_name) document.getElementById('ver').textContent = ' · versione ' + rel.tag_name.replace(/^v/, ''); })
  .catch(() => {});

// ---------------------------------------------------------------- icone (stesse dell'app)
const ICONS = {
  eraser: '<path d="M8.5 20.5h11"/><path d="M4.6 14.6l9.2-9.2a2 2 0 012.8 0l3.4 3.4a2 2 0 010 2.8l-8 8a3 3 0 01-2.1.9H8.3a2 2 0 01-1.4-.6l-2.3-2.3a2 2 0 010-2.8z"/><path d="M9.5 9.5l5.6 5.6"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 011-1h7.7l8.3 8.3a1 1 0 010 1.4l-7.3 7.3a1 1 0 01-1.4 0z"/><circle cx="8" cy="8" r="1.3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v9a2 2 0 002 2h10a2 2 0 002-2V9M10 13h4"/>',
  send: '<path d="M21 3L10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
  folder: '<path d="M3 7a2 2 0 012-2h4l2 2.5h8a2 2 0 012 2V17a2 2 0 01-2 2H5a2 2 0 01-2-2z"/><path d="M12 11v5M9.5 13.5L12 16l2.5-2.5"/>',
  note: '<path d="M5 3.5h14a1.5 1.5 0 011.5 1.5v10L15 20.5H5A1.5 1.5 0 013.5 19V5A1.5 1.5 0 015 3.5z"/><path d="M15 20.5V16a1 1 0 011-1h4.5M8 8.5h8M8 12h5"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 102.5-6"/><path d="M3 3.5V8h4.5M12 7.5V12l3 2"/>',
  eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  compare: '<rect x="3" y="4" width="7.5" height="16" rx="1.5"/><rect x="13.5" y="4" width="7.5" height="16" rx="1.5"/><path d="M5.5 9h2.5M5.5 12.5h2.5M16 9h2.5M16 12.5h2.5"/>',
  convert: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
  compress: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
  resize: '<rect x="3" y="9" width="12" height="12" rx="1.5"/><path d="M13 3h8v8M21 3l-7 7"/>',
  scan: '<path d="M4 8V5.5A1.5 1.5 0 015.5 4H8M16 4h2.5A1.5 1.5 0 0120 5.5V8M20 16v2.5a1.5 1.5 0 01-1.5 1.5H16M8 20H5.5A1.5 1.5 0 014 18.5V16"/><path d="M8 9.5h8M8 12.5h8M8 15.5h5"/>',
  pdf: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5M8.5 13.5h7M8.5 17h4.5"/>',
  merge: '<path d="M6 3v5a4 4 0 004 4h4a4 4 0 014 4v5"/><path d="M18 3v5a4 4 0 01-4 4"/><path d="M15 18l3 3 3-3"/>',
  split: '<path d="M12 21v-7l-6-6V3M12 14l6-6V3"/><path d="M3 6l3-3 3 3M15 6l3-3 3 3"/>',
  rotate: '<path d="M20 12a8 8 0 11-2.3-5.7"/><path d="M20 4v5h-5"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="9.5" r="1.8"/><path d="M21 15.5l-5-5-9.5 9.5"/>',
  table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9.5h18M3 15h18M9.5 4v16"/>',
  filter: '<path d="M3.5 5h17l-6.5 8v6l-4 2v-8z"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 00-2-2H5a2 2 0 00-2 2v9a2 2 0 002 2h3"/>',
  more: '<circle cx="5.5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="18.5" cy="12" r="1.4"/>',
  file: '<path d="M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8z"/><path d="M14 3v5h5"/>',
  link: '<path d="M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1.2 1.2"/><path d="M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1.2-1.2"/>',
};
const icon = (n, s = 22, w = 1.6) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ICONS.file}</svg>`;

// ---------------------------------------------------------------- dati della demo
const TYPES = {
  pdf: { label: 'Documento PDF', color: '#d93025' },
  image: { label: 'Immagine JPEG', color: '#0f8a8a' },
  sheet: { label: 'Foglio di Excel', color: '#1d6f42' },
  csv: { label: 'File CSV', color: '#5f7d4e' },
  doc: { label: 'Documento Word', color: '#2b579a' },
  zip: { label: 'Cartella compressa', color: '#b8860b' },
  folder: { label: 'Cartella di file', color: '#e0a526' },
};
const INITIAL = [
  { name: 'scan_0012.pdf', type: 'pdf', size: 1240 },
  { name: 'preventivo_def.pdf', type: 'pdf', size: 640 },
  { name: 'IMG_20261104_093112.jpg', type: 'image', size: 4870 },
  { name: 'clienti_ottobre.xlsx', type: 'sheet', size: 86 },
  { name: 'contratto_v3.docx', type: 'doc', size: 54 },
];
const SMART = {
  'scan_0012.pdf': 'Fattura_Rossi_Forniture_2026-10-12.pdf',
  'preventivo_def.pdf': 'Preventivo_Studio_Bianchi_2026-11-18.pdf',
  'IMG_20261104_093112.jpg': 'Ricevuta_Bar_Centrale_2026-11-04.jpg',
  'contratto_v3.docx': 'Contratto_Verdi_Srl_2026-09-01.docx',
};

let files = [];
let selected = new Set();
const today = new Date().toISOString().slice(0, 10);
const kb = (n) => (n >= 1000 ? (n / 1000).toFixed(1).replace('.', ',') + ' MB' : n + ' KB');
const stem = (n) => n.replace(/\.[^.]+$/, '');
const uid = () => Math.random().toString(36).slice(2);

function reset() {
  files = INITIAL.map((f) => ({ ...f, id: uid() }));
  selected = new Set();
  render();
}

function addFile(f) {
  const nf = { id: uid(), ...f, fresh: true };
  files.push(nf);
  return nf;
}

// ---------------------------------------------------------------- operazioni
const A = {
  'smart-rename': { label: 'Rinomina dal contenuto', icon: 'tag', hint: 'Legge il documento e propone un nome',
    run(sel) {
      let n = 0;
      sel.forEach((f) => { if (SMART[f.name]) { typeName(f, SMART[f.name]); n++; } });
      return n ? ['Rinomina dal contenuto', n === 1 ? 'Tipo, mittente e data trovati nel testo' : `${n} file rinominati`] : ['Rinomina dal contenuto', 'Nessuna informazione utile trovata'];
    } },
  'pdf-merge': { label: 'Unisci PDF', icon: 'merge', run(sel) { addFile({ name: `Unito_${today}.pdf`, type: 'pdf', size: sel.reduce((t, f) => t + f.size, 0) }); return ['Unisci PDF', `${sel.length} file in Unito_${today}.pdf`]; } },
  'pdf-compress': { label: 'Comprimi', icon: 'compress', hint: 'Utile per le scansioni pesanti',
    run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '-compresso.pdf', type: 'pdf', size: Math.round(f.size * 0.26) })); return ['Comprimi', `${kb(sel[0].size)} → ${kb(Math.round(sel[0].size * 0.26))}`]; } },
  'pdf-text': { label: 'Copia testo', icon: 'scan', run() { return ['Copia testo', 'Testo copiato negli appunti']; } },
  'pdf-split': { label: 'Dividi pagine', icon: 'split', run(sel) { addFile({ name: stem(sel[0].name) + ' - pagine', type: 'folder', size: 0 }); return ['Dividi pagine', '3 pagine separate in una cartella']; } },
  'pdf-images': { label: 'In JPG', icon: 'image', run(sel) { addFile({ name: stem(sel[0].name) + ' - immagini', type: 'folder', size: 0 }); return ['In JPG', '3 pagine salvate come JPG']; } },
  'pdf-png': { label: 'In PNG', icon: 'image', hint: 'Ogni pagina diventa un PNG', run(sel) { addFile({ name: stem(sel[0].name) + ' - immagini', type: 'folder', size: 0 }); return ['In PNG', '3 pagine salvate come PNG']; } },
  'pdf-rotate': { label: 'Ruota 90°', icon: 'rotate', run() { return ['Ruota 90°', 'Fatto. Una copia dell\'originale è in Versioni']; } },
  'img-email': { label: 'Riduci per email', icon: 'compress', hint: 'Lato massimo 1600 px',
    run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '-email.jpg', type: 'image', size: 412 })); return ['Riduci per email', `${kb(sel[0].size)} → 412 KB`]; } },
  'img-pdf': { label: 'Crea PDF', icon: 'pdf', run(sel) { addFile({ name: sel.length === 1 ? stem(sel[0].name) + '.pdf' : `Documento_${today}.pdf`, type: 'pdf', size: 720 }); return ['Crea PDF', `${sel.length} ${sel.length === 1 ? 'pagina' : 'pagine'}`]; } },
  'img-nobg': { label: 'Rimuovi sfondo', icon: 'eraser', hint: 'PNG con sfondo trasparente', run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '-senza-sfondo.png', type: 'image', size: 2900 })); return ['Rimuovi sfondo', 'Fatto: PNG con sfondo trasparente']; } },
  'img-png': { label: 'In PNG', icon: 'convert', run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '.png', type: 'image', size: 6100 })); return ['In PNG', 'Immagine convertita']; } },
  'img-webp': { label: 'In WEBP', icon: 'convert', run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '.webp', type: 'image', size: 690 })); return ['In WEBP', `${kb(sel[0].size)} → 690 KB`]; } },
  'img-ocr': { label: 'Copia testo', icon: 'scan', hint: 'Riconosce il testo nella foto', run() { return ['Copia testo', 'Testo della foto copiato negli appunti']; } },
  'img-compress': { label: 'Comprimi', icon: 'compress', run(sel) { sel.forEach((f) => addFile({ name: stem(f.name) + '-compressa.jpg', type: 'image', size: 980 })); return ['Comprimi', `${kb(sel[0].size)} → 980 KB`]; } },
  'sheet-dedupe': { label: 'Togli duplicati', icon: 'filter', run(sel) { addFile({ name: stem(sel[0].name) + '-senza-duplicati.xlsx', type: 'sheet', size: 71 }); return ['Togli duplicati', '14 righe duplicate rimosse']; } },
  'sheet-csv': { label: 'In CSV', icon: 'table', run(sel) { addFile({ name: stem(sel[0].name) + '.csv', type: 'csv', size: 38 }); return ['In CSV', 'File CSV creato']; } },
  'text-copy': { label: 'Copia contenuto', icon: 'copy', run() { return ['Copia contenuto', 'Testo copiato negli appunti']; } },
  zip: { label: 'Crea ZIP', icon: 'archive',
    run(sel) { const name = sel.length === 1 ? stem(sel[0].name) + '.zip' : `Archivio_${today}.zip`; addFile({ name, type: 'zip', size: Math.round(sel.reduce((t, f) => t + (f.size || 100), 0) * 0.7) }); return ['Crea ZIP', name]; } },
  'copy-files': { label: 'Copia per inviare', icon: 'send', hint: 'Poi Ctrl+V in Teams, WhatsApp, mail', run(sel) { return ['Copia per inviare', `${sel.length === 1 ? 'File copiato' : sel.length + ' file copiati'}: incolla con Ctrl+V`]; } },
  email: { label: 'Nuova email', icon: 'mail', run() { return ['Nuova email', 'Si apre Outlook con l\'allegato']; } },
  note: { label: 'Nota / scadenza', icon: 'note', run(sel) { sel[0].note = 'ven 5 dic'; return ['Nota aggiunta', '«Da firmare entro venerdì». Promemoria il 5 dicembre']; } },
  versions: { label: 'Versioni', icon: 'history', run() { return ['Versioni', '3 copie salvate: oggi 09:12, ieri 17:40, lun 11:05']; } },
  watch: { label: 'Tieni d\'occhio', icon: 'eye', hint: 'Salva una copia a ogni modifica', run() { return ['Tieni d\'occhio', 'Da ora salvo una copia a ogni modifica']; } },
  compare: { label: 'Confronta', icon: 'compare', run(sel) { return ['Confronta', `${sel[0].name} e ${sel[1].name}: 12 righe diverse`]; } },
  'rename-date': { label: 'Data davanti', icon: 'calendar', run(sel) { sel.forEach((f) => { if (!f.name.startsWith('20')) typeName(f, `${today}_${f.name}`); }); return ['Data davanti', `${sel.length} file`]; } },
  move: { label: 'Sposta in…', icon: 'folder', run(sel) { const ids = new Set(sel.map((f) => f.id)); files = files.filter((f) => !ids.has(f.id)); selected.clear(); return ['Sposta in…', `${sel.length} file spostati in «Archivio 2026»`]; } },
  more: { label: 'Altro…', icon: 'more', run() { return ['Altro…', 'Nell\'app si apre l\'elenco completo delle operazioni']; } },
};

const MENUS = {
  pdf: ['smart-rename', 'pdf-compress', 'pdf-text', 'pdf-split', 'pdf-png', 'pdf-images', 'pdf-rotate', 'more'],
  pdfMany: ['pdf-merge', 'smart-rename', 'pdf-compress', 'zip', 'copy-files', 'email', 'move', 'more'],
  image: ['img-email', 'img-pdf', 'img-nobg', 'img-ocr', 'smart-rename', 'img-compress', 'img-png', 'more'],
  sheet: ['sheet-dedupe', 'sheet-csv', 'compare', 'versions', 'watch', 'note', 'copy-files', 'more'],
  doc: ['smart-rename', 'text-copy', 'versions', 'watch', 'note', 'copy-files', 'email', 'more'],
  two: ['compare', 'zip', 'copy-files', 'email', 'move', 'rename-date', 'note', 'more'],
  many: ['zip', 'pdf-merge', 'copy-files', 'email', 'move', 'rename-date', 'smart-rename', 'more'],
  other: ['copy-files', 'email', 'move', 'rename-date', 'zip', 'note', 'versions', 'more'],
};

function menuFor(sel) {
  const types = [...new Set(sel.map((f) => f.type))];
  if (sel.length === 1) return MENUS[{ pdf: 'pdf', image: 'image', sheet: 'sheet', csv: 'sheet', doc: 'doc' }[types[0]] || 'other'];
  if (types.length === 1 && types[0] === 'pdf') return MENUS.pdfMany;
  if (sel.length === 2) return MENUS.two;
  return MENUS.many;
}

// ---------------------------------------------------------------- lista file
const list = document.getElementById('files');
const statusEl = document.getElementById('status');

function fileIcon(type) {
  const c = TYPES[type].color;
  if (type === 'folder') return `<svg class="fi" viewBox="0 0 20 20"><path d="M1.5 5a1.5 1.5 0 011.5-1.5h4.2l1.8 2h8a1.5 1.5 0 011.5 1.5v8.5a1.5 1.5 0 01-1.5 1.5H3A1.5 1.5 0 011.5 15.5z" fill="${c}"/></svg>`;
  return `<svg class="fi" viewBox="0 0 18 20"><path d="M2.5 1h8.5l4.5 4.5v12.5a1 1 0 01-1 1h-12a1 1 0 01-1-1V2a1 1 0 011-1z" fill="#fff" stroke="#b9b9b9"/><path d="M11 1v4.5h4.5" fill="none" stroke="#b9b9b9"/><rect x="1.5" y="11" width="11" height="5.5" rx="1" fill="${c}"/></svg>`;
}

function render() {
  list.innerHTML = '';
  for (const f of files) {
    const li = document.createElement('li');
    li.className = 'ex-row' + (selected.has(f.id) ? ' sel' : '') + (f.fresh ? ' new' : '');
    li.dataset.id = f.id;
    li.innerHTML = `<div class="ex-name">${fileIcon(f.type)}<span></span>${f.note ? `<em class="ex-note">${f.note}</em>` : ''}</div><div class="ex-type">${TYPES[f.type].label}</div><div class="ex-size">${f.type === 'folder' ? '' : kb(f.size)}</div>`;
    li.querySelector('span').textContent = f.name;
    list.appendChild(li);
    f.fresh = false;
  }
  const n = selected.size;
  statusEl.textContent = `${files.length} elementi` + (n ? `   ·   ${n} ${n === 1 ? 'elemento selezionato' : 'elementi selezionati'}` : '');
}

function typeName(f, target) {
  // il nome si riscrive lettera per lettera, come se lo stessi digitando
  let i = 0;
  const row = () => list.querySelector(`[data-id="${f.id}"] span`);
  const t = setInterval(() => {
    i++;
    f.name = target.slice(0, i);
    const el = row();
    if (el) el.textContent = f.name;
    if (i >= target.length) clearInterval(t);
  }, 18);
}

list.addEventListener('click', (e) => {
  if (ring.open) return;
  const row = e.target.closest('.ex-row');
  if (!row) { selected.clear(); render(); return; }
  const id = row.dataset.id;
  if (e.ctrlKey || e.metaKey) selected.has(id) ? selected.delete(id) : selected.add(id);
  else selected = new Set([id]);
  render();
});
document.getElementById('reset').addEventListener('click', reset);

// ---------------------------------------------------------------- menu circolare
const demoWrap = document.getElementById('demo');
const ringEl = document.getElementById('ring');
demoWrap.appendChild(ringEl); // fuori dall'esploratore, così non viene tagliato
const itemsEl = document.getElementById('ringItems');
const wedge = document.getElementById('wedge');
const R_IN = 62, R_OUT = 199, R_ITEM = 132, DEAD = 40;
const ring = { open: false, ids: [], sel: -1, cx: 0, cy: 0, scale: 1 };

function sector(span) {
  const a0 = -Math.PI / 2 - span / 2, a1 = -Math.PI / 2 + span / 2;
  const p = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  return `M${p(R_IN, a0)} L${p(R_OUT, a0)} A${R_OUT} ${R_OUT} 0 0 1 ${p(R_OUT, a1)} L${p(R_IN, a1)} A${R_IN} ${R_IN} 0 0 0 ${p(R_IN, a0)}Z`;
}

function setCenter(title, sub, ic) {
  document.getElementById('rcTitle').textContent = title;
  document.getElementById('rcSub').textContent = sub || '';
  document.getElementById('rcIcon').innerHTML = icon(ic, 20);
}

function openRing(clientX, clientY) {
  const sel = files.filter((f) => selected.has(f.id));
  if (!sel.length) return;
  ring.ids = menuFor(sel);
  const n = ring.ids.length, step = (Math.PI * 2) / n;
  const box = demoWrap.getBoundingClientRect();
  ring.scale = window.innerWidth <= 520 ? 0.86 : 1;
  const half = 200 * ring.scale;
  ring.cx = Math.min(Math.max(clientX - box.left, half), Math.max(half, box.width - half));
  ring.cy = clientY - box.top;
  ringEl.style.left = ring.cx + 'px';
  ringEl.style.top = ring.cy + 'px';

  wedge.setAttribute('d', sector(step));
  wedge.classList.remove('on');
  document.getElementById('dividers').innerHTML = ring.ids.map((_, i) => {
    const a = -Math.PI / 2 + (i + 0.5) * step;
    return `<line x1="${(R_IN * Math.cos(a)).toFixed(1)}" y1="${(R_IN * Math.sin(a)).toFixed(1)}" x2="${(R_OUT * Math.cos(a)).toFixed(1)}" y2="${(R_OUT * Math.sin(a)).toFixed(1)}"/>`;
  }).join('');
  itemsEl.innerHTML = ring.ids.map((id, i) => {
    const a = -Math.PI / 2 + i * step;
    return `<div class="r-item" style="transform:translate(${(R_ITEM * Math.cos(a)).toFixed(1)}px,${(R_ITEM * Math.sin(a)).toFixed(1)}px)">${icon(A[id].icon)}<span>${A[id].label}</span></div>`;
  }).join('');
  ring.sel = -1;
  ring.open = true;
  ring.sub = sel.length === 1 ? sel[0].name : `${sel.length} file`;
  setCenter(ring.sub, sel.length === 1 ? TYPES[sel[0].type].label : '', 'file');
  ringEl.classList.add('open');
  hideTip();
}

function pointRing(clientX, clientY) {
  if (!ring.open) return;
  const box = demoWrap.getBoundingClientRect();
  const dx = (clientX - box.left - ring.cx) / ring.scale, dy = (clientY - box.top - ring.cy) / ring.scale;
  const n = ring.ids.length;
  let idx = -1;
  if (Math.hypot(dx, dy) > DEAD) {
    const a = (Math.atan2(dy, dx) + Math.PI / 2 + Math.PI * 2) % (Math.PI * 2);
    idx = Math.round(a / ((Math.PI * 2) / n)) % n;
  }
  if (idx === ring.sel) return;
  const els = itemsEl.children;
  if (ring.sel >= 0) els[ring.sel].classList.remove('sel');
  ring.sel = idx;
  if (idx < 0) { wedge.classList.remove('on'); setCenter(ring.sub, '', 'file'); return; }
  els[idx].classList.add('sel');
  wedge.setAttribute('transform', `rotate(${(idx * 360) / n})`);
  wedge.classList.add('on');
  const act = A[ring.ids[idx]];
  setCenter(act.label, act.hint || '', act.icon);
}

function closeRing(run) {
  if (!ring.open) return;
  ring.open = false;
  ringEl.classList.remove('open');
  if (!run || ring.sel < 0) return;
  const sel = files.filter((f) => selected.has(f.id));
  const [title, body] = A[ring.ids[ring.sel]].run(sel);
  render();
  toast(title, body);
}

// --- tastiera + mouse: tieni premuto Shift
let pointer = { x: 0, y: 0, inside: false };
let hold = { timer: null, start: null, cancelled: false, down: false };
const explorer = document.getElementById('explorer');

explorer.addEventListener('mousemove', (e) => { pointer = { x: e.clientX, y: e.clientY, inside: true }; });
explorer.addEventListener('mouseleave', () => { pointer.inside = false; });
window.addEventListener('mousemove', (e) => {
  if (ring.open) pointRing(e.clientX, e.clientY);
  if (hold.down && hold.start && Math.hypot(e.clientX - hold.start.x, e.clientY - hold.start.y) > 12) { hold.cancelled = true; clearTimeout(hold.timer); }
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { closeRing(false); return; }
  if (e.key !== 'Shift') { hold.cancelled = true; clearTimeout(hold.timer); return; }
  if (e.repeat || hold.down) return;
  hold.down = true;
  hold.cancelled = false;
  hold.start = { x: pointer.x, y: pointer.y };
  if (!pointer.inside || !selected.size || ring.open) return;
  hold.timer = setTimeout(() => { if (hold.down && !hold.cancelled) openRing(pointer.x, pointer.y); }, 300);
});
window.addEventListener('keyup', (e) => {
  if (e.key !== 'Shift') return;
  hold.down = false;
  clearTimeout(hold.timer);
  if (ring.open) closeRing(true);
});
window.addEventListener('blur', () => { hold.down = false; clearTimeout(hold.timer); closeRing(false); });

ringEl.addEventListener('mousedown', (e) => {
  e.preventDefault();
  pointRing(e.clientX, e.clientY);
  closeRing(true);
});
document.addEventListener('mousedown', (e) => { if (ring.open && !ringEl.contains(e.target)) closeRing(false); });

// --- touch: pressione lunga su un file
let touch = { timer: null, x: 0, y: 0 };
list.addEventListener('touchstart', (e) => {
  const row = e.target.closest('.ex-row');
  if (!row) return;
  const t = e.touches[0];
  touch = { x: t.clientX, y: t.clientY, timer: setTimeout(() => {
    if (!selected.has(row.dataset.id)) { selected = new Set([row.dataset.id]); render(); }
    openRing(touch.x, touch.y);
    if (navigator.vibrate) navigator.vibrate(12);
  }, 420) };
}, { passive: true });
window.addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  if (ring.open) { e.preventDefault(); pointRing(t.clientX, t.clientY); return; }
  if (Math.hypot(t.clientX - touch.x, t.clientY - touch.y) > 10) clearTimeout(touch.timer);
}, { passive: false });
window.addEventListener('touchend', (e) => {
  clearTimeout(touch.timer);
  if (ring.open) { e.preventDefault(); closeRing(true); }
});
list.addEventListener('contextmenu', (e) => { if (ring.open || 'ontouchstart' in window) e.preventDefault(); });

// ---------------------------------------------------------------- suggerimento e notifiche
let tipShown = false;
function hideTip() { tipShown = true; }

const toastEl = document.getElementById('toast');
let toastTimer;
function toast(title, body) {
  document.getElementById('tTitle').textContent = title;
  document.getElementById('tBody').textContent = body;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 3600);
}

reset();
// il primo file è già selezionato, così basta premere Shift
selected = new Set([files[0].id]);
render();
