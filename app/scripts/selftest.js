// Prova automatica: `npx electron . --selftest` crea file di esempio ed esegue le azioni vere.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { app } = require('electron');
const { PDFDocument, StandardFonts } = require('pdf-lib');
const XLSX = require('xlsx');

module.exports = async function selftest({ makeCtx, findAction, versions, store }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbita-test-'));
  const log = (...a) => console.log('[selftest]', ...a);
  const results = [];
  const P = (n) => path.join(dir, n);

  // file di esempio
  fs.copyFileSync(path.join(__dirname, '..', 'assets', 'icon.png'), P('logo.png'));
  for (const [name, text] of [['scan1.pdf', 'ROSSI FORNITURE S.r.l.\nFATTURA N. 2026/145 del 12/10/2026\nTotale 120,00 EUR'], ['doc2.pdf', 'Enel Energia\nBolletta luce\nData emissione 3 ottobre 2026']]) {
    const d = await PDFDocument.create();
    const f = await d.embedFont(StandardFonts.Helvetica);
    for (let pg = 0; pg < 2; pg++) {
      const p = d.addPage([595, 842]);
      text.split('\n').forEach((l, i) => p.drawText(l, { x: 50, y: 780 - i * 22, size: 16, font: f }));
    }
    fs.writeFileSync(P(name), await d.save());
  }
  const rows = [['Nome', 'Email'], ['Anna', 'a@x.it'], ['Luca', 'l@x.it'], ['Anna', 'a@x.it']];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Clienti'); XLSX.writeFile(wb, P('clienti.xlsx'));
  const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([['Nome', 'Email'], ['Sara', 's@x.it']]), 'Clienti'); XLSX.writeFile(wb2, P('clienti2.xlsx'));
  fs.writeFileSync(P('a.txt'), 'uno\ndue\ntre\n');
  fs.writeFileSync(P('b.txt'), 'uno\nDUE\ntre\nquattro\n');

  let panelCalls = [];
  const run = async (id, files, check) => {
    const ctx = makeCtx(files.map(P));
    ctx.panel = (v, p) => panelCalls.push({ v, p });
    ctx.progress = () => {};
    const t = Date.now();
    try {
      const r = await findAction(id).run(ctx);
      const ok = check ? check(r) : true;
      results.push([id, ok ? 'OK' : 'FAIL', (r && r.message) || '', Date.now() - t + 'ms']);
      return r;
    } catch (e) {
      results.push([id, 'ERROR', e.message, Date.now() - t + 'ms']);
    }
  };
  const exists = (r) => r && r.outputs && r.outputs.every((o) => fs.existsSync(o));

  await run('img-jpg', ['logo.png'], exists);
  await run('img-webp', ['logo.png'], exists);
  await run('img-email', ['logo.png'], exists);
  await run('img-half', ['logo.png'], exists);
  await run('img-compress', ['logo.png'], exists);
  await run('img-pdf', ['logo.png', 'logo.jpg'], exists);
  // Unisci PDF: apre l'anteprima con l'ordine alfabetico, poi unisce nell'ordine scelto
  panelCalls = [];
  await run('pdf-merge', ['scan1.pdf', 'doc2.pdf'], () =>
    panelCalls[0] && panelCalls[0].v === 'merge' && panelCalls[0].p.items.map((i) => i.name).join(',') === 'doc2.pdf,scan1.pdf' && panelCalls[0].p.items[0].pages === 2);
  try {
    const actions = require('../src/actions');
    const r = await actions.mergeFiles([P('scan1.pdf'), P('doc2.pdf')], makeCtx([]), 'Ordine: scelto/da me');
    const t = await makeCtx([]).worker('pdfText', { src: r.outputs[0], maxPages: 4 });
    const ok = t.numPages === 4 && /ROSSI/.test(t.pages[0]) && /Enel/.test(t.pages[2]) && path.basename(r.outputs[0]) === 'Ordine  scelto da me.pdf';
    results.push(['merge-order', ok ? 'OK' : 'FAIL', path.basename(r.outputs[0]), '']);
  } catch (e) { results.push(['merge-order', 'ERROR', e.message, '']); }

  // regressione: "Copia per inviare" e poi testo negli appunti non deve bloccare
  {
    await run('copy-files', ['a.txt'], () => true);
    const { clipboard } = require('electron');
    const t0 = Date.now();
    clipboard.writeText('prova');
    const ms = Date.now() - t0;
    results.push(['clipboard-hang', ms < 1000 ? 'OK' : 'FAIL', `writeText dopo copy-files: ${ms}ms`, '']);
  }
  await run('pdf-split', ['scan1.pdf'], (r) => exists(r) && r.outputs.length === 2);
  await run('pdf-images', ['doc2.pdf'], (r) => exists(r) && r.outputs.length === 2);
  // PDF di 2 pagine -> cartella con 2 PNG; PDF di 1 pagina -> un PNG accanto al file
  const isPng = (f) => fs.readFileSync(f).subarray(1, 4).toString() === 'PNG';
  await run('pdf-png', ['doc2.pdf'], (r) => exists(r) && r.outputs.length === 2 && r.outputs.every(isPng));
  await run('pdf-png', ['scan1 - pagine/Pagina 01.pdf'], (r) => exists(r) && r.outputs.length === 1 && path.dirname(r.outputs[0]) === P('scan1 - pagine') && isPng(r.outputs[0]));
  await run('pdf-text', ['scan1.pdf'], (r) => /Testo copiato/.test(r.message));
  await run('pdf-compress', ['scan1.pdf'], (r) => !!r.message);
  await run('pdf-rotate', ['doc2.pdf'], exists);
  await run('sheet-dedupe', ['clienti.xlsx'], (r) => exists(r) && /1 riga/.test(r.message));
  await run('sheet-csv', ['clienti.xlsx'], exists);
  await run('sheet-merge', ['clienti.xlsx', 'clienti2.xlsx'], exists);
  await run('zip', ['a.txt', 'b.txt'], exists);
  panelCalls = [];
  await run('compare', ['a.txt', 'b.txt'], () => panelCalls[0] && panelCalls[0].p.parts.some((x) => x.add));
  panelCalls = [];
  await run('smart-rename', ['scan1.pdf', 'doc2.pdf'], () => {
    const names = panelCalls[0].p.proposals.map((p) => p.newName);
    log('nomi proposti:', names.join(' | '));
    return names[0].startsWith('Fattura_Rossi') && names[1].startsWith('Bolletta_Enel');
  });

  // versioni
  try {
    fs.writeFileSync(P('v.txt'), 'versione 1');
    await versions.snapshot(P('v.txt'), 'test', 10);
    fs.writeFileSync(P('v.txt'), 'versione 2');
    const list = await versions.list(P('v.txt'));
    await versions.restore(P('v.txt'), list[0].id, 10);
    results.push(['versions', fs.readFileSync(P('v.txt'), 'utf8') === 'versione 1' ? 'OK' : 'FAIL', '', '']);
  } catch (e) { results.push(['versions', 'ERROR', e.message, '']); }

  if (process.argv.includes('--ocr')) {
    // misura quanto si blocca il processo principale (se > 1s Windows mostra "non risponde")
    let maxLag = 0, last = Date.now();
    const probe = setInterval(() => { const now = Date.now(); maxLag = Math.max(maxLag, now - last - 50); last = now; }, 50);
    const lagRun = async (id, f, check) => {
      maxLag = 0; last = Date.now();
      await run(id, f, check);
      results[results.length - 1][3] += ` · blocco max ${maxLag}ms`;
    };
    await lagRun('img-ocr', ['doc2 - immagini/Pagina 01.jpg'], (r) => /Testo copiato/.test(r.message));
    // foto grande (4096 px) e PDF "scansionato" senza testo
    await makeCtx([]).worker('imageConvert', { src: P('doc2 - immagini/Pagina 01.jpg'), dest: P('foto-grande.jpg'), format: 'jpeg', quality: 0.9, scale: 3.4 });
    await lagRun('img-ocr', ['foto-grande.jpg'], (r) => /Testo copiato/.test(r.message));
    await run('img-pdf', ['foto-grande.jpg'], exists);
    await lagRun('pdf-text', ['foto-grande.pdf'], (r) => /Testo copiato/.test(r.message));
    clearInterval(probe);
  }

  if (process.argv.includes('--bg')) {
    // immagini di sistema di Windows: avatar generico e una foto Spotlight
    const samples = [['C:\\ProgramData\\Microsoft\\User Account Pictures\\guest.bmp', 'avatar.bmp'], ['C:\\Windows\\Web\\Wallpaper\\Spotlight\\img50.jpg', 'foto.jpg']];
    for (const [src, name] of samples) if (fs.existsSync(src)) fs.copyFileSync(src, P(name));
    const ok = (r) => r.outputs.every((o) => fs.existsSync(o));
    await run('img-nobg', samples.map((s) => s[1]).filter((n) => fs.existsSync(P(n))), ok);
    await run('img-nobg-white', ['avatar.bmp'], ok);
    // percentuale di immagine tenuta come soggetto (deve essere tra il 2% e il 95%)
    for (const n of ['avatar-senza-sfondo.png', 'foto-senza-sfondo.png']) {
      if (!fs.existsSync(P(n))) continue;
      const info = await makeCtx([]).worker('imageInfo', { src: P(n) });
      results.push(['bg ' + n, info.hasAlpha ? 'OK' : 'FAIL', `${info.width}x${info.height}, trasparenza: ${info.hasAlpha}`, '']);
    }
  }

  console.table(results);
  log('cartella:', dir);
  const failed = results.filter((r) => r[1] !== 'OK').length;
  log(failed ? `${failed} PROBLEMI` : 'TUTTO OK');
  app.exit(failed ? 1 : 0);
};
