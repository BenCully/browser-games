import type { Input } from '../game/Input';

export function wantsTouch(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export interface TouchPlayState {
  prompt: string | null;
  hasBoard: boolean;
  skating: boolean;
}

const FULL_SWIPE_DEG = 150;
const MOUSE_YAW = 0.0024;
const MOUSE_PITCH = 0.002;
const PITCH_RANGE = 0.62;

export class TouchControls {
  readonly root: HTMLElement;
  private input: Input;
  private stick: HTMLElement;
  private knob: HTMLElement;
  private look: HTMLElement;
  private actionBtn: HTMLButtonElement;
  private boostBtn: HTMLButtonElement;
  private drawer: HTMLElement;
  private hint: HTMLElement | null;
  private stickId: number | null = null;
  private lookId: number | null = null;
  private lookX = 0;
  private lookY = 0;
  private sensitivity = 1;
  private hasBoard = false;
  private skating = false;
  private boostHeld = false;
  private hintTimer = 0;
  private hintArmed = false;
  visible = false;
  private armed = false;
  drawerOpen = false;

  constructor(parent: HTMLElement, input: Input) {
    this.input = input;
    this.root = document.createElement('div');
    this.root.className = 'touch-ui';
    this.root.innerHTML = `
      <div class="touch-stick" id="touch-stick"><div class="touch-knob" id="touch-knob"></div></div>
      <div class="touch-look" id="touch-look"></div>
      <div class="touch-thumbs" id="touch-thumbs">
        <button type="button" data-act="action" id="touch-action">ACTION</button>
        <button type="button" data-act="attack">HIT</button>
        <button type="button" data-act="jump">JUMP</button>
        <button type="button" data-act="boost" id="touch-boost">RUN</button>
        <button type="button" data-act="drawer" id="touch-drawer-btn">MORE</button>
      </div>
      <div class="touch-drawer" id="touch-drawer" hidden>
        <button type="button" data-act="inv">BAG</button>
        <button type="button" data-act="use">USE</button>
        <button type="button" data-act="crew">CREW</button>
        <button type="button" data-act="lift">LIFT</button>
        <button type="button" data-act="crouch">LOW</button>
        <button type="button" data-act="leanL">LN L</button>
        <button type="button" data-act="leanR">LN R</button>
        <button type="button" data-act="pause">II</button>
        <button type="button" data-act="drawer-close">CLOSE</button>
      </div>
      <p class="touch-hint">Stick moves. Right side looks. MORE for bag and extras.</p>
    `;
    parent.appendChild(this.root);
    this.stick = this.root.querySelector('#touch-stick')!;
    this.knob = this.root.querySelector('#touch-knob')!;
    this.look = this.root.querySelector('#touch-look')!;
    this.actionBtn = this.root.querySelector('#touch-action')!;
    this.boostBtn = this.root.querySelector('#touch-boost')!;
    this.drawer = this.root.querySelector('#touch-drawer')!;
    this.hint = this.root.querySelector('.touch-hint');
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
  }

  setSensitivity(value: number): void {
    this.sensitivity = Number.isFinite(value) ? Math.min(2, Math.max(0.5, value)) : 1;
  }

  setPlayState(state: TouchPlayState): void {
    this.hasBoard = state.hasBoard;
    this.skating = state.skating;
    const nextAction = actionLabel(state.prompt);
    if (this.actionBtn.textContent !== nextAction) this.actionBtn.textContent = nextAction;
    const nextBoost = state.hasBoard ? 'SK8' : 'RUN';
    if (this.boostBtn.textContent !== nextBoost) this.boostBtn.textContent = nextBoost;
    this.boostBtn.classList.toggle('held', this.input.touchSprint);
    this.boostBtn.classList.toggle('active', state.skating);
  }

  setVisible(on: boolean): void {
    this.visible = on;
    this.root.classList.toggle('visible', on);
    document.body.classList.toggle('touch-play', on);
    if (on) this.showHintOnce();
    if (!on) {
      this.stickId = null;
      this.lookId = null;
      this.input.touchMove.x = 0;
      this.input.touchMove.z = 0;
      this.input.touchSprint = false;
      this.input.touchCrouch = false;
      this.input.touchLean = 0;
      this.knob.style.transform = 'translate(-50%, -50%)';
      this.setDrawer(false);
    }
  }

  sync(playing: boolean): void {
    this.setVisible(playing && this.armed);
  }

  private showHintOnce(): void {
    if (this.hintArmed || !this.hint) return;
    this.hintArmed = true;
    this.hint.hidden = false;
    this.hint.style.display = '';
    window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => {
      this.hint?.remove();
      this.hint = null;
    }, 4200);
  }

  private setDrawer(open: boolean): void {
    this.drawerOpen = open;
    this.drawer.hidden = !open;
    this.root.classList.toggle('drawer-open', open);
    const btn = this.root.querySelector('#touch-drawer-btn');
    if (btn) btn.textContent = open ? 'HIDE' : 'MORE';
  }

  private bind(): void {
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

    this.look.addEventListener('pointerdown', (ev) => {
      const e = ev as PointerEvent;
      this.lookId = e.pointerId;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      try {
        this.look.setPointerCapture(e.pointerId);
      } catch {
        // Synthetic test events are not active pointers.
      }
    });
    this.look.addEventListener('pointermove', (ev) => {
      const e = ev as PointerEvent;
      if (e.pointerId !== this.lookId) return;
      const dx = e.clientX - this.lookX;
      const dy = e.clientY - this.lookY;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      this.applyLook(dx, dy);
    });
    const endLook = (ev: Event) => {
      const e = ev as PointerEvent;
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    this.look.addEventListener('pointerup', endLook);
    this.look.addEventListener('pointercancel', endLook);

    this.root.querySelectorAll('button').forEach((btn) => {
      const act = btn.getAttribute('data-act');
      const hold = act === 'crouch' || act === 'leanL' || act === 'leanR';
      btn.addEventListener('pointerdown', (ev) => {
        const e = ev as PointerEvent;
        e.preventDefault();
        e.stopPropagation();
        if (act === 'boost') {
          this.boostHeld = true;
          if (!this.hasBoard && !this.skating) this.input.touchSprint = true;
          this.boostBtn.classList.add('held');
          return;
        }
        if (act === 'crouch') this.input.touchCrouch = true;
        if (act === 'leanL') this.input.touchLean = -1;
        if (act === 'leanR') this.input.touchLean = 1;
        if (act === 'jump') this.input.jumpPressed = true;
        if (act === 'attack') this.input.attackPressed = true;
        if (act === 'action') this.input.interactPressed = true;
        if (act === 'lift') this.input.pickpocketPressed = true;
        if (act === 'crew') this.input.recruitPressed = true;
        if (act === 'use') this.input.usePressed = true;
        if (act === 'pause') this.input.pausePressed = true;
        if (act === 'inv') {
          this.input.inventoryPressed = true;
          this.setDrawer(false);
        }
        if (act === 'drawer') this.setDrawer(!this.drawerOpen);
        if (act === 'drawer-close') this.setDrawer(false);
      });
      if (act === 'boost') {
        const endBoost = () => {
          if (!this.boostHeld) return;
          this.boostHeld = false;
          this.input.touchSprint = false;
          this.boostBtn.classList.remove('held');
          if (this.hasBoard) this.input.skatePressed = true;
        };
        btn.addEventListener('pointerup', endBoost);
        btn.addEventListener('pointercancel', endBoost);
      }
      if (hold) {
        const clear = () => {
          if (act === 'crouch') this.input.touchCrouch = false;
          if (act === 'leanL' || act === 'leanR') this.input.touchLean = 0;
        };
        btn.addEventListener('pointerup', clear);
        btn.addEventListener('pointercancel', clear);
        btn.addEventListener('pointerleave', clear);
      }
    });
  }

  private applyLook(dx: number, dy: number): void {
    const rect = this.look.getBoundingClientRect();
    const lookW = Math.max(1, rect.width);
    const lookH = Math.max(1, rect.height);
    const yawRad = ((FULL_SWIPE_DEG * Math.PI) / 180) * this.sensitivity;
    const pitchRad = PITCH_RANGE * this.sensitivity;
    this.input.mouseDX += dx * (yawRad / lookW / MOUSE_YAW);
    this.input.mouseDY += dy * (pitchRad / lookH / MOUSE_PITCH);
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

function actionLabel(prompt: string | null): string {
  if (!prompt) return 'ACTION';
  const text = prompt.toLowerCase();
  if (text.includes('shop') || text.includes('clip joint') || text.includes('back room') || text.includes('fade')) {
    return 'SHOP';
  }
  if (text.includes('skateboard')) return 'TAKE';
  if (text.includes('stash')) return 'STASH';
  if (text.includes('sell scrap')) return 'SELL';
  if (text.includes('grab') || text.includes('pick up') || text.includes('pocket')) return 'GRAB';
  if (text.includes('talk') || text.includes('sell product')) return 'TALK';
  return 'ACTION';
}
