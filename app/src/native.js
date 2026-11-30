// Ponte verso un processo PowerShell sempre caldo: legge la selezione di Esplora risorse senza ritardi.
const { spawn } = require('child_process');
const path = require('path');
const readline = require('readline');

const script = path.join(__dirname, 'native', 'helper.ps1').replace('app.asar', 'app.asar.unpacked');

let proc = null;
let seq = 0;
const pending = new Map();

function start() {
  proc = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-STA', '-ExecutionPolicy', 'Bypass', '-File', script], {
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  proc.stdin.setDefaultEncoding('utf8');
  const rl = readline.createInterface({ input: proc.stdout });
  rl.on('line', (line) => {
    let msg;
    try { msg = JSON.parse(line.replace(/^﻿/, '')); } catch { return; }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    clearTimeout(p.timer);
    msg.ok ? p.resolve(msg.data) : p.reject(new Error(String(msg.data)));
  });
  proc.stderr.on('data', () => {});
  proc.on('exit', () => {
    for (const p of pending.values()) p.reject(new Error('helper terminato'));
    pending.clear();
    proc = null;
    setTimeout(start, 1000);
  });
}

function call(cmd, args = {}, timeout = 4000) {
  if (!proc) start();
  const id = ++seq;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); reject(new Error('timeout ' + cmd)); }, timeout);
    pending.set(id, { resolve, reject, timer });
    proc.stdin.write(JSON.stringify({ id, cmd, args }) + '\n');
  });
}

async function getSelection() {
  const d = await call('sel');
  const paths = Array.isArray(d.paths) ? d.paths : d.paths ? [d.paths] : [];
  return { cls: d.cls, title: d.title, folder: d.folder, paths: paths.filter(Boolean) };
}

// Mette i file negli appunti con un processo PowerShell che si chiude subito dopo.
// NON usare l'helper sempre attivo: resterebbe "proprietario" degli appunti senza rispondere
// ai messaggi di Windows, e la scrittura successiva negli appunti bloccherebbe Orbita (~20 s).
function copyFilesToClipboard(paths) {
  const list = paths.map((p) => "'" + String(p).replace(/'/g, "''") + "'").join(',');
  const cmd = `Set-Clipboard -LiteralPath @(${list})`;
  const encoded = Buffer.from(cmd, 'utf16le').toString('base64');
  return new Promise((resolve, reject) => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-NoLogo', '-STA', '-EncodedCommand', encoded], { windowsHide: true, stdio: 'ignore' });
    const timer = setTimeout(() => { ps.kill(); reject(new Error('Copia negli appunti non riuscita')); }, 15000);
    ps.on('exit', (code) => { clearTimeout(timer); code === 0 ? resolve(true) : reject(new Error('Copia negli appunti non riuscita')); });
    ps.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function stop() { if (proc) { proc.removeAllListeners('exit'); proc.kill(); proc = null; } }

module.exports = { start, stop, getSelection, copyFilesToClipboard, call };
