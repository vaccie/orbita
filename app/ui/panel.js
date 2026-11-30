// Pannello di Orbita: home, azioni, rinomina, note, versioni, confronto, ricette, impostazioni.
const main = document.getElementById('main');
let ST = null;           // stato dal processo principale
let current = 'home';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const base = (p) => String(p).split(/[\\/]/).pop();
const dir = (p) => String(p).split(/[\\/]/).slice(0, -1).join('\\');
const fileUrl = (p) => 'file:///' + encodeURI(p.replace(/\\/g, '/')).replace(/#/g, '%23').replace(/\?/g, '%3F');
const fmtSize = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const fmtTime = (t) => new Date(t).toLocaleString('it-IT', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDay = (t) => new Date(t).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'long' });
const act = (id) => ST.catalog.find((a) => a.id === id);
const TYPE_LABEL = { image: 'Immagini', pdf: 'PDF', sheet: 'Excel/CSV', doc: 'Word/PowerPoint', text: 'Testo', other: 'Altri file', folder: 'Cartelle' };

async function refresh() {
  ST = await orbita.invoke('state');
  document.getElementById('ver').textContent = 'versione ' + ST.version;
  document.getElementById('modeLabel').textContent = ST.settings.triggerMode === 'hold' ? 'Tieni premuto Shift' : 'Doppio Shift';
}

function setNav(v) {
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.view === v));
}
document.querySelectorAll('#nav button').forEach((b) => {
  b.innerHTML = b.innerHTML.replace(/<i data-icon="(\w+)"><\/i>/, (_, n) => `<i>${icon(n, 18)}</i>`);
  b.onclick = () => show(b.dataset.view);
});

async function show(view, payload) {
  await refresh();
  current = view;
  setNav(['home', 'recipes', 'notes', 'history', 'settings'].includes(view) ? view : null);
  main.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'view';
  main.appendChild(el);
  main.scrollTop = 0;
  await (VIEWS[view] || VIEWS.home)(el, payload || {});
}

orbita.on('panel:show', ({ view, payload }) => show(view, payload));

const backBtn = (to = 'home', label = 'Indietro') => `<button class="back" data-back="${to}">${icon('up', 16)} ${label}</button>`;
function wireBack(el) { el.querySelectorAll('[data-back]').forEach((b) => (b.onclick = () => show(b.dataset.back))); }

function actCard(a) {
  return `<button class="act" data-act="${a.id}"><div class="ic">${icon(a.icon, 20)}</div><div><b>${esc(a.label)}</b>${a.hint ? `<small>${esc(a.hint)}</small>` : ''}</div></button>`;
}

