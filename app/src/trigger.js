// Riconosce il gesto di attivazione: "tieni premuto Shift" oppure "doppio Shift".
const { EventEmitter } = require('events');
const { uIOhook, UiohookKey } = require('uiohook-napi');

const SHIFTS = new Set([UiohookKey.Shift, UiohookKey.ShiftRight]);

class Trigger extends EventEmitter {
  constructor(getSettings) {
    super();
    this.getSettings = getSettings;
    this.shiftDown = false;
    this.cancelled = false;
    this.timer = null;
    this.startPos = null;
    this.lastTapUp = 0;
    this.tapStart = 0;
    this.tapClean = true;
    this.ringOpen = false;
    this.paused = false;
  }

  start() {
    uIOhook.on('keydown', (e) => this.onKeyDown(e));
    uIOhook.on('keyup', (e) => this.onKeyUp(e));
    uIOhook.on('mousedown', (e) => this.onMouseDown(e));
    uIOhook.on('mousemove', (e) => this.onMouseMove(e));
    uIOhook.start();
  }

  stop() { try { uIOhook.stop(); } catch {} }

  onKeyDown(e) {
    if (this.ringOpen && e.keycode === UiohookKey.Escape) { this.emit('cancel'); return; }
    if (this.paused) return;
    const s = this.getSettings();
    if (SHIFTS.has(e.keycode)) {
      if (this.shiftDown) return; // ripetizione automatica
      this.shiftDown = true;
      this.cancelled = false;
      this.tapStart = Date.now();
      this.tapClean = true;
      this.startPos = null;
      if (s.triggerMode === 'hold' && !this.ringOpen) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => {
          if (this.shiftDown && !this.cancelled) this.emit('open', { mode: 'hold' });
        }, s.holdDelay);
      }
    } else {
      // Qualsiasi altro tasto: è una scorciatoia (Shift+A, Ctrl+Shift+...), non un'attivazione
      this.cancelled = true;
      this.tapClean = false;
      this.lastTapUp = 0;
      clearTimeout(this.timer);
    }
  }

  onKeyUp(e) {
    if (!SHIFTS.has(e.keycode)) return;
    const s = this.getSettings();
    const wasDown = this.shiftDown;
    this.shiftDown = false;
    clearTimeout(this.timer);
    if (this.ringOpen) {
      if (s.triggerMode === 'hold') this.emit('release');
      return;
    }
    if (this.paused || !wasDown) return;
    if (s.triggerMode === 'double') {
      const now = Date.now();
      const quick = this.tapClean && now - this.tapStart < 260;
      if (!quick) { this.lastTapUp = 0; return; }
      if (this.lastTapUp && now - this.lastTapUp < 420) {
        this.lastTapUp = 0;
        this.emit('open', { mode: 'click' });
      } else {
        this.lastTapUp = now;
      }
    }
  }

  onMouseDown(e) {
    if (this.ringOpen) { this.emit('mousedown', e); return; }
    // Shift + clic = selezione multipla in Esplora risorse: non aprire il cerchio
    this.cancelled = true;
    this.tapClean = false;
    this.lastTapUp = 0;
    clearTimeout(this.timer);
  }

  onMouseMove(e) {
    if (this.ringOpen) { this.emit('move'); return; }
    if (!this.shiftDown || this.cancelled) return;
    if (!this.startPos) { this.startPos = { x: e.x, y: e.y }; return; }
    const d = Math.hypot(e.x - this.startPos.x, e.y - this.startPos.y);
    // Se il mouse si muove mentre si tiene Shift, l'utente sta probabilmente selezionando file
    if (d > 12) { this.cancelled = true; clearTimeout(this.timer); }
  }
}

module.exports = Trigger;
