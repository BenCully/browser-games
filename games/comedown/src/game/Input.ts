function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target instanceof HTMLTextAreaElement ||
      (target instanceof HTMLInputElement && !['range', 'button', 'checkbox', 'radio'].includes(target.type)))
  );
}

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
  skatePressed = false;
  inventoryPressed = false;
  mutePressed = false;
  touchMove = { x: 0, z: 0 };
  touchSprint = false;
  touchCrouch = false;
  touchLean = 0;
  lookFallback = false;
  gameplay = false;
  captureTab = false;
  touchPlay = false;

  private canvas: HTMLCanvasElement;
  private programmaticUnlock = false;
  private onKeyDown: (e: KeyboardEvent) => void;
  private onKeyUp: (e: KeyboardEvent) => void;
  private onMouseMove: (e: MouseEvent) => void;
  private onMouseDown: (e: MouseEvent) => void;
  private onLockChange: () => void;
  private onBlur: () => void;
  private onVisibility: () => void;
  private dragging = false;
  private lastX = 0;
  private lastY = 0;
  private dragDist = 0;
  private onMouseUp: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.onKeyDown = (e) => {
      this.keys.add(e.code);
      const blocked = isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey;
      if (!e.repeat && !blocked) {
        if (e.code === 'KeyF') this.interactPressed = true;
        if (e.code === 'Escape') this.pausePressed = true;
        if (e.code === 'KeyX') this.usePressed = true;
        if (e.code === 'KeyR') this.recruitPressed = true;
        if (e.code === 'KeyG') this.pickpocketPressed = true;
        if (e.code === 'KeyB') this.skatePressed = true;
        if (e.code === 'KeyI' || (this.captureTab && e.code === 'Tab')) this.inventoryPressed = true;
        if (e.code === 'KeyM') this.mutePressed = true;
        if (e.code === 'Space') this.jumpPressed = true;
      } else if (!e.repeat && e.code === 'Escape' && !isEditable(e.target)) {
        this.pausePressed = true;
      }
      if ((this.captureTab && e.code === 'Tab') || (this.gameplay && !blocked && this.shouldPrevent(e))) {
        e.preventDefault();
      }
    };
    this.onKeyUp = (e) => {
      this.keys.delete(e.code);
      const blocked = isEditable(e.target) || e.ctrlKey || e.metaKey || e.altKey;
      if ((this.captureTab && e.code === 'Tab') || (this.gameplay && !blocked && this.shouldPrevent(e))) {
        e.preventDefault();
      }
    };
    this.onMouseMove = (e) => {
      if (this.pointerLocked) {
        this.mouseDX += e.movementX;
        this.mouseDY += e.movementY;
        return;
      }
      if (!this.lookFallback || !this.dragging) return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.dragDist += Math.hypot(dx, dy);
      this.mouseDX += dx;
      this.mouseDY += dy;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    };
    this.onMouseDown = (e) => {
      if (e.button !== 0) return;
      if (this.touchPlay) return;
      if ((e as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } }).sourceCapabilities?.firesTouchEvents) {
        return;
      }
      if (this.gameplay && !this.pointerLocked) this.requestLock();
      if (this.lookFallback && !this.pointerLocked) {
        this.dragging = true;
        this.dragDist = 0;
        this.lastX = e.clientX;
        this.lastY = e.clientY;
        return;
      }
      this.attackPressed = true;
    };
    this.onMouseUp = () => {
      if (this.touchPlay) {
        this.dragging = false;
        return;
      }
      if (this.lookFallback && !this.pointerLocked && this.dragging && this.dragDist < 5) this.attackPressed = true;
      this.dragging = false;
    };
    this.onLockChange = () => {
      this.pointerLocked = document.pointerLockElement === this.canvas;
      if (this.pointerLocked) {
        this.programmaticUnlock = false;
        this.lookFallback = false;
        return;
      }
      const wasProgrammatic = this.programmaticUnlock;
      this.programmaticUnlock = false;
      this.keys.clear();
      this.lookFallback = true;
      if (this.gameplay && !wasProgrammatic) this.pausePressed = true;
    };
    this.onBlur = () => this.keys.clear();
    this.onVisibility = () => {
      if (document.hidden) this.keys.clear();
    };

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    canvas.addEventListener('mousedown', this.onMouseDown);
    document.addEventListener('pointerlockchange', this.onLockChange);
  }

  private shouldPrevent(e: KeyboardEvent): boolean {
    if (e.code === 'Space') return true;
    if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) return true;
    return e.code === 'AltLeft' || e.code === 'AltRight' || e.code === 'ControlLeft' || e.code === 'ControlRight';
  }

  requestLock(): void {
    const req = this.canvas.requestPointerLock?.();
    if (req && typeof (req as Promise<void>).catch === 'function') {
      void (req as Promise<void>).catch(() => {
        this.lookFallback = true;
      });
    }
    window.setTimeout(() => {
      if (document.pointerLockElement !== this.canvas) this.lookFallback = true;
    }, 250);
  }

  exitLock(): void {
    if (!document.pointerLockElement) return;
    this.programmaticUnlock = true;
    document.exitPointerLock();
  }

  axis(): { x: number; z: number } {
    let x = 0;
    let z = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x += 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x -= 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) z -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) z += 1;
    x += this.touchMove.x;
    z += this.touchMove.z;
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return { x, z };
  }

  crouchHeld(): boolean {
    return (
      this.touchCrouch ||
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
    return this.touchSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
  }

  lean(): number {
    if (this.touchLean) return this.touchLean;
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
    this.skatePressed = false;
    this.inventoryPressed = false;
    this.mutePressed = false;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('mousedown', this.onMouseDown);
    document.removeEventListener('pointerlockchange', this.onLockChange);
  }
}
