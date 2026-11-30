// Il cerchio: si sceglie con la direzione del mouse, come nei "marking menu".
const R_ITEM = 132, R_IN = 62, R_OUT = 199, DEAD = 44;
const $ = (id) => document.getElementById(id);
const stage = $('stage'), itemsEl = $('items'), wedge = $('wedge');
const CAT_ICON = { image: 'image', pdf: 'pdf', sheet: 'table', doc: 'file', text: 'file', folder: 'folder', mixed: 'copy', other: 'file' };
const CAT_NAME = { image: 'Immagine', pdf: 'PDF', sheet: 'Tabella', doc: 'Documento', text: 'Testo', folder: 'Cartella', mixed: 'File misti', other: 'File' };

let S = { open: false, items: [], cx: 0, cy: 0, sel: -1, mode: 'click', info: null };

const step = () => (Math.PI * 2) / S.items.length;
const angleOf = (i) => -Math.PI / 2 + i * step();

function sectorPath(span) {
  const a0 = -Math.PI / 2 - span / 2 + 0.03, a1 = -Math.PI / 2 + span / 2 - 0.03;
  const r0 = R_IN + 4, r1 = R_OUT - 4;
  const p = (r, a) => `${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`;
  const large = span > Math.PI ? 1 : 0;
  return {
    fill: `M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 ${large} 1 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 ${large} 0 ${p(r0, a0)}Z`,
    edge: `M${p(r1 - 1, a0 + 0.06)} A${r1 - 1} ${r1 - 1} 0 ${large} 1 ${p(r1 - 1, a1 - 0.06)}`,
  };
}

function setCenter(title, sub, iconName) {
  $('cTitle').textContent = title;
  $('cSub').textContent = sub || '';
  $('cIcon').innerHTML = icon(iconName, 22, 1.6);
}

function showInfo() {
  const i = S.info;
  setCenter(i.name, i.count > 1 ? CAT_NAME[i.cat] : (i.watched ? 'sorvegliato' : CAT_NAME[i.cat]), CAT_ICON[i.cat] || 'file');
}

function select(idx) {
  if (idx === S.sel) return;
  const els = itemsEl.children;
  if (S.sel >= 0 && els[S.sel]) els[S.sel].classList.remove('sel');
  S.sel = idx;
  if (idx < 0) { wedge.classList.remove('on'); showInfo(); return; }
  els[idx].classList.add('sel');
  const it = S.items[idx];
  wedge.style.transform = `rotate(${(idx * 360) / S.items.length}deg)`;
  wedge.classList.add('on');
  setCenter(it.label, it.hint || '', it.icon);
}

function pointer(x, y) {
  if (!S.open || !S.items.length) return;
  const dx = x - S.cx, dy = y - S.cy;
  const d = Math.hypot(dx, dy);
  if (d < DEAD) return select(-1);
  let a = Math.atan2(dy, dx) + Math.PI / 2;
  a = (a + Math.PI * 2) % (Math.PI * 2);
  select(Math.round(a / step()) % S.items.length);
}

function choose(id) {
  if (!S.open) return;
  S.open = false;
  orbita.send('ring:choose', id);
}

orbita.on('ring:open', (d) => {
  S = { ...S, open: true, items: d.items, cx: d.center.x, cy: d.center.y, sel: -1, mode: d.mode, info: d.info };
  stage.className = '';
  stage.style.left = S.cx + 'px';
  stage.style.top = S.cy + 'px';

  $('wedgePath').setAttribute('d', sectorPath(step()).fill);
  let lines = document.getElementById('dividers');
  if (!lines) {
    lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    lines.id = 'dividers';
    lines.setAttribute('viewBox', '-210 -210 420 420');
    lines.style.cssText = 'position:absolute;left:-210px;top:-210px;width:420px;height:420px;pointer-events:none';
    stage.insertBefore(lines, itemsEl);
  }
  lines.innerHTML = d.items.map((_, i) => {
    const a = angleOf(i) + step() / 2, c = Math.cos(a), s = Math.sin(a);
    return `<line x1="${(R_IN * c).toFixed(1)}" y1="${(R_IN * s).toFixed(1)}" x2="${(R_OUT * c).toFixed(1)}" y2="${(R_OUT * s).toFixed(1)}" stroke="#343434" stroke-width="1"/>`;
  }).join('');
  wedge.classList.remove('on');

  itemsEl.innerHTML = '';
  d.items.forEach((it, i) => {
    const a = angleOf(i);
    const el = document.createElement('div');
    el.className = 'item';
    el.style.cssText = `--x:${(R_ITEM * Math.cos(a)).toFixed(1)}px;--y:${(R_ITEM * Math.sin(a)).toFixed(1)}px`;
    el.innerHTML = `<div class="ic">${icon(it.icon, 22, 1.6)}</div><span></span>`;
    el.querySelector('span').textContent = it.label;
    itemsEl.appendChild(el);
  });

  const note = $('note');
  if (d.info.note) {
    const late = d.info.note.due && new Date(d.info.note.due) < new Date(new Date().toDateString());
    note.className = 'note' + (late ? ' late' : '');
    const due = d.info.note.due ? new Date(d.info.note.due).toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : '';
    note.innerHTML = `<b>${due ? (late ? 'Scaduto il ' : 'Scade il ') + due : 'Nota'}</b>`;
    note.appendChild(document.createTextNode(d.info.note.text || ''));
    note.hidden = false;
  } else note.hidden = true;

  showInfo();
  requestAnimationFrame(() => stage.classList.add('open'));
});

orbita.on('ring:close', () => { S.open = false; stage.classList.add('closing'); stage.classList.remove('open'); });
orbita.on('ring:pointer', (p) => pointer(p.x, p.y));
// Rilascio di Shift (modalità "tieni premuto"): esegue l'azione puntata, al centro annulla
orbita.on('ring:release', () => choose(S.sel >= 0 ? S.items[S.sel].id : null));

window.addEventListener('mousemove', (e) => pointer(e.clientX, e.clientY));
window.addEventListener('mousedown', (e) => {
  if (!S.open) return;
  e.preventDefault();
  pointer(e.clientX, e.clientY);
  const d = Math.hypot(e.clientX - S.cx, e.clientY - S.cy);
  if (e.button !== 0 || d > R_OUT + 10 || S.sel < 0) return choose(null);
  choose(S.items[S.sel].id);
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
