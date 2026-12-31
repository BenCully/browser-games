export class Input {
  readonly keys = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  pointerLocked = false;
  attackPressed = false;
  interactPressed = false;
  pausePressed = false;
  usePressed = false;
  recruitPressed = false;
  pickpocketPressed = false;
  jumpPressed = false;

  private canvas: HTMLCanvasElement;
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onMouseMove: (e: MouseEvent) => void;
  private onMouseDown: (e: MouseEvent) => void;
  private onLockChange: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (e.key === 'Alt' || e.key === 'Meta' || e.key === 'Control') this.keys.add(e.key.toLowerCase());
      if (!e.repeat) {
        if (k === 'f') this.interactPressed = true;
        if (k === 'escape') this.pausePressed = true;
        if (k === 'x') this.usePressed = true;
        if (k === 'r') this.recruitPressed = true;
        if (k === 'g') this.pickpocketPressed = true;
        if (k === ' ' || e.code === 'Space') this.jumpPressed = true;
      }
      if (
        [' ', 'tab', 'alt', 'control', 'meta', 'c'].includes(k) ||
        e.code === 'Space' ||
        e.code === 'AltLeft' ||
        e.code === 'AltRight' ||
        e.code === 'MetaLeft' ||
        e.code === 'MetaRight' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight'
      ) {
        e.preventDefault();
      }
    };
    this.onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      this.keys.delete(k);
      if (e.key === 'Alt' || e.key === 'Meta' || e.key === 'Control') this.keys.delete(e.key.toLowerCase());
      if (
        [' ', 'alt', 'control', 'meta', 'c'].includes(k) ||
        e.code === 'Space' ||
        e.code === 'AltLeft' ||
        e.code === 'AltRight' ||
        e.code === 'MetaLeft' ||
        e.code === 'MetaRight' ||
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight'
      ) {
        e.preventDefault();
      }
    };
    this.onMouseMove = (e) => {
      if (!this.pointerLocked) return;
      this.mouseDX += e.movementX;
      this.mouseDY += e.movementY;
    };
    this.onMouseDown = (e) => {
      if (e.button === 0) this.attackPressed = true;
    };
    this.onLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  requestLock(): void {
    this.canvas.requestPointerLock();
  }

  exitLock(): void {
    if (document.pointerLockElement) document.exitPointerLock();
  }

  axis(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) x += 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) x -= 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) z -= 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 0) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  crouchHeld(): boolean {
    return this.keys.has('alt') || this.keys.has('meta') || this.keys.has('control') || this.keys.has('c');
  }

  lean(): number {
    const left = this.keys.has('q');
    const right = this.keys.has('e');
    if (left === right) return 0;
    return left ? -1 : 1;
  }

  consumeMouse(): { dx: number; dy: number } {
    const out = { dx: this.mouseDX, dy: this.mouseDY };
    this.mouseDX = 0;
    this.mouseDY = 0;
    return out;
  }

  endFrame(): void {
    this.attackPressed = false;
    this.interactPressed = false;
    this.pausePressed = false;
    this.usePressed = false;
    this.recruitPressed = false;
    this.pickpocketPressed = false;
    this.jumpPressed = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }
}
