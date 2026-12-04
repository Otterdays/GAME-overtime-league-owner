// Keyboard + touch input -> human controls. Faithful to original keymap.
// Shift = boost AND drift (original mapped Shift to both); Space = boost.
export class InputController {
  constructor(target = window) {
    this.keys = {};
    this.target = target;
    this._onKeyDown = (e) => {
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      this.keys[e.code] = true;
    };
    this._onKeyUp = (e) => { this.keys[e.code] = false; };
    target.addEventListener('keydown', this._onKeyDown);
    target.addEventListener('keyup', this._onKeyUp);
    this._touch = null;
  }

  attachTouch(canvas, target = window) {
    canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      this.keys.KeyW = true;
      for (const t of e.changedTouches) {
        if (t.clientX < target.innerWidth * 0.45) this.keys.KeyA = true;
        else if (t.clientX > target.innerWidth * 0.55) this.keys.KeyD = true;
        else this.keys.Space = true;
      }
    }, { passive: false });
    canvas.addEventListener('touchend', (e) => {
      e.preventDefault();
      this.keys.KeyW = this.keys.KeyA = this.keys.KeyD = this.keys.Space = false;
    }, { passive: false });
  }

  // returns {throttle, steer, boost, drift}
  controls() {
    const k = this.keys;
    const throttle = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
    const steer = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    const boost = !!(k.Space || k.ShiftLeft || k.ShiftRight || k.Shift);
    const drift = !!(k.ShiftLeft || k.ShiftRight || k.Shift);
    return { throttle, steer, boost, drift };
  }

  destroy() {
    this.target.removeEventListener('keydown', this._onKeyDown);
    this.target.removeEventListener('keyup', this._onKeyUp);
  }
}
