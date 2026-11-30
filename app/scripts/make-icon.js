// Genera le icone PNG di Orbita (nessuna dipendenza esterna)
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) { raw[y * (size * 4 + 1)] = 0; px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

function render(size) {
  // Quadrato arrotondato antracite con un menu a torta: 6 spicchi bianchi, quello in alto arancio
  const px = Buffer.alloc(size * size * 4);
  const SS = 4, N = 6, GAP = 0.09;
  const BG = [36, 36, 36], WHITE = [240, 240, 240], ACC = [229, 83, 26];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const u = (x + (sx + 0.5) / SS) / size * 2 - 1, v = (y + (sy + 0.5) / SS) / size * 2 - 1;
      // quadrato con angoli arrotondati
      const k = 0.94, rad = 0.36;
      const qx = Math.max(Math.abs(u) - (k - rad), 0), qy = Math.max(Math.abs(v) - (k - rad), 0);
      if (Math.hypot(qx, qy) > rad) continue;
      let c = BG;
      const d = Math.hypot(u, v);
      if (d > 0.27 && d < 0.72) {
        const ang = (Math.atan2(v, u) + Math.PI / 2 + Math.PI / N + Math.PI * 4) % (Math.PI * 2);
        const seg = Math.floor(ang / (Math.PI * 2 / N));
        const within = ang - seg * (Math.PI * 2 / N);
        const gapAng = GAP / d;
        if (within > gapAng / 2 && within < Math.PI * 2 / N - gapAng / 2) c = seg === 0 ? ACC : WHITE;
      }
      r += c[0]; g += c[1]; b += c[2]; a += 1;
    }
    const n = SS * SS, i = (y * size + x) * 4;
    px[i] = a ? r / a : 0; px[i + 1] = a ? g / a : 0; px[i + 2] = a ? b / a : 0; px[i + 3] = (a / n) * 255;
  }
  return png(size, px);
}

const out = path.join(__dirname, '..', 'assets');
fs.writeFileSync(path.join(out, 'icon.png'), render(256));
fs.writeFileSync(path.join(out, 'tray.png'), render(32));
fs.writeFileSync(path.join(out, 'tray@2x.png'), render(64));
fs.writeFileSync(path.join(__dirname, '..', '..', 'site', 'icon.png'), render(256));
console.log('icone create');
