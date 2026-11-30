// Rinomina intelligente SENZA AI: legge il testo del documento e trova tipo, mittente, data e numero con delle regole.

const TYPES = [
  ['Nota di credito', /nota\s+di\s+credito/i],
  ['Fattura', /\bfattur[ae]\b|\binvoice\b/i],
  ['Preventivo', /\bpreventiv[oi]\b|\bquotation\b/i],
  ['Offerta', /\bofferta\s+(commerciale|economica)\b/i],
  ['Ordine', /\b(ordine|conferma\s+d['’]ordine|purchase\s+order)\b/i],
  ['DDT', /\bd\.?d\.?t\.?\b|documento\s+di\s+trasporto/i],
  ['Bolletta', /\bbollett[ae]\b|\bfornitura\s+(di\s+)?(energia|gas|acqua)/i],
  ['Estratto conto', /estratto\s+conto/i],
  ['Cedolino', /\bcedolino\b|busta\s+paga|\bLUL\b/i],
  ['Contratto', /\bcontratto\b/i],
  ['Verbale', /\bverbale\b/i],
  ['Ricevuta', /\bricevuta\b|\breceipt\b/i],
  ['Scontrino', /\bscontrino\b|documento\s+commerciale/i],
  ['Certificato', /\bcertificat[oi]\b/i],
  ['Curriculum', /curriculum\s+vitae|\bCV\b/],
  ['Lettera', /\bspett\.?(le|abile)\b|\bgentile\s+(cliente|sig)/i],
];

const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MONTH_CAP = MONTHS.map((m) => m[0].toUpperCase() + m.slice(1));

const COMPANY = /([A-ZÀ-Ý][A-Za-zÀ-ÿ0-9&.'’\- ]{1,40}?)\s*(S\.?\s?p\.?\s?A\.?|S\.?\s?r\.?\s?l\.?(?:\s?s\.?)?|S\.?\s?n\.?\s?c\.?|S\.?\s?a\.?\s?s\.?|Soc\.?\s+Coop\.?|S\.?\s?c\.?\s?a\.?\s?r\.?\s?l\.?|GmbH|Ltd|Inc\.?)(?![a-z])/g;

function detectType(text) {
  const head = text.slice(0, 3000);
  for (const [name, re] of TYPES) if (re.test(head)) return name;
  for (const [name, re] of TYPES) if (re.test(text)) return name;
  return '';
}

function validDate(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(y, m - 1, d);
}

function detectDate(text) {
  const found = [];
  const head = text.slice(0, 4000);
  let m;
  const re1 = /\b(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})\b/g;
  while ((m = re1.exec(head))) {
    let y = +m[3]; if (y < 100) y += 2000;
    const d = validDate(y, +m[2], +m[1]);
    if (d) found.push({ d, i: m.index });
  }
  const re2 = /\b(\d{4})-(\d{2})-(\d{2})\b/g;
  while ((m = re2.exec(head))) { const d = validDate(+m[1], +m[2], +m[3]); if (d) found.push({ d, i: m.index }); }
  const re3 = new RegExp('\\b(\\d{1,2})\\s+(' + MONTHS.join('|') + ')\\s+(\\d{4})\\b', 'gi');
  while ((m = re3.exec(head))) {
    const d = validDate(+m[3], MONTHS.indexOf(m[2].toLowerCase()) + 1, +m[1]);
    if (d) found.push({ d, i: m.index });
  }
  if (!found.length) return null;
  // Preferisci la data vicina a parole come "data", "del", "emissione"
  const near = found.find((f) => /data|del|emess|emission|date/i.test(head.slice(Math.max(0, f.i - 25), f.i)));
  return (near || found.sort((a, b) => a.i - b.i)[0]).d;
}

function detectNumber(text) {
  const re = /(?:^|[\s(])(?:numero|nr\.?|n\.|n°|nº|no\.)\s*[:.]?\s*([A-Z0-9][A-Z0-9\/\-_.]{0,18})/gi;
  let m;
  const head = text.slice(0, 4000);
  while ((m = re.exec(head))) {
    const v = m[1].replace(/[.\-_/]+$/, '');
    if (/\d/.test(v)) return v;
  }
  return '';
}

function titleCase(s) {
  return s.toLowerCase().replace(/(^|[\s\-'’&.])([a-zà-ÿ])/g, (a, b, c) => b + c.toUpperCase());
}

function detectSender(text, known = []) {
  const low = text.toLowerCase();
  let best = null;
  for (const k of known) {
    if (!k) continue;
    const i = low.indexOf(k.toLowerCase());
    if (i >= 0 && (!best || i < best.i)) best = { name: k, i };
  }
  if (best) return best.name;
  COMPANY.lastIndex = 0;
  const m = COMPANY.exec(text.slice(0, 5000));
  if (m) {
    let name = m[1].trim().split(/\s{2,}|\n/).pop().trim();
    name = name.replace(/^(spett\.?le|spettabile|ditta|società|societa)\s+/i, '');
    const words = name.split(/\s+/).slice(-4).join(' ');
    if (words.length >= 2) return titleCase(words);
  }
  return '';
}

function fmtDate(d, fmt) {
  const p = (n) => String(n).padStart(2, '0');
  return fmt
    .replace('YYYY', d.getFullYear())
    .replace('MMMM', MONTH_CAP[d.getMonth()])
    .replace('MM', p(d.getMonth() + 1))
    .replace('DD', p(d.getDate()));
}

function clean(s) {
  return String(s || '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function analyze(text, { fallbackDate, known }) {
  const t = (text || '').replace(/ /g, ' ');
  const date = detectDate(t);
  return {
    tipo: detectType(t),
    mittente: detectSender(t, known),
    numero: detectNumber(t),
    date: date || fallbackDate,
    dateFromText: !!date,
  };
}

function buildName(info, template, { dateFormat, originalBase }) {
  const d = info.date || new Date();
  const tokens = {
    tipo: info.tipo,
    mittente: info.mittente,
    numero: info.numero ? 'n' + info.numero.replace(/[\/]/g, '-') : '',
    data: fmtDate(d, dateFormat),
    anno: String(d.getFullYear()),
    mese: MONTH_CAP[d.getMonth()],
    nome: originalBase,
  };
  let out = template.replace(/\{(\w+)\}/g, (_, k) => clean(tokens[k] ?? '').replace(/\s/g, '_'));
  out = out.replace(/_{2,}/g, '_').replace(/^[_\-\s]+|[_\-\s]+$/g, '');
  if (!info.tipo && !info.mittente) return `${tokens.data}_${originalBase}`;
  return out || originalBase;
}

module.exports = { analyze, buildName, fmtDate, MONTH_CAP };
