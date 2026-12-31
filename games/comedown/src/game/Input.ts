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
  gameplay = false;

  private canvas: HTMLCanvasElement;
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onMouseMove: (e: MouseEvent) => void;
  private onMouseDown: (e: MouseEvent) => void;
  private onLockChange: () => void;
  private onBlur: () => void;
  private onVisibility: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onKeyDown = (e) => {
      this.keys.add(e.code);
      if (!e.repeat) {
        if (e.code === 'KeyF') this.interactPressed = true;
        if (e.code === 'Escape') this.pausePressed = true;
        if (e.code === 'KeyX') this.usePressed = true;
        if (e.code === 'KeyR') this.recruitPressed = true;
        if (e.code === 'KeyG') this.pickpocketPressed = true;
        if (e.code === 'Space') this.jumpPressed = true;
      }
      if (this.gameplay && this.shouldPrevent(e)) e.preventDefault();
    };
    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
      if (this.gameplay && this.shouldPrevent(e)) e.preventDefault();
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
      if (!this.pointerLocked) this.keys.clear();
    };
    this.onBlur = () => this.keys.clear();
    this.onVisibility = () => {
      if (document.hidden) this.keys.clear();
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  private shouldPrevent(e: KeyboardEvent): boolean {
    if (e.code === 'Space' || e.code === 'Tab') return true;
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) return true;
    return (
      e.code === 'AltLeft' ||
      e.code === 'AltRight' ||
      e.code === 'ControlLeft' ||
      e.code === 'ControlRight'
    );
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
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    const len = Math.hypot(x, z);
    if (len > 0) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  crouchHeld(): boolean {
    return (
      this.keys.has('AltLeft') ||
      this.keys.has('AltRight') ||
      this.keys.has('MetaLeft') ||
      this.keys.has('MetaRight') ||
      this.keys.has('ControlLeft') ||
      this.keys.has('ControlRight') ||
      this.keys.has('KeyC')
    );
  }

  sprintHeld(): boolean {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  lean(): number {
    const left = this.keys.has('KeyQ');
    const right = this.keys.has('KeyE');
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
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }
}
