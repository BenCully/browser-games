import type { Input } from '../game/Input';

export function wantsTouch(): boolean {
  if (typeof window === 'undefined') return false;
  if (new URLSearchParams(window.location.search).has('touch')) return true;
  return window.matchMedia('(pointer: coarse)').matches;
}

export interface TouchPlayState {
  prompt: string | null;
  hasBoard: boolean;
  skating: boolean;
}

const FULL_SWIPE_DEG = 150;
const MOUSE_YAW = 0.0024;
const MOUSE_PITCH = 0.002;
const PITCH_RANGE = 1.1;
const SKATE_TAP_MS = 220;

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
  private lookW = 1;
  private lookH = 1;
  private sensitivity = 1;
  private hasBoard = false;
  private skating = false;
  private boostId: number | null = null;
  private boostHeld = false;
  private boostDownAt = 0;
  private boostHoldTimer = 0;
  private crouchId: number | null = null;
  private leanLId: number | null = null;
  private leanRId: number | null = null;
  private hintTimer = 0;
  private hintArmed = false;
  private lastTouchAt = 0;
  visible = false;
  armed = false;
  drawerOpen = false;
  onModeChange: (() => void) | null = null;

  constructor(parent: HTMLElement, input: Input) {
    this.input = input;
    this.root = document.createElement('div');
    this.root.className = 'touch-ui';
    this.root.innerHTML = `
      <div class="touch-stick" id="touch-stick"><div class="touch-knob" id="touch-knob"></div></div>
      <div class="touch-look" id="touch-look"></div>
      <div class="touch-holds" id="touch-holds">
        <button type="button" data-act="crouch">LOW</button>
        <button type="button" data-act="leanL">LN L</button>
        <button type="button" data-act="leanR">LN R</button>
      </div>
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
        <button type="button" data-act="pause">II</button>
        <button type="button" data-act="mute" id="touch-mute">MUTE</button>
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
    this.applyDeviceClass();
    this.setVisible(false);
    window.addEventListener('pointerdown', this.onGlobalPointer, true);
    window.addEventListener('pointerup', this.onGlobalPointerEnd);
    window.addEventListener('pointercancel', this.onGlobalPointerEnd);
    window.addEventListener('resize', this.cacheLookRect);
    window.addEventListener('blur', this.resetInputs);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  setSensitivity(value: number): void {
    this.sensitivity = Number.isFinite(value) ? Math.min(2, Math.max(0.5, value)) : 1;
  }

  setMuted(muted: boolean): void {
    const btn = this.root.querySelector('#touch-mute');
    if (btn) btn.textContent = muted ? 'UNMUTE' : 'MUTE';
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
    this.input.touchPlay = on;
    if (on) {
      this.showHintOnce();
      this.cacheLookRect();
    }
    if (!on) this.resetInputs();
  }

  sync(playing: boolean): void {
    this.setVisible(playing && this.armed);
  }

  private applyDeviceClass(): void {
    document.body.classList.toggle('touch-device', this.armed);
  }

  private onGlobalPointer = (ev: Event): void => {
    const e = ev as PointerEvent;
    if (e.pointerType === 'touch') {
      this.lastTouchAt = performance.now();
      if (!this.armed) {
        this.armed = true;
        this.applyDeviceClass();
        this.onModeChange?.();
      }
      return;
    }
    if (e.pointerType !== 'mouse') return;
    if (wantsTouch()) return;
    if (performance.now() - this.lastTouchAt < 800) return;
    if (!this.armed) return;
    this.armed = false;
    this.applyDeviceClass();
    this.setVisible(false);
    this.onModeChange?.();
  };

  private onGlobalPointerEnd = (ev: Event): void => {
    const e = ev as PointerEvent;
    if (e.pointerId === this.boostId) this.endBoost(e.type === 'pointercancel');
    if (e.pointerId === this.crouchId) this.endCrouch();
    if (e.pointerId === this.leanLId || e.pointerId === this.leanRId) this.endLean(e.pointerId);
  };

  private onVisibility = (): void => {
    if (document.hidden) this.resetInputs();
  };

  private resetInputs = (): void => {
    this.stickId = null;
    this.lookId = null;
    this.input.touchMove.x = 0;
    this.input.touchMove.z = 0;
    this.input.touchSprint = false;
    this.input.touchCrouch = false;
    this.input.touchLean = 0;
    this.boostHeld = false;
    this.boostId = null;
    this.crouchId = null;
    this.leanLId = null;
    this.leanRId = null;
    window.clearTimeout(this.boostHoldTimer);
    this.boostBtn.classList.remove('held');
    this.knob.style.transform = 'translate(-50%, -50%)';
    this.setDrawer(false);
  };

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

  private cacheLookRect = (): void => {
    const rect = this.look.getBoundingClientRect();
    this.lookW = Math.max(1, rect.width);
    this.lookH = Math.max(1, rect.height);
  };

  private bind(): void {
    this.stick.addEventListener('pointerdown', (ev) => {
      const e = ev as PointerEvent;
      e.preventDefault();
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
      e.preventDefault();
      this.lookId = e.pointerId;
      this.lookX = e.clientX;
      this.lookY = e.clientY;
      this.cacheLookRect();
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
      btn.addEventListener('pointerdown', (ev) => {
        const e = ev as PointerEvent;
        e.preventDefault();
        e.stopPropagation();
        try {
          btn.setPointerCapture(e.pointerId);
        } catch {
          // Synthetic test events are not active pointers.
        }
        if (act === 'boost') {
          this.beginBoost(e.pointerId);
          return;
        }
        if (act === 'crouch') {
          this.crouchId = e.pointerId;
          this.input.touchCrouch = true;
          return;
        }
        if (act === 'leanL') {
          this.leanLId = e.pointerId;
          this.syncLean();
          return;
        }
        if (act === 'leanR') {
          this.leanRId = e.pointerId;
          this.syncLean();
          return;
        }
        if (act === 'jump') this.input.jumpPressed = true;
        if (act === 'attack') this.input.attackPressed = true;
        if (act === 'action') this.input.interactPressed = true;
        if (act === 'lift') this.input.pickpocketPressed = true;
        if (act === 'crew') this.input.recruitPressed = true;
        if (act === 'use') this.input.usePressed = true;
        if (act === 'pause') this.input.pausePressed = true;
        if (act === 'mute') this.input.mutePressed = true;
        if (act === 'inv') {
          this.input.inventoryPressed = true;
          this.setDrawer(false);
        }
        if (act === 'drawer') this.setDrawer(!this.drawerOpen);
        if (act === 'drawer-close') this.setDrawer(false);
      });
      if (act === 'boost') {
        btn.addEventListener('pointerup', (ev) => {
          if ((ev as PointerEvent).pointerId === this.boostId) this.endBoost(false);
        });
        btn.addEventListener('pointercancel', (ev) => {
          if ((ev as PointerEvent).pointerId === this.boostId) this.endBoost(true);
        });
      }
      if (act === 'crouch' || act === 'leanL' || act === 'leanR') {
        const clear = (ev: Event) => {
          const id = (ev as PointerEvent).pointerId;
          if (act === 'crouch' && id === this.crouchId) this.endCrouch();
          if ((act === 'leanL' || act === 'leanR') && (id === this.leanLId || id === this.leanRId)) this.endLean(id);
        };
        btn.addEventListener('pointerup', clear);
        btn.addEventListener('pointercancel', clear);
      }
    });
  }

  private beginBoost(pointerId: number): void {
    this.boostId = pointerId;
    this.boostHeld = true;
    this.boostDownAt = performance.now();
    this.boostBtn.classList.add('held');
    window.clearTimeout(this.boostHoldTimer);
    if (!this.hasBoard) {
      this.input.touchSprint = true;
      return;
    }
    this.boostHoldTimer = window.setTimeout(() => {
      if (this.boostHeld && this.hasBoard) this.input.touchSprint = true;
    }, SKATE_TAP_MS);
  }

  private endBoost(cancelled: boolean): void {
    if (!this.boostHeld) return;
    const heldMs = performance.now() - this.boostDownAt;
    this.boostHeld = false;
    this.boostId = null;
    window.clearTimeout(this.boostHoldTimer);
    this.input.touchSprint = false;
    this.boostBtn.classList.remove('held');
    if (!cancelled && this.hasBoard && heldMs < SKATE_TAP_MS) this.input.skatePressed = true;
  }

  private endCrouch(): void {
    this.crouchId = null;
    this.input.touchCrouch = false;
  }

  private endLean(pointerId: number): void {
    if (pointerId === this.leanLId) this.leanLId = null;
    if (pointerId === this.leanRId) this.leanRId = null;
    this.syncLean();
  }

  private syncLean(): void {
    if (this.leanLId != null && this.leanRId == null) this.input.touchLean = -1;
    else if (this.leanRId != null && this.leanLId == null) this.input.touchLean = 1;
    else this.input.touchLean = 0;
  }

  private applyLook(dx: number, dy: number): void {
    const yawRad = ((FULL_SWIPE_DEG * Math.PI) / 180) * this.sensitivity;
    const pitchRad = PITCH_RANGE * this.sensitivity;
    this.input.mouseDX += dx * (yawRad / this.lookW / MOUSE_YAW);
    this.input.mouseDY += dy * (pitchRad / this.lookH / MOUSE_PITCH);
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
    this.input.touchMove.x = -dx;
    this.input.touchMove.z = dy;
    this.knob.style.transform = `translate(calc(-50% + ${dx * 28}px), calc(-50% + ${dy * 28}px))`;
  }
}

function actionLabel(prompt: string | null): string {
  if (!prompt) return 'ACTION';
  const text = prompt.split(' · ')[0]!.toLowerCase();
  if (text.includes('stick up') || text.includes('corner store')) return 'ROB';
  if (text.includes('sell scrap') || text.includes('sell product')) return 'SELL';
  if (text.includes('shop') || text.includes('clip joint') || text.includes('back room') || text.includes('fade')) {
    return 'SHOP';
  }
  if (text.includes('skateboard')) return 'TAKE';
  if (text.includes('stash')) return 'STASH';
  if (text.includes('grab') || text.includes('pick up') || text.includes('pocket')) return 'GRAB';
  if (text.includes('talk')) return 'TALK';
  return 'ACTION';
}