// =============================================================== VIEWS
const VIEWS = {
  // ------------------------------------------------------------- HOME
  async home(el) {
    const s = ST.settings;
    const hold = s.triggerMode === 'hold';
    const uses = Object.values(ST.usage).reduce((t, c) => t + Object.values(c).reduce((a, r) => a + r.n, 0), 0);
    const due = Object.values(ST.notes).filter((n) => n.due).length;
    el.innerHTML = `
      <section class="card intro">
        <div>
          <h1>Orbita è attivo</h1>
          <p class="sub">Seleziona uno o più file in Esplora risorse e ${hold ? '<kbd>tieni premuto Shift</kbd>' : 'premi <kbd>Shift</kbd> due volte'}. Intorno al mouse compare un menu circolare con le azioni per quel tipo di file. Muovi il mouse verso un'azione e ${hold ? 'rilascia Shift' : 'clicca'}.</p>
          <div class="seg" id="mode">
            <button data-m="hold" class="${hold ? 'on' : ''}">Tieni premuto Shift</button>
            <button data-m="double" class="${hold ? '' : 'on'}">Doppio Shift</button>
          </div>
        </div>
        ${diagram()}
      </section>

      <h2>In breve</h2>
      <div class="steps">
        <div class="card"><b><span class="n">1</span>Seleziona</b><p>Uno o più file, in una cartella o sul desktop.</p></div>
        <div class="card"><b><span class="n">2</span>${hold ? 'Tieni premuto Shift' : 'Shift, Shift'}</b><p>Le azioni cambiano in base al file: PDF, immagini, Excel, Word…</p></div>
        <div class="card"><b><span class="n">3</span>Scegli</b><p>Ogni azione ha sempre la stessa direzione: con l'abitudine non serve più guardare.</p></div>
      </div>

      <h2>Prova senza Esplora risorse</h2>
      <div class="drop" id="drop">${icon('file', 22)}<p>Trascina qui dei file, o clicca per sceglierli</p></div>
      <div id="tryOut"></div>

      <h2>Riepilogo</h2>
      <div class="grid g3">
        <div class="card stat"><b>${uses}</b><small>azioni eseguite</small></div>
        <div class="card stat"><b>${ST.watched.length}</b><small>file sorvegliati</small></div>
        <div class="card stat"><b>${due}</b><small>scadenze</small></div>
      </div>`;
    el.querySelectorAll('#mode button').forEach((b) => (b.onclick = async () => { await orbita.invoke('settings:set', { triggerMode: b.dataset.m }); show('home'); }));
    const drop = el.querySelector('#drop');
    const tryFiles = async (files) => {
      if (!files.length) return;
      const m = await orbita.invoke('menu:preview', files);
      el.querySelector('#tryOut').innerHTML = `<p class="sub" style="margin:14px 0 8px">${files.length === 1 ? esc(base(files[0])) : files.length + ' file'}: ${m.all.length} azioni disponibili</p><div class="grid g4">${m.all.map(actCard).join('')}</div>`;
      wireActs(el.querySelector('#tryOut'), files);
    };
    drop.onclick = async () => tryFiles(await orbita.invoke('pick:files'));
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = () => drop.classList.remove('over');
    drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); tryFiles([...e.dataTransfer.files].map((f) => orbita.pathOf(f))); };
  },

  // ------------------------------------------------------------- TUTTE LE AZIONI
  async actions(el, { files, items }) {
    el.innerHTML = `${backBtn()}<h1>Tutte le azioni</h1><p class="sub">${files.length === 1 ? esc(base(files[0])) : files.length + ' file selezionati'}</p><div class="grid g4">${items.map(actCard).join('')}</div>`;
    wireBack(el);
    wireActs(el, files);
  },

  // ------------------------------------------------------------- RINOMINA SMART
  async rename(el, { proposals, template }) {
    let props = proposals;
    const TOKENS = ['tipo', 'mittente', 'data', 'anno', 'mese', 'numero', 'nome'];
    el.innerHTML = `
      <h1>Rinomina in base al contenuto</h1>
      <p class="sub">Nomi proposti leggendo il testo dei documenti. Puoi correggerli prima di confermare.</p>
      <div class="card" style="margin-bottom:14px">
        <label class="f">Modello del nome <small>clicca un elemento per aggiungerlo</small>
          <input type="text" id="tpl" value="${esc(template)}">
        </label>
        <div class="row" style="margin-top:10px">${TOKENS.map((t) => `<button class="chip tok" data-tok="${t}">{${t}}</button>`).join('')}</div>
      </div>
      <div class="list" id="rows"></div>
      <div class="row" style="margin-top:18px"><span class="spacer"></span><button class="btn" data-back="home">Annulla</button><button class="btn primary" id="apply">${icon('check', 18, 2.2)} Rinomina ${props.length} file</button></div>`;
    wireBack(el);
    const drawRows = () => {
      el.querySelector('#rows').innerHTML = props.map((p, i) => {
        const inf = p.info;
        const chips = [
          inf.tipo ? `<span class="chip on">${esc(inf.tipo)}</span>` : '<span class="chip warn">tipo non trovato</span>',
          inf.mittente ? `<span class="chip on">${esc(inf.mittente)}</span>` : '<span class="chip warn">mittente non trovato</span>',
          inf.date ? `<span class="chip ${inf.dateFromText ? 'on' : ''}">${new Date(inf.date).toLocaleDateString('it-IT')}${inf.dateFromText ? '' : ' (data del file)'}</span>` : '',
          inf.numero ? `<span class="chip on">n. ${esc(inf.numero)}</span>` : '',
        ].join('');
        return `<div class="rename-row" style="animation-delay:${i * 40}ms">
          <div class="old" title="${esc(p.path)}">${esc(p.oldName + p.ext)}</div>
          <div style="color:var(--accent)">${icon('convert', 18)}</div>
          <div class="newname"><input type="text" data-i="${i}" value="${esc(p.newName)}"><span>${esc(p.ext)}</span></div>
          <div class="chips">${chips}</div></div>`;
      }).join('');
      el.querySelectorAll('#rows input').forEach((inp) => (inp.oninput = () => (props[inp.dataset.i].newName = inp.value)));
    };
    drawRows();
    const tpl = el.querySelector('#tpl');
    let t;
    const rebuild = () => { clearTimeout(t); t = setTimeout(async () => { props = await orbita.invoke('rename:build', { proposals: props, template: tpl.value }); drawRows(); }, 200); };
    tpl.oninput = rebuild;
    el.querySelectorAll('[data-tok]').forEach((b) => (b.onclick = () => { tpl.value += (tpl.value && !tpl.value.endsWith('_') ? '_' : '') + `{${b.dataset.tok}}`; rebuild(); }));
    el.querySelector('#apply').onclick = async () => {
      await orbita.invoke('settings:set', { renameTemplate: tpl.value });
      const res = await orbita.invoke('rename:apply', props.map((p) => ({ path: p.path, newName: p.newName })));
      const errs = res.filter((r) => r.error);
      el.innerHTML = `<div class="empty"><div class="big">${icon('check', 30, 2.4)}</div><h1>${res.length - errs.length} file rinominati</h1>${errs.length ? `<p class="sub" style="margin:auto">${errs.length} errori: ${esc(errs.map((e) => base(e.path) + ' — ' + e.error).join(', '))}</p>` : ''}<div class="row" style="justify-content:center;margin-top:16px">${res[0] && res[0].dest ? `<button class="btn primary" id="rv">Mostra nella cartella</button>` : ''}</div></div>`;
      const rv = el.querySelector('#rv');
      if (rv) rv.onclick = () => orbita.invoke('reveal', res[0].dest);
    };
  },

  // ------------------------------------------------------------- UNISCI PDF: ANTEPRIMA E ORDINE
  async merge(el, { items, name }) {
    let list = [...items];
    const thumbs = {};
    el.innerHTML = `
      <h1>Unisci PDF</h1>
      <p class="sub">Trascina i file per cambiare l'ordine. Il primo della lista sarà all'inizio del documento.</p>
      <div class="row" style="margin-bottom:12px">
        <span style="color:var(--muted);font-size:13px">Ordina:</span>
        <div class="seg"><button data-sort="name">Nome</button><button data-sort="date">Data</button><button data-sort="rev">Inverti</button></div>
      </div>
      <div class="list merge-list" id="ml"></div>
      <div class="card" style="margin-top:14px">
        <label class="f">Nome del file
          <div class="newname" style="display:flex;align-items:center;gap:6px"><input type="text" id="mname" value="${esc(name)}"><span style="color:var(--muted)">.pdf</span></div>
        </label>
      </div>
      <div class="row" style="margin-top:16px"><span id="mtot" style="color:var(--muted)"></span><span class="spacer"></span>
        <button class="btn" data-back="home">Annulla</button>
        <button class="btn primary" id="mgo">${icon('merge', 16)} Unisci</button></div>`;
    wireBack(el);
    const ml = el.querySelector('#ml');
    let dragFrom = null;

    const draw = () => {
      const totalPages = list.reduce((t, it) => t + (it.pages || 0), 0);
      el.querySelector('#mtot').textContent = `${list.length} file · ${totalPages} pagine in tutto`;
      el.querySelector('#mgo').disabled = list.length < 2;
      ml.innerHTML = list.map((it, i) => `
        <div class="li merge-row" draggable="true" data-i="${i}">
          <span class="grip" title="Trascina">⋮⋮</span>
          <span class="pos">${i + 1}</span>
          <div class="thumb" data-thumb="${i}">${thumbs[it.path] ? `<img src="${thumbs[it.path]}" alt="">` : icon(it.cat === 'image' ? 'image' : 'pdf', 18)}</div>
          <div class="grow"><b title="${esc(it.path)}">${esc(it.name)}</b><small>${it.pages == null ? 'pagine: ?' : it.pages === 1 ? '1 pagina' : it.pages + ' pagine'} · ${fmtSize(it.size)} · ${new Date(it.mtime).toLocaleDateString('it-IT')}</small></div>
          <button class="icon-btn" data-up="${i}" title="Su" ${i === 0 ? 'disabled' : ''}>${icon('up', 15)}</button>
          <button class="icon-btn" data-down="${i}" title="Giù" ${i === list.length - 1 ? 'disabled' : ''}>${icon('down', 15)}</button>
          <button class="icon-btn" data-rm="${i}" title="Togli dalla lista">${icon('x', 15)}</button>
        </div>`).join('');
      ml.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => move(+b.dataset.up, +b.dataset.up - 1)));
      ml.querySelectorAll('[data-down]').forEach((b) => (b.onclick = () => move(+b.dataset.down, +b.dataset.down + 1)));
      ml.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { list.splice(+b.dataset.rm, 1); draw(); }));
      ml.querySelectorAll('.merge-row').forEach((row) => {
        row.ondragstart = (e) => { dragFrom = +row.dataset.i; row.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; };
        row.ondragend = () => { row.classList.remove('dragging'); ml.querySelectorAll('.over').forEach((r) => r.classList.remove('over')); };
        row.ondragover = (e) => { e.preventDefault(); row.classList.add('over'); };
        row.ondragleave = () => row.classList.remove('over');
        row.ondrop = (e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, +row.dataset.i); dragFrom = null; };
      });
    };
    const move = (from, to) => {
      if (to < 0 || to >= list.length || from === to) return;
      const [it] = list.splice(from, 1);
      list.splice(to, 0, it);
      draw();
    };
    el.querySelectorAll('[data-sort]').forEach((b) => (b.onclick = () => {
      const k = b.dataset.sort;
      if (k === 'name') list.sort((a, c) => a.name.localeCompare(c.name, 'it', { numeric: true }));
      if (k === 'date') list.sort((a, c) => a.mtime - c.mtime);
      if (k === 'rev') list.reverse();
      draw();
    }));
    el.querySelector('#mgo').onclick = async () => {
      const btn = el.querySelector('#mgo');
      btn.disabled = true;
      btn.textContent = 'Unisco…';
      const res = await orbita.invoke('merge:apply', { files: list.map((it) => it.path), name: el.querySelector('#mname').value });
      if (res.error) { btn.disabled = false; btn.innerHTML = `${icon('merge', 16)} Unisci`; return; }
      el.innerHTML = `<div class="empty"><div class="big">${icon('check', 28, 2.2)}</div><b>${esc(res.message)}</b>
        <div class="row" style="justify-content:center;margin-top:14px"><button class="btn" id="mo">Apri</button><button class="btn primary" id="mr">Mostra nella cartella</button></div></div>`;
      el.querySelector('#mo').onclick = () => orbita.invoke('open', res.outputs[0]);
      el.querySelector('#mr').onclick = () => orbita.invoke('reveal', res.outputs[0]);
    };
    draw();

    // anteprime della prima pagina, caricate una alla volta
    for (const it of items) {
      thumbs[it.path] = it.cat === 'image' ? fileUrl(it.path) : await orbita.invoke('merge:thumb', it.path);
      const i = list.indexOf(it);
      const slot = ml.querySelector(`[data-thumb="${i}"]`);
      if (slot && thumbs[it.path]) slot.innerHTML = `<img src="${thumbs[it.path]}" alt="">`;
    }
  },

  // ------------------------------------------------------------- NOTA SU FILE
  async note(el, { path, note }) {
    el.innerHTML = `${backBtn('notes', 'Tutte le note')}
      <h1>Nota sul file</h1><p class="sub ellipsis" title="${esc(path)}">${icon('file', 15)} ${esc(base(path))}</p>
      <div class="card grid" style="max-width:640px">
        <label class="f">Nota <small>la vedrai ogni volta che apri il cerchio su questo file</small><textarea id="txt" placeholder="Es. da firmare entro venerdì, chiedere a Marco">${esc(note?.text || '')}</textarea></label>
        <label class="f" style="max-width:260px">Scadenza <small>ti avviso con una notifica quel giorno</small><input type="date" id="due" value="${note?.due ? esc(note.due.slice(0, 10)) : ''}"></label>
        <div class="row"><button class="btn primary" id="save">${icon('check', 18, 2.2)} Salva</button>${note ? `<button class="btn danger" id="del">${icon('trash', 16)} Elimina</button>` : ''}</div>
      </div>`;
    wireBack(el);
    el.querySelector('#txt').focus();
    el.querySelector('#save').onclick = async () => { await orbita.invoke('note:save', { path, text: el.querySelector('#txt').value.trim(), due: el.querySelector('#due').value || null }); show('notes'); };
    const del = el.querySelector('#del');
    if (del) del.onclick = async () => { await orbita.invoke('note:save', { path, text: '', due: null }); show('notes'); };
  },

  // ------------------------------------------------------------- TUTTE LE NOTE
  async notes(el) {
    const list = Object.entries(ST.notes).map(([p, n]) => ({ p, ...n })).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'));
    const today = new Date(new Date().toDateString());
    el.innerHTML = `<h1>Note e scadenze</h1><p class="sub">Attacca una nota a qualsiasi file dal cerchio (azione <b>Nota / scadenza</b>). Le scadenze arrivano come notifica di Windows.</p>
      ${list.length ? `<div class="list">${list.map((n, i) => {
        const late = n.due && new Date(n.due) < today;
        return `<div class="li" style="animation-delay:${i * 30}ms"><div class="ic" style="background:rgba(250,204,21,.15);color:#fde047">${icon('note', 18)}</div>
          <div class="grow"><b>${esc(base(n.p))}</b><small class="ellipsis">${esc(n.text || '—')}</small></div>
          ${n.due ? `<span class="chip ${late ? 'warn' : 'on'}">${icon('bell', 12)} ${fmtDay(n.due)}</span>` : ''}
          <button class="icon-btn" title="Modifica" data-edit="${esc(n.p)}">${icon('note', 16)}</button>
          <button class="icon-btn" title="Mostra nella cartella" data-rv="${esc(n.p)}">${icon('open', 16)}</button></div>`;
      }).join('')}</div>` : `<div class="empty"><div class="big">${icon('note', 30)}</div><b>Nessuna nota</b><p>Seleziona un file, apri il cerchio e scegli «Nota / scadenza».</p></div>`}`;
    el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => show('note', { path: b.dataset.edit, note: ST.notes[b.dataset.edit] })));
    el.querySelectorAll('[data-rv]').forEach((b) => (b.onclick = () => orbita.invoke('reveal', b.dataset.rv)));
  },

  // ------------------------------------------------------------- VERSIONI DI UN FILE
  async versions(el, { path }) {
    const draw = async () => {
      const list = await orbita.invoke('versions:list', path);
      await refresh();
      const watched = ST.watched.includes(path);
      el.innerHTML = `${backBtn('history', 'Tutti i file')}
        <h1>Versioni</h1><p class="sub ellipsis" title="${esc(path)}">${icon('file', 15)} ${esc(base(path))}</p>
        <div class="row" style="margin-bottom:16px">
          <button class="btn primary" id="snap">${icon('plus', 18, 2.2)} Salva versione adesso</button>
          <button class="btn" id="watch">${icon('eye', 18)} ${watched ? 'Smetti di sorvegliare' : 'Salva a ogni modifica'}</button>
          ${watched ? '<span class="chip ok">sorvegliato</span>' : ''}
        </div>
        ${list.length ? `<div class="list">${list.map((v, i) => `<div class="li" style="animation-delay:${i * 30}ms">
          <div class="ic">${icon('history', 18)}</div>
          <div class="grow"><b>${fmtTime(v.time)}</b><small>${fmtSize(v.size)} · ${esc(v.reason)}</small></div>
          <button class="btn sm" data-open="${i}">${icon('open', 14)} Apri</button>
          <button class="btn sm" data-restore="${v.id}">${icon('rotate', 14)} Ripristina</button></div>`).join('')}</div>`
          : `<div class="empty"><div class="big">${icon('history', 30)}</div><b>Ancora nessuna versione</b><p>Salva una versione ora, oppure attiva la sorveglianza: Orbita farà una copia a ogni salvataggio.</p></div>`}`;
      wireBack(el);
      el.querySelector('#snap').onclick = async () => { await orbita.invoke('versions:snapshot', path); draw(); };
      el.querySelector('#watch').onclick = async () => {
        if (watched) await orbita.invoke('watch:remove', path);
        else await orbita.invoke('action:run', { id: 'watch', files: [path] });
        draw();
      };
      el.querySelectorAll('[data-open]').forEach((b) => (b.onclick = () => { const v = list[+b.dataset.open]; orbita.invoke('versions:open', { full: v.full, name: base(path) }); }));
      el.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = async () => {
        if (!confirm('Ripristinare questa versione? La versione attuale viene salvata prima, quindi potrai tornare indietro.')) return;
        await orbita.invoke('versions:restore', { path, id: b.dataset.restore });
        draw();
      }));
    };
    await draw();
  },

  // ------------------------------------------------------------- TUTTE LE VERSIONI
  async history(el) {
    const tracked = ST.tracked;
    el.innerHTML = `<h1>Versioni dei file</h1><p class="sub">Copie dei file salvate in locale, a mano o a ogni modifica. Prima di cambiare un file (es. ruotare un PDF) Orbita ne salva sempre una copia.</p>
      ${ST.watched.length ? `<h2>Sorvegliati</h2><div class="list">${ST.watched.map((p) => `<div class="li"><div class="ic" style="background:rgba(16,185,129,.15);color:#6ee7b7">${icon('eye', 18)}</div><div class="grow"><b>${esc(base(p))}</b><small class="ellipsis">${esc(dir(p))}</small></div><button class="btn sm" data-v="${esc(p)}">Versioni</button><button class="icon-btn" title="Smetti" data-unw="${esc(p)}">${icon('x', 16)}</button></div>`).join('')}</div>` : ''}
      <h2>Con versioni salvate</h2>
      ${tracked.length ? `<div class="list">${tracked.map((t, i) => `<div class="li" style="animation-delay:${i * 30}ms"><div class="ic">${icon('history', 18)}</div><div class="grow"><b>${esc(base(t.path))}</b><small>${t.count} versioni · ultima ${fmtTime(t.last)}</small></div><button class="btn sm" data-v="${esc(t.path)}">Apri</button></div>`).join('')}</div>`
        : `<div class="empty"><div class="big">${icon('history', 30)}</div><b>Nessuna versione ancora</b><p>Dal cerchio scegli «Versioni» o «Tieni d'occhio» su un file importante.</p></div>`}`;
    el.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => show('versions', { path: b.dataset.v })));
    el.querySelectorAll('[data-unw]').forEach((b) => (b.onclick = async () => { await orbita.invoke('watch:remove', b.dataset.unw); show('history'); }));
  },

  // ------------------------------------------------------------- CONFRONTO
  async compare(el, { kind, a, b, parts }) {
    if (kind === 'image') {
      el.innerHTML = `${backBtn()}<h1>Confronto immagini</h1><p class="sub">Trascina il cursore: a sinistra <b>${esc(base(a))}</b>, a destra <b>${esc(base(b))}</b>.</p>
        <div class="slider" id="sl" style="--p:50%"><img src="${fileUrl(b)}"><div class="top"><img src="${fileUrl(a)}"></div><div class="handle"></div></div>`;
      const sl = el.querySelector('#sl');
      const move = (e) => { const r = sl.getBoundingClientRect(); sl.style.setProperty('--p', Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)) + '%'); };
      sl.onpointerdown = (e) => { sl.setPointerCapture(e.pointerId); move(e); sl.onpointermove = move; };
      sl.onpointerup = () => (sl.onpointermove = null);
    } else {
      const add = parts.filter((p) => p.add).reduce((n, p) => n + p.v.split('\n').filter(Boolean).length, 0);
      const del = parts.filter((p) => p.del).reduce((n, p) => n + p.v.split('\n').filter(Boolean).length, 0);
      const html = parts.map((p) => {
        const cls = p.add ? 'add' : p.del ? 'del' : 'same';
        let v = p.v;
        if (cls === 'same') { const L = v.split('\n'); if (L.length > 8) v = [...L.slice(0, 3), `   … ${L.length - 6} righe uguali …`, ...L.slice(-3)].join('\n'); }
        return `<span class="${cls}">${esc(v)}</span>`;
      }).join('');
      el.innerHTML = `${backBtn()}<h1>Differenze</h1>
        <div class="row" style="margin-bottom:14px"><span class="chip del warn">− ${esc(base(a))}</span><span class="chip ok">+ ${esc(base(b))}</span><span class="spacer"></span><span class="chip ok">+${add} righe</span><span class="chip warn">−${del} righe</span></div>
        ${add + del ? `<div class="diff">${html}</div>` : `<div class="empty"><div class="big">${icon('check', 30, 2.4)}</div><b>I file hanno lo stesso contenuto</b></div>`}`;
    }
    wireBack(el);
  },

  // ------------------------------------------------------------- RICETTE
  async recipes(el) {
    const R = ST.settings.recipes || [];
    el.innerHTML = `<div class="row"><div><h1>Ricette</h1><p class="sub">Una sequenza di azioni che compare nel menu come una voce sola. Esempio: riduci le foto, crea uno ZIP, copialo per inviarlo.</p></div><span class="spacer"></span><button class="btn primary" id="new">${icon('plus', 18, 2.2)} Nuova ricetta</button></div>
      ${R.length ? `<div class="list">${R.map((r, i) => `<div class="li" style="animation-delay:${i * 30}ms"><div class="ic" style="background:hsl(290 80% 55% / .16);color:hsl(290 95% 78%)">${icon(r.icon || 'steps', 18)}</div>
        <div class="grow"><b>${esc(r.name)}</b><div class="flow">${r.steps.map((s) => `<span class="chip">${esc(act(s.action)?.label || s.action)}</span>`).join(icon('convert', 12))}</div></div>
        <span class="chip">${(r.types?.length ? r.types : ['*']).map((t) => TYPE_LABEL[t] || 'Tutti').join(', ')}</span>
        <button class="btn sm" data-edit="${i}">Modifica</button></div>`).join('')}</div>`
        : `<div class="empty"><div class="big">${icon('steps', 30)}</div><b>Nessuna ricetta</b></div>`}`;
    el.querySelector('#new').onclick = () => show('recipe', { index: -1 });
    el.querySelectorAll('[data-edit]').forEach((b) => (b.onclick = () => show('recipe', { index: +b.dataset.edit })));
  },

  async recipe(el, { index }) {
    const all = ST.settings.recipes || [];
    const r = index >= 0 ? structuredClone(all[index]) : { id: 'r' + Date.now().toString(36), name: '', types: [], icon: 'steps', steps: [{ action: 'img-email' }] };
    const pipes = ST.catalog.filter((a) => a.pipe && !a.recipe);
    const draw = () => {
      el.innerHTML = `${backBtn('recipes', 'Ricette')}
        <h1>${index >= 0 ? 'Modifica ricetta' : 'Nuova ricetta'}</h1><p class="sub">Il risultato di ogni passo passa al successivo.</p>
        <div class="card grid" style="gap:16px">
          <label class="f">Nome <input type="text" id="nm" value="${esc(r.name)}" placeholder="Es. Fatture del mese"></label>
          <div class="f"><b style="font-size:13px">Compare per</b><div class="row">${Object.entries(TYPE_LABEL).map(([k, v]) => `<button class="chip tok ${r.types.includes(k) ? 'on' : ''}" data-type="${k}">${v}</button>`).join('')}<small style="color:var(--muted)">${r.types.length ? '' : '(nessuno = tutti i file)'}</small></div></div>
          <div class="f"><b style="font-size:13px">Passi</b>
            <div class="steps-edit">${r.steps.map((s, i) => `<div class="stp"><span class="n">${i + 1}</span>
              <select data-step="${i}">${pipes.map((a) => `<option value="${a.id}" ${a.id === s.action ? 'selected' : ''}>${esc(a.label)}</option>`).join('')}</select>
              ${s.action === 'move' ? `<button class="btn sm" data-folder="${i}">${icon('folder', 14)} ${esc(s.params?.folder ? base(s.params.folder) : 'Scegli cartella…')}</button>` : ''}
              <button class="icon-btn" data-up="${i}" title="Su">${icon('up', 15)}</button>
              <button class="icon-btn" data-rm="${i}" title="Rimuovi">${icon('trash', 15)}</button></div>`).join('')}</div>
            <div><button class="btn sm" id="add" style="margin-top:6px">${icon('plus', 14, 2.2)} Aggiungi passo</button></div>
          </div>
          <div class="row"><button class="btn primary" id="save">${icon('check', 18, 2.2)} Salva ricetta</button>${index >= 0 ? `<button class="btn danger" id="del">${icon('trash', 16)} Elimina</button>` : ''}</div>
        </div>`;
      wireBack(el);
      el.querySelector('#nm').oninput = (e) => (r.name = e.target.value);
      el.querySelectorAll('[data-type]').forEach((b) => (b.onclick = () => { const t = b.dataset.type; r.types = r.types.includes(t) ? r.types.filter((x) => x !== t) : [...r.types, t]; draw(); }));
      el.querySelectorAll('[data-step]').forEach((s) => (s.onchange = () => { r.steps[+s.dataset.step] = { action: s.value }; draw(); }));
      el.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [r.steps[i - 1], r.steps[i]] = [r.steps[i], r.steps[i - 1]]; draw(); } }));
      el.querySelectorAll('[data-rm]').forEach((b) => (b.onclick = () => { r.steps.splice(+b.dataset.rm, 1); draw(); }));
      el.querySelectorAll('[data-folder]').forEach((b) => (b.onclick = async () => { const f = await orbita.invoke('pick:folder'); if (f) { r.steps[+b.dataset.folder].params = { folder: f }; draw(); } }));
      el.querySelector('#add').onclick = () => { r.steps.push({ action: 'zip' }); draw(); };
      el.querySelector('#save').onclick = async () => {
        if (!r.name.trim()) { el.querySelector('#nm').focus(); return; }
        if (!r.steps.length) return;
        const list = [...all];
        if (index >= 0) list[index] = r; else list.push(r);
        await orbita.invoke('settings:set', { recipes: list });
        show('recipes');
      };
      const del = el.querySelector('#del');
      if (del) del.onclick = async () => { if (confirm('Eliminare la ricetta?')) { await orbita.invoke('settings:set', { recipes: all.filter((_, i) => i !== index) }); show('recipes'); } };
    };
    draw();
  },

  // ------------------------------------------------------------- IMPOSTAZIONI
  async settings(el) {
    const s = ST.settings;
    const sw = (k, on) => `<label class="switch"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><span></span></label>`;
    el.innerHTML = `<h1>Impostazioni</h1><p class="sub">Le impostazioni sono salvate sul PC.</p>
      <h2>Attivazione</h2>
      <div class="card" style="padding:0">
        <div class="set"><div class="grow"><b>Come apri il cerchio</b><small>Con «Tieni premuto» scegli un'azione senza cliccare: Shift, movimento, rilascio.</small></div>
          <div class="seg" id="mode"><button data-m="hold" class="${s.triggerMode === 'hold' ? 'on' : ''}">Tieni premuto Shift</button><button data-m="double" class="${s.triggerMode === 'double' ? 'on' : ''}">Doppio Shift</button></div></div>
        <div class="set"><div class="grow"><b>Ritardo</b><small>Quanto tenere premuto Shift prima che compaia il cerchio: <b id="dv">${s.holdDelay} ms</b></small></div><input type="range" min="180" max="700" step="20" value="${s.holdDelay}" id="delay"></div>
        <div class="set"><div class="grow"><b>Voce nel menu del tasto destro</b><small>Aggiunge «Apri con Orbita». Su Windows 11 è in «Mostra altre opzioni».</small></div>${sw('contextMenu', s.contextMenu)}</div>
        <div class="set"><div class="grow"><b>Avvisami quando esce una nuova versione</b><small>Controlla su GitHub all'avvio e ogni 6 ore. Non invia nessun dato.</small></div>${sw('autoUpdate', s.autoUpdate !== false)}<button class="btn sm" id="chk">Controlla ora</button></div>
        <div class="set"><div class="grow"><b>Avvia con Windows</b><small>Orbita parte in background, con l'icona vicino all'orologio.</small></div>${sw('openAtLogin', s.openAtLogin)}</div>
      </div>
      <h2>Ordine delle azioni</h2>
      <div class="card" style="padding:0">
        <div class="set"><div class="grow"><b>Metti prima le azioni che uso di più</b><small>Tiene conto anche del giorno della settimana. L'ordine cambia al massimo una volta al giorno, così le posizioni restano prevedibili.</small></div>${sw('smartOrder', s.smartOrder)}</div>
        <div class="set"><div class="grow"><b>Ripristina l'ordine predefinito</b></div><button class="btn sm" id="reset">Azzera</button></div>
      </div>
      <h2>Rinomina in base al contenuto</h2>
      <div class="card grid" style="gap:14px">
        <label class="f">Modello <small>{tipo} {mittente} {data} {anno} {mese} {numero} {nome}</small><input type="text" data-t="renameTemplate" value="${esc(s.renameTemplate)}"></label>
        <label class="f">Formato data<select data-t="dateFormat">${['YYYY-MM-DD', 'DD-MM-YYYY', 'YYYY-MM', 'MMMM YYYY', 'YYYY_MM_DD'].map((f) => `<option ${f === s.dateFormat ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
        <label class="f">Mittenti che conosci <small>uno per riga: vengono riconosciuti per primi (fornitori, clienti…)</small><textarea data-t="knownSenders" style="min-height:90px">${esc(s.knownSenders.join('\n'))}</textarea></label>
      </div>
      <h2>File</h2>
      <div class="card" style="padding:0">
        <div class="set"><div class="grow"><b>«Pronta per email»: lato massimo</b><small>Pixel del lato più lungo</small></div><input type="number" data-n="imageMaxSide" value="${s.imageMaxSide}" style="width:110px"></div>
        <div class="set"><div class="grow"><b>Qualità JPG</b><small>${Math.round(s.imageQuality * 100)}%</small></div><input type="range" min="0.5" max="0.95" step="0.05" value="${s.imageQuality}" data-r="imageQuality"></div>
        <div class="set"><div class="grow"><b>Versioni da tenere per file</b></div><input type="number" data-n="maxVersions" value="${s.maxVersions}" style="width:110px"></div>
        <div class="set"><div class="grow"><b>Lingue OCR</b><small>es. ita+eng · il dizionario si scarica gratis la prima volta</small></div><input type="text" data-t="ocrLanguages" value="${esc(s.ocrLanguages)}" style="width:140px"></div>
      </div>
      <p class="sub" style="margin-top:30px">Orbita ${esc(ST.version)}. Gratuito, funziona offline.</p>`;
    const set = (patch) => orbita.invoke('settings:set', patch).then(refresh);
    el.querySelectorAll('#mode button').forEach((b) => (b.onclick = async () => { await set({ triggerMode: b.dataset.m }); show('settings'); }));
    const d = el.querySelector('#delay');
    d.oninput = () => (el.querySelector('#dv').textContent = d.value + ' ms');
    d.onchange = () => set({ holdDelay: +d.value });
    el.querySelectorAll('[data-k]').forEach((c) => (c.onchange = () => set({ [c.dataset.k]: c.checked })));
    el.querySelectorAll('[data-t]').forEach((c) => (c.onchange = () => set({ [c.dataset.t]: c.dataset.t === 'knownSenders' ? c.value.split('\n').map((x) => x.trim()).filter(Boolean) : c.value })));
    el.querySelectorAll('[data-n]').forEach((c) => (c.onchange = () => set({ [c.dataset.n]: Math.max(1, +c.value || 1) })));
    el.querySelectorAll('[data-r]').forEach((c) => (c.onchange = () => { set({ [c.dataset.r]: +c.value }); c.previousElementSibling.querySelector('small').textContent = Math.round(c.value * 100) + '%'; }));
    el.querySelector('#chk').onclick = async (e) => {
      e.target.textContent = 'Controllo…';
      const r = await orbita.invoke('update:check');
      e.target.textContent = r && r.available ? `Disponibile la ${r.version}` : r && r.error ? 'Errore di rete' : 'Già aggiornato';
    };
    el.querySelector('#reset').onclick = async () => { await orbita.invoke('settings:reset-learning'); el.querySelector('#reset').textContent = 'Fatto ✓'; };
  },
};

// Schema statico del menu circolare (home)
function diagram() {
  const n = 8, R0 = 30, R1 = 92, labels = ['Unisci', 'Comprimi', 'Testo', 'Dividi', 'Immagini', 'Ruota', 'Invia', 'Altro'];
  let out = '';
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i + 0.5) * (Math.PI * 2 / n);
    out += `<line x1="${(R0 * Math.cos(a)).toFixed(1)}" y1="${(R0 * Math.sin(a)).toFixed(1)}" x2="${(R1 * Math.cos(a)).toFixed(1)}" y2="${(R1 * Math.sin(a)).toFixed(1)}" stroke="var(--line-2)"/>`;
    const c = -Math.PI / 2 + i * (Math.PI * 2 / n);
    const hot = i === 2;
    out += `<text x="${(62 * Math.cos(c)).toFixed(1)}" y="${(62 * Math.sin(c) + 3.5).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="${hot ? 'var(--accent)' : 'var(--muted)'}" font-weight="${hot ? 700 : 400}">${labels[i]}</text>`;
  }
  return `<svg class="diagram" viewBox="-100 -100 200 200" aria-hidden="true">
    <circle r="${R1}" fill="var(--surface-2)" stroke="var(--line-2)"/>${out}
    <circle r="${R0}" fill="var(--surface)" stroke="var(--line-2)"/>
    <text y="3.5" text-anchor="middle" font-size="10" fill="var(--text)">PDF</text>
  </svg>`;
}

function wireActs(el, files) {
  el.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => orbita.invoke('action:run', { id: b.dataset.act, files })));
}

refresh();
