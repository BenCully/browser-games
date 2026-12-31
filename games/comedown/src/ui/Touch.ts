import type { Input } from '../game/Input';

export function wantsTouch(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export class TouchControls {
  readonly root: HTMLElement;
  private input: Input;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private lookX = 0;
  private lookY = 0;
  visible = false;
  private armed = false;

  constructor(parent: HTMLElement, input: Input) {
    this.input = input;
    this.root = document.createElement('div');
    this.root.className = 'touch-ui';
    this.root.innerHTML = `
      <div class="touch-stick" id="touch-stick"><div class="touch-knob" id="touch-knob"></div></div>
      <div class="touch-look" id="touch-look"></div>
      <div class="touch-actions">
        <button type="button" data-act="pause">II</button>
        <button type="button" data-act="inv">BAG</button>
        <button type="button" data-act="use">HEAL</button>
        <button type="button" data-act="skate">SK8</button>
        <button type="button" data-act="leanL">LN L</button>
        <button type="button" data-act="leanR">LN R</button>
        <button type="button" data-act="crouch">LOW</button>
        <button type="button" data-act="sprint">RUN</button>
        <button type="button" data-act="jump">JMP</button>
        <button type="button" data-act="attack">HIT</button>
        <button type="button" data-act="interact">TALK</button>
        <button type="button" data-act="lift">LIFT</button>
        <button type="button" data-act="crew">CREW</button>
      </div>
      <p class="touch-hint">Landscape plays best. Left stick moves. Drag the right side to look.</p>
    `;
    parent.appendChild(this.root);
    this.stick = this.root.querySelector('#touch-stick')!;
    this.knob = this.root.querySelector('#touch-knob')!;
    this.bind();
    this.armed = wantsTouch();
    this.setVisible(false);
    window.addEventListener(
      'touchstart',
      () => {
        this.armed = true;
      },
      { passive: true, once: true },
    );
    window.setTimeout(() => this.root.querySelector('.touch-hint')?.remove(), 4200);
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.root.classList.toggle('visible', on);
    document.body.classList.toggle('touch-play', on);
    if (!on) {
      this.stickId = null;
      this.lookId = null;
      this.input.touchMove.x = 0;
      this.input.touchMove.z = 0;
      this.input.touchSprint = false;
      this.input.touchCrouch = false;
      this.input.touchLean = 0;
      this.knob.style.transform = 'translate(-50%, -50%)';
    }
  }

  sync(playing: boolean): void {
    this.setVisible(playing && this.armed);
  }

  private bind(): void {
    const look = this.root.querySelector('#touch-look')!;
    this.stick.addEventListener('pointerdown', (ev) => {
      const e = ev as PointerEvent;
      this.stickId = e.pointerId;
      try {
        this.stick.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test events are not active pointers.
      }
      this.moveStick(e);
    });
    this.stick.addEventListener('pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (e.pointerId === this.stickId) this.moveStick(e);
    });
    const endStick = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.input.touchMove.x = 0;
      this.input.touchMove.z = 0;
      this.knob.style.transform = 'translate(-50%, -50%)';
    };
    this.stick.addEventListener('pointerup', endStick);
    this.stick.addEventListener('pointercancel', endStick);

    look.addEventListener('pointerdown', (ev) => {
      const e = ev as PointerEvent;
      this.lookId = e.pointerId;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      try {
        look.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test events are not active pointers.
      }
    });
    look.addEventListener('pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (e.pointerId !== this.lookId) return;
      this.input.mouseDX += e.clientX - this.lookX;
      this.input.mouseDY += e.clientY - this.lookY;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
    });
    const endLook = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    look.addEventListener('pointerup', endLook);
    look.addEventListener('pointercancel', endLook);

    this.root.querySelectorAll('button').forEach((btn) => {
      const act = btn.getAttribute('data-act');
      const hold = act === 'sprint' || act === 'crouch' || act === 'leanL' || act === 'leanR';
      btn.addEventListener('pointerdown', (ev) => {
        const e = ev as PointerEvent;
        e.preventDefault();
        e.stopPropagation();
        if (act === 'sprint') this.input.touchSprint = true;
        if (act === 'crouch') this.input.touchCrouch = true;
        if (act === 'leanL') this.input.touchLean = -1;
        if (act === 'leanR') this.input.touchLean = 1;
        if (act === 'jump') this.input.jumpPressed = true;
        if (act === 'attack') this.input.attackPressed = true;
        if (act === 'interact') this.input.interactPressed = true;
        if (act === 'lift') this.input.pickpocketPressed = true;
        if (act === 'crew') this.input.recruitPressed = true;
        if (act === 'use') this.input.usePressed = true;
        if (act === 'skate') this.input.skatePressed = true;
        if (act === 'pause') this.input.pausePressed = true;
        if (act === 'inv') this.input.inventoryPressed = true;
      });
      if (hold) {
        const clear = () => {
          if (act === 'sprint') this.input.touchSprint = false;
          if (act === 'crouch') this.input.touchCrouch = false;
          if (act === 'leanL' || act === 'leanR') this.input.touchLean = 0;
        };
        btn.addEventListener('pointerup', clear);
        btn.addEventListener('pointercancel', clear);
        btn.addEventListener('pointerleave', clear);
      }
    });
  }

  private moveStick(e: PointerEvent): void {
    const rect = this.stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = (e.clientX - cx) / (rect.width * 0.42);
    let dy = (e.clientY - cy) / (rect.height * 0.42);
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    // Stick right is +x screen. Game axis: A is +x, D is -x, W is -z.
    this.input.touchMove.x = -dx;
    this.input.touchMove.z = dy;
    this.knob.style.transform = `translate(calc(-50% + ${dx * 28}px), calc(-50% + ${dy * 28}px))`;
  }
}
