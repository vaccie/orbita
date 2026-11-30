// Salvataggio locale in JSON (impostazioni, note, statistiche d'uso, file sorvegliati).
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

const DEFAULT_SETTINGS = {
  triggerMode: 'hold',        // 'hold' = tieni premuto Shift, 'double' = doppio Shift
  holdDelay: 320,
  smartOrder: true,           // il cerchio impara dalle tue abitudini
  contextMenu: false,
  openAtLogin: true,
  autoUpdate: true,
  renameTemplate: '{tipo}_{mittente}_{data}',
  dateFormat: 'YYYY-MM-DD',
  knownSenders: ['Enel', 'TIM', 'Vodafone', 'Amazon', 'Aruba', 'Hera', 'A2A', 'Iren', 'Fastweb', 'Poste Italiane'],
  maxVersions: 30,
  imageMaxSide: 1600,
  imageQuality: 0.8,
  ocrLanguages: 'ita+eng',
  favoriteFolders: [],
  recipes: [
    {
      id: 'r-email-foto',
      name: 'Foto pronte per email',
      types: ['image'],
      icon: 'steps',
      steps: [
        { action: 'img-email' },
        { action: 'zip' },
        { action: 'copy-files' },
      ],
    },
  ],
};

const DEFAULT_DATA = {
  notes: {},        // percorso -> { text, due, created, notified }
  usage: {},        // categoria -> { azione -> { n, days: [7 numeri], last } }
  order: {},        // categoria -> { day, ids }
  watched: [],      // percorsi con versioni automatiche
};

const dir = () => app.getPath('userData');
const file = (n) => path.join(dir(), n);

function load(name, defaults) {
  try {
    const raw = JSON.parse(fs.readFileSync(file(name), 'utf8'));
    return { ...structuredClone(defaults), ...raw };
  } catch {
    return structuredClone(defaults);
  }
}

let settings, data;
const timers = {};

function save(name, obj) {
  clearTimeout(timers[name]);
  timers[name] = setTimeout(() => {
    fs.mkdirSync(dir(), { recursive: true });
    const tmp = file(name + '.tmp');
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2));
    fs.renameSync(tmp, file(name));
  }, 150);
}

module.exports = {
  init() {
    settings = load('settings.json', DEFAULT_SETTINGS);
    data = load('data.json', DEFAULT_DATA);
  },
  get settings() { return settings; },
  get data() { return data; },
  setSettings(patch) { settings = { ...settings, ...patch }; save('settings.json', settings); return settings; },
  saveData() { save('data.json', data); },
  DEFAULT_SETTINGS,
};
