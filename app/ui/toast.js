  const t = document.getElementById('t');
  const COLORS = { progress: '#e5531a', done: '#4caf6e', error: '#e5484d', update: '#e5531a' };
  orbita.on('toast', (m) => {
    t.style.setProperty('--c', COLORS[m.state]);
    document.getElementById('ic').innerHTML = m.state === 'progress' ? '<div class="spin"></div>' : icon({ done: 'check', error: 'x', update: 'down' }[m.state], 20, 2.2);
    document.getElementById('title').textContent = m.title;
    document.getElementById('body').textContent = m.body || '';
    const row = document.getElementById('row');
    row.innerHTML = '';
    if (m.reveal) {
      const b1 = document.createElement('button'); b1.textContent = 'Mostra nella cartella';
      b1.onclick = () => { orbita.invoke('reveal', m.reveal); hide(); };
      const b2 = document.createElement('button'); b2.textContent = 'Apri';
      b2.onclick = () => { orbita.invoke('open', m.reveal); hide(); };
      row.append(b1, b2);
    }
    // pulsanti personalizzati (es. aggiornamento): la risposta va al processo principale
    for (const b of m.buttons || []) {
      const el = document.createElement('button');
      el.textContent = b.label;
      if (b.primary) el.className = 'primary';
      el.onclick = () => { orbita.send('toast:button', b.id); if (b.close !== false) hide(); };
      row.append(el);
    }
    row.style.display = row.children.length ? 'flex' : 'none';
    const bar = document.getElementById('bar');
    bar.classList.remove('run'); void bar.offsetWidth;
    if (m.state !== 'progress') { bar.style.setProperty('--d', m.state === 'error' ? '9s' : '6s'); bar.classList.add('run'); }
    t.classList.add('show');
  });
  function hide() { t.classList.remove('show'); setTimeout(() => orbita.send('toast:hidden'), 250); }
  orbita.on('toast:hide', hide);
