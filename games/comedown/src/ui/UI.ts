import { PERKS, PERK_LANE_LABEL, type PerkDef, type PerkId } from '../data/perks';
import { xpForLevel } from '../data/perks';
import { clampMouseSens, clampTouchSens, clampVolume, defaultSettings, type GameSettings, type GfxMode } from '../game/Look';
import {
  compassSlot,
  headingFromYaw,
  relativeBearing,
  spreadCompassSlots,
  visibleCompassMarks,
  wrapAngle,
  type CompassMark,
  type CompassSlot,
  type OnboardingTicks,
} from '../game/wayfind';

export type OverlayKind =
  | 'title'
  | 'controls'
  | 'pause'
  | 'gameover'
  | 'levelup'
  | 'encounter'
  | 'stash'
  | 'settings'
  | 'gunshop'
  | 'bodega'
  | 'trap'
  | 'barber'
  | 'inventory'
  | 'dawn'
  | 'none';

export interface HudState {
  hp: number;
  maxHp: number;
  armor: number;
  maxArmor: number;
  xp: number;
  level: number;
  cash: number;
  product: number;
  scrap: number;
  heat: number;
  weapon: string;
  gang: number;
  stamina: number;
  maxStamina: number;
  ammo: number | null;
  highLeft: number;
}

export class UI {
  readonly root: HTMLElement;
  private hud: HTMLElement;
  private overlay: HTMLElement;
  private card: HTMLElement;
  private prompt: HTMLElement;
  private speech: HTMLElement;
  private toast: HTMLElement;
  private fade: HTMLElement;
  private heatBanner: HTMLElement;
  private hpFill: HTMLElement;
  private armorFill: HTMLElement;
  private xpFill: HTMLElement;
  private hpVal: HTMLElement;
  private armorVal: HTMLElement;
  private xpVal: HTMLElement;
  private staFill: HTMLElement;
  private staVal: HTMLElement;
  private meta: HTMLElement;
  overlayKind: OverlayKind = 'title';
  private fadeSeq = 0;

  onNewGame: (() => void) | null = null;
  onContinue: (() => void) | null = null;
  onResume: (() => void) | null = null;
  onRestart: (() => void) | null = null;
  onShowControls: (() => void) | null = null;
  onBackTitle: (() => void) | null = null;
  onPerk: ((id: PerkId) => void) | null = null;
  onEncounterChoice: ((choice: string) => void) | null = null;
  onStashAction: ((action: string) => void) | null = null;
  onGunShop: ((choice: string) => void) | null = null;
  onBodega: ((choice: string) => void) | null = null;
  onTrap: ((choice: string) => void) | null = null;
  onBarber: ((choice: string) => void) | null = null;
  onInventory: ((choice: string) => void) | null = null;
  onShowSettings: (() => void) | null = null;
  onSettingsChange: ((settings: GameSettings) => void) | null = null;
  onMuteToggle: (() => void) | null = null;
  onDismissOnboarding: (() => void) | null = null;
  onDawnContinue: (() => void) | null = null;
  onDawnTitle: (() => void) | null = null;
  private tape: HTMLElement | null = null;
  private tapeTimeEl: HTMLElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private lastTapeLabel = '';
  private lastTapeVisible = false;
  private settingsFromPause = false;
  private settingsState: GameSettings = defaultSettings();
  private speechHeld = false;
  private compass: HTMLElement | null = null;
  private compassMarksEl: HTMLElement | null = null;
  private nightCheck: HTMLElement | null = null;
  private lastCompassKey = '';
  private lastOnboardKey = '';
  private compassCards = new Map<string, HTMLElement>();
  private compassMarkEls = new Map<string, HTMLElement>();

  constructor(root: HTMLElement) {
    this.root = root;
    root.innerHTML = `
      <div class="vignette"></div>
      <div class="tape-hud" id="tape">
        <span class="rec">● REC</span>
        <span>SP</span>
        <span>BODYCAM 04</span>
        <span id="tape-time">00:00:00</span>
      </div>
      <div class="hud" id="hud">
        <div class="compass" id="compass" aria-hidden="true">
          <div class="compass-window">
            <div class="compass-marks" id="compass-marks"></div>
            <div class="compass-caret"></div>
          </div>
        </div>
        <div class="night-check" id="night-check">
          <div class="night-check-head">
            <span>FIRST NIGHT</span>
            <button type="button" class="night-check-x" id="night-check-x" aria-label="Dismiss first-night checklist">×</button>
          </div>
          <ul>
            <li data-tick="dealer">Find a dealer</li>
            <li data-tick="money">Make some money</li>
            <li data-tick="owl">Hit Owl Mart</li>
            <li data-tick="dawn">Survive till dawn</li>
          </ul>
        </div>
        <div class="hud-top">
          <div class="bars">
            <div class="bar-row"><span>HP</span><div class="bar-track"><div class="bar-fill hp" id="hp-fill"></div></div><span id="hp-val">0</span></div>
            <div class="bar-row"><span>ARM</span><div class="bar-track"><div class="bar-fill armor" id="armor-fill"></div></div><span id="armor-val">0</span></div>
            <div class="bar-row"><span>XP</span><div class="bar-track"><div class="bar-fill xp" id="xp-fill"></div></div><span id="xp-val">1</span></div>
            <div class="bar-row"><span>STA</span><div class="bar-track"><div class="bar-fill sta" id="sta-fill"></div></div><span id="sta-val">0</span></div>
          </div>
          <div class="meta-chip" id="meta"></div>
        </div>
        <div class="crosshair"></div>
        <div class="prompt" id="prompt"></div>
        <div class="heat-banner" id="heat">WANTED</div>
        <button type="button" class="hud-mute" id="hud-mute" aria-label="Mute audio">SND</button>
      </div>
      <div class="speech" id="speech"><div class="who" id="speech-who"></div><div class="line" id="speech-line"></div></div>
      <div class="toast" id="toast"></div>
      <div class="overlay" id="overlay"><div class="card" id="card"></div></div>
      <div class="fade-black" id="fade"></div>
    `;
    this.hud = root.querySelector('#hud')!;
    this.overlay = root.querySelector('#overlay')!;
    this.card = root.querySelector('#card')!;
    this.prompt = root.querySelector('#prompt')!;
    this.speech = root.querySelector('#speech')!;
    this.toast = root.querySelector('#toast')!;
    this.fade = root.querySelector('#fade')!;
    this.heatBanner = root.querySelector('#heat')!;
    this.hpFill = root.querySelector('#hp-fill')!;
    this.armorFill = root.querySelector('#armor-fill')!;
    this.xpFill = root.querySelector('#xp-fill')!;
    this.hpVal = root.querySelector('#hp-val')!;
    this.armorVal = root.querySelector('#armor-val')!;
    this.xpVal = root.querySelector('#xp-val')!;
    this.staFill = root.querySelector('#sta-fill')!;
    this.staVal = root.querySelector('#sta-val')!;
    this.meta = root.querySelector('#meta')!;
    this.tape = root.querySelector('#tape')!;
    this.tapeTimeEl = root.querySelector('#tape-time');
    this.muteBtn = root.querySelector('#hud-mute');
    this.compass = root.querySelector('#compass');
    this.compassMarksEl = root.querySelector('#compass-marks');
    this.nightCheck = root.querySelector('#night-check');
    this.muteBtn?.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.onMuteToggle?.();
      this.muteBtn?.blur();
    });
    root.querySelector('#night-check-x')?.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.onDismissOnboarding?.();
    });
  }

  setTapeTime(seconds: number, visible: boolean): void {
    const s = Math.floor(seconds);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    this.setTapeLabel(`${hh}:${mm}:${ss}`, visible);
  }

  setTapeLabel(label: string, visible: boolean): void {
    if (!this.tape) return;
    if (label === this.lastTapeLabel && visible === this.lastTapeVisible) return;
    this.lastTapeLabel = label;
    this.lastTapeVisible = visible;
    this.tape.classList.toggle('visible', visible);
    if (this.tapeTimeEl) this.tapeTimeEl.textContent = label;
  }

  showHud(on: boolean): void {
    this.hud.classList.toggle('visible', on);
    if (!on) {
      this.compass?.classList.remove('visible');
      this.nightCheck?.classList.remove('visible');
      this.lastCompassKey = '';
      this.lastOnboardKey = '';
    }
  }

  updateCompass(yaw: number, px: number, pz: number, marks: CompassMark[]): void {
    if (!this.compass || !this.compassMarksEl) return;
    this.compass.classList.add('visible');
    this.ensureCompassNodes();
    const heading = headingFromYaw(yaw);
    const visible = visibleCompassMarks(marks, px, pz);
    const key = `${heading.toFixed(3)}:${px.toFixed(2)}:${pz.toFixed(2)}:${visible.map((m) => m.id).join(',')}`;
    if (key === this.lastCompassKey) return;
    this.lastCompassKey = key;
    const cards: Array<[string, number]> = [
      ['N', 0],
      ['E', Math.PI / 2],
      ['S', Math.PI],
      ['W', -Math.PI / 2],
    ];
    for (const [label, angle] of cards) {
      const el = this.compassCards.get(label);
      if (!el) continue;
      const rel = wrapAngle(angle - heading);
      const slot = compassSlot(rel);
      el.style.display = slot.edge ? 'none' : '';
      el.style.left = `${slot.left.toFixed(2)}%`;
    }
    const slots: CompassSlot[] = visible.map((mark) => {
      const rel = relativeBearing(heading, px, pz, mark.x, mark.z);
      const slot = compassSlot(rel);
      return { id: mark.id, label: mark.label, kind: mark.kind, left: slot.left, edge: slot.edge };
    });
    const laid = spreadCompassSlots(slots);
    const shown = new Set(laid.map((slot) => slot.id));
    for (const [id, el] of this.compassMarkEls) {
      if (!shown.has(id)) el.style.display = 'none';
    }
    for (const slot of laid) {
      const el = this.compassMarkEls.get(slot.id);
      if (!el) continue;
      el.style.display = '';
      el.style.left = `${slot.left.toFixed(2)}%`;
      el.textContent = slot.label;
      el.className = `compass-mark ${slot.kind}${slot.edge ? ' edge' : ''}`;
      el.setAttribute('data-mark', slot.id);
    }
  }

  private ensureCompassNodes(): void {
    if (!this.compassMarksEl || this.compassCards.size) return;
    for (const label of ['N', 'E', 'S', 'W']) {
      const el = document.createElement('span');
      el.className = 'compass-card';
      el.textContent = label;
      this.compassMarksEl.appendChild(el);
      this.compassCards.set(label, el);
    }
    for (const id of ['owl', 'clip', 'trap', 'fade', 'stash', 'quest']) {
      const el = document.createElement('span');
      el.className = 'compass-mark shop';
      el.setAttribute('data-mark', id);
      el.style.display = 'none';
      this.compassMarksEl.appendChild(el);
      this.compassMarkEls.set(id, el);
    }
  }

  updateOnboarding(ticks: OnboardingTicks, visible: boolean): void {
    if (!this.nightCheck) return;
    const key = `${visible}:${ticks.dealer}:${ticks.money}:${ticks.owl}:${ticks.dawn}`;
    if (key === this.lastOnboardKey) return;
    this.lastOnboardKey = key;
    this.nightCheck.classList.toggle('visible', visible);
    for (const id of ['dealer', 'money', 'owl', 'dawn'] as const) {
      this.nightCheck.querySelector(`[data-tick="${id}"]`)?.classList.toggle('done', ticks[id]);
    }
  }

  onboardingVisible(): boolean {
    return !!this.nightCheck?.classList.contains('visible');
  }

  compassVisible(): boolean {
    return !!this.compass?.classList.contains('visible');
  }

  setMuted(muted: boolean): void {
    if (!this.muteBtn) return;
    this.muteBtn.textContent = muted ? 'MUTE' : 'SND';
    this.muteBtn.classList.toggle('muted', muted);
    this.muteBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
    this.muteBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
  }

  setLowHp(on: boolean): void {
    this.root.classList.toggle('low-hp', on);
  }

  updateHud(s: HudState): void {
    this.hpFill.style.transform = `scaleX(${Math.max(0, s.hp / s.maxHp)})`;
    this.armorFill.style.transform = `scaleX(${s.maxArmor > 0 ? s.armor / s.maxArmor : 0})`;
    const prev = xpForLevel(s.level);
    const next = xpForLevel(s.level + 1);
    const t = next > prev ? (s.xp - prev) / (next - prev) : 1;
    this.xpFill.style.transform = `scaleX(${Math.max(0, Math.min(1, t))})`;
    this.hpVal.textContent = `${Math.ceil(s.hp)}`;
    this.armorVal.textContent = `${Math.ceil(s.armor)}`;
    this.xpVal.textContent = `L${s.level}`;
    this.staFill.style.transform = `scaleX(${Math.max(0, s.stamina / s.maxStamina)})`;
    this.staVal.textContent = `${Math.ceil(s.stamina)}`;
    this.meta.innerHTML = `
      CASH <strong>$${Math.floor(s.cash)}</strong><br/>
      PRODUCT <strong>${s.product}</strong> · SCRAP <strong>${s.scrap}</strong><br/>
      WEAPON <strong>${s.weapon}</strong>${s.ammo === null ? '' : ` · AMMO <strong>${s.ammo}</strong>`} · HEAT <strong>${Math.floor(s.heat)}</strong><br/>
      CREW <strong>${s.gang}</strong>${
        s.highLeft > 0 ? `<br/>HIGH <strong>${Math.ceil(s.highLeft)}s</strong>` : ''
      }
    `;
    this.heatBanner.classList.toggle('visible', s.heat >= 35);
    this.setLowHp(s.hp < 28);
  }

  setPrompt(text: string | null): void {
    if (!text) {
      this.prompt.classList.remove('visible');
      return;
    }
    this.prompt.textContent = text;
    this.prompt.classList.add('visible');
  }

  showSpeech(who: string, line: string, ms = 3200): void {
    const whoEl = this.speech.querySelector('#speech-who')!;
    const lineEl = this.speech.querySelector('#speech-line')!;
    whoEl.textContent = who;
    lineEl.textContent = line;
    this.speech.classList.add('visible');
    this.syncSpeechHold();
    window.clearTimeout((this.speech as HTMLElement & { _t?: number })._t);
    (this.speech as HTMLElement & { _t?: number })._t = window.setTimeout(() => {
      this.speech.classList.remove('visible');
    }, ms);
  }

  hideSpeech(): void {
    window.clearTimeout((this.speech as HTMLElement & { _t?: number })._t);
    this.speech.classList.remove('visible');
    this.syncSpeechHold();
  }

  speechVisible(): boolean {
    return this.speech.classList.contains('visible') && !this.speechHeld;
  }

  speechOccluded(): boolean {
    return this.speechHeld && this.speech.classList.contains('visible');
  }

  private setModalOpen(on: boolean): void {
    this.root.classList.toggle('modal-open', on);
    this.speechHeld = on;
    this.syncSpeechHold();
  }

  private syncSpeechHold(): void {
    this.speech.classList.toggle('held', this.speechHeld);
  }

  speechText(): { who: string; line: string } {
    return {
      who: this.speech.querySelector('#speech-who')?.textContent ?? '',
      line: this.speech.querySelector('#speech-line')?.textContent ?? '',
    };
  }

  toastMsg(text: string): void {
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = text;
    this.toast.appendChild(el);
    window.setTimeout(() => el.remove(), 2800);
  }

  clearFade(): void {
    this.fadeSeq += 1;
    this.fade.classList.remove('on');
  }

  async fadeBlack(holdMs: number, alive: () => boolean = () => true): Promise<boolean> {
    const seq = ++this.fadeSeq;
    this.fade.classList.add('on');
    await wait(700);
    if (seq !== this.fadeSeq || !alive()) {
      if (seq === this.fadeSeq) this.fade.classList.remove('on');
      return false;
    }
    await wait(holdMs);
    if (seq !== this.fadeSeq || !alive()) {
      if (seq === this.fadeSeq) this.fade.classList.remove('on');
      return false;
    }
    this.fade.classList.remove('on');
    await wait(700);
    if (seq !== this.fadeSeq || !alive()) return false;
    return true;
  }

  hideOverlay(): void {
    this.overlay.classList.remove('visible');
    this.overlayKind = 'none';
    this.card.classList.remove('settings-card');
    this.setModalOpen(false);
  }

  private revealOverlay(kind: OverlayKind): void {
    this.overlayKind = kind;
    this.overlay.classList.add('visible');
    if (kind !== 'settings') this.card.classList.remove('settings-card');
    this.setModalOpen(true);
  }

  showTitle(hasSave: boolean): void {
    this.revealOverlay('title');
    this.card.innerHTML = `
      <p class="logo">COMEDOWN</p>
      <p class="subtitle">O Block After Dark</p>
      <p class="blurb">Night on a run-down Chicago block. Your HP is the high — and it's leaving. Find a fix, scrape cash, and don't trust a smile on the corner.</p>
      <div class="btn-row">
        <button class="btn" id="btn-new">New Night</button>
        <button class="btn ghost" id="btn-continue" ${hasSave ? '' : 'disabled'}>Continue</button>
        <button class="btn ghost" id="btn-controls">Controls</button>
        <button class="btn ghost" id="btn-settings">Settings</button>
      </div>
    `;
    this.card.querySelector('#btn-new')!.addEventListener('click', () => this.onNewGame?.());
    this.card.querySelector('#btn-continue')!.addEventListener('click', () => this.onContinue?.());
    this.card.querySelector('#btn-controls')!.addEventListener('click', () => this.onShowControls?.());
    this.card.querySelector('#btn-settings')!.addEventListener('click', () => this.onShowSettings?.());
  }

  showControls(fromPause: boolean): void {
    this.revealOverlay('controls');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.6rem">CONTROLS</p>
      <p class="subtitle">Don't get cute. Get moving.</p>
      <ul class="controls-list">
        <li><span>Move</span><kbd>WASD</kbd></li>
        <li><span>Look</span><kbd>Mouse</kbd></li>
        <li><span>Sprint</span><kbd>Shift</kbd></li>
        <li><span>Jump</span><kbd>Space</kbd></li>
        <li><span>Crouch / step off board</span><kbd>Alt / Option / Cmd / C / Ctrl</kbd></li>
        <li><span>Lean left / right</span><kbd>Q / E</kbd></li>
        <li><span>Interact / talk / loot / stash</span><kbd>F</kbd></li>
        <li><span>Attack</span><kbd>Click</kbd></li>
        <li><span>Pickpocket</span><kbd>G</kbd></li>
        <li><span>Use product</span><kbd>X</kbd></li>
        <li><span>Recruit / crew orders</span><kbd>R</kbd></li>
        <li><span>Skateboard</span><kbd>B</kbd></li>
        <li><span>Inventory / close overlay</span><kbd>I / Tab</kbd></li>
        <li><span>Mute</span><kbd>M</kbd></li>
        <li><span>Pause / back</span><kbd>Esc</kbd></li>
        <li><span>Mobile</span><kbd>Stick, right-side look, ACTION / HIT / JUMP / RUN</kbd></li>
        <li><span>Mobile extras</span><kbd>MORE: bag, use, crew, lift, mute, pause</kbd></li>
      </ul>
      <div class="btn-row">
        <button class="btn" id="btn-back">${fromPause ? 'Back' : 'Back to Title'}</button>
      </div>
    `;
    this.card.querySelector('#btn-back')!.addEventListener('click', () => this.onBackTitle?.());
  }

  showPause(): void {
    this.revealOverlay('pause');
    this.card.innerHTML = `
      <p class="logo" style="font-size:3rem">PAUSED</p>
      <p class="subtitle">The block can wait. Your HP cannot.</p>
      <div class="btn-row">
        <button class="btn" id="btn-resume">Resume</button>
        <button class="btn ghost" id="btn-controls">Controls</button>
        <button class="btn ghost" id="btn-settings">Settings</button>
        <button class="btn ghost" id="btn-restart">Restart Night</button>
      </div>
    `;
    this.card.querySelector('#btn-resume')!.addEventListener('click', () => this.onResume?.());
    this.card.querySelector('#btn-controls')!.addEventListener('click', () => this.onShowControls?.());
    this.card.querySelector('#btn-settings')!.addEventListener('click', () => this.onShowSettings?.());
    this.card.querySelector('#btn-restart')!.addEventListener('click', () => this.onRestart?.());
  }

  showDawn(stats: {
    night: number;
    cashEarned: number;
    bags: number;
    fights: number;
    xp: number;
    crew: number;
    line: string;
  }): void {
    this.revealOverlay('dawn');
    const cash = stats.cashEarned >= 0 ? `+$${stats.cashEarned}` : `-$${Math.abs(stats.cashEarned)}`;
    this.card.innerHTML = `
      <p class="logo" style="font-size:3.1rem">DAWN</p>
      <p class="subtitle">Night ${stats.night} survived · 6:00 AM</p>
      <div class="dawn-stats">
        <div><span>Cash earned</span><strong>${cash}</strong></div>
        <div><span>Bags moved</span><strong>${stats.bags}</strong></div>
        <div><span>Fights</span><strong>${stats.fights}</strong></div>
        <div><span>XP</span><strong>+${stats.xp}</strong></div>
        <div><span>Crew</span><strong>${stats.crew}</strong></div>
      </div>
      <p class="blurb">${stats.line}</p>
      <div class="btn-row">
        <button class="btn" id="btn-dawn-continue">Continue</button>
        <button class="btn ghost" id="btn-dawn-title">Title</button>
      </div>
    `;
    this.card.querySelector('#btn-dawn-continue')!.addEventListener('click', () => this.onDawnContinue?.());
    this.card.querySelector('#btn-dawn-title')!.addEventListener('click', () => this.onDawnTitle?.());
  }

  showGameOver(reason: string): void {
    this.revealOverlay('gameover');
    this.card.innerHTML = `
      <p class="logo" style="font-size:3.2rem">FLATLINE</p>
      <p class="subtitle">${reason}</p>
      <p class="blurb">The come-down won this round. The block will still be here. Unfortunately.</p>
      <div class="btn-row">
        <button class="btn" id="btn-restart">Try Again</button>
        <button class="btn ghost" id="btn-title">Title</button>
      </div>
    `;
    this.card.querySelector('#btn-restart')!.addEventListener('click', () => this.onRestart?.());
    this.card.querySelector('#btn-title')!.addEventListener('click', () => this.onBackTitle?.());
  }

  showLevelUp(level: number, choices: PerkDef[], ranks: Partial<Record<PerkId, number>>): void {
    this.revealOverlay('levelup');
    const items = choices
      .map((p) => {
        const rank = ranks[p.id] ?? 0;
        return `<button class="perk-item" data-perk="${p.id}" data-lane="${p.lane}">
          <span class="perk-lane">${PERK_LANE_LABEL[p.lane]}</span>
          <h3>${p.name} ${p.maxRank > 1 ? `(${rank}/${p.maxRank})` : ''}</h3>
          <p>${p.description}</p>
        </button>`;
      })
      .join('');
    this.card.innerHTML = `
      <p class="logo" style="font-size:3rem">LEVEL ${level}</p>
      <p class="subtitle">Pick one lane: economy, combat, or utility</p>
      <div>${items}</div>
    `;
    this.card.querySelectorAll('.perk-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.perk as PerkId;
        this.onPerk?.(id);
      });
    });
  }

  showEncounter(title: string, body: string, choices: Array<{ id: string; label: string }>): void {
    this.revealOverlay('encounter');
    const btns = choices
      .map((c) => `<button class="btn ${c.id === 'leave' ? 'ghost' : ''}" data-choice="${c.id}">${c.label}</button>`)
      .join('');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.4rem">${title}</p>
      <p class="blurb">${body}</p>
      <div class="btn-row">${btns}</div>
    `;
    this.card.querySelectorAll('[data-choice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = (btn as HTMLElement).dataset.choice!;
        this.onEncounterChoice?.(id);
      });
    });
  }

  showStash(
    cash: number,
    product: number,
    stashCash: number,
    stashProduct: number,
    stashWeapon: string | null = null,
    stashAmmo = 0,
  ): void {
    this.revealOverlay('stash');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.4rem">STASH SPOT</p>
      <p class="blurb">Pockets: $${Math.floor(cash)} · ${product} product<br/>Buried: $${Math.floor(stashCash)} · ${stashProduct} product<br/>Gun: ${stashWeapon ?? 'none'} · Ammo: ${stashAmmo}</p>
      <div class="btn-row">
        <button class="btn" data-stash="deposit">Bury Half</button>
        <button class="btn" data-stash="withdraw">Dig It Up</button>
        <button class="btn ghost" data-stash="leave">Leave</button>
      </div>
    `;
    this.card.querySelectorAll('[data-stash]').forEach((btn) => {
      btn.addEventListener('click', () => this.onStashAction?.((btn as HTMLElement).dataset.stash!));
    });
  }

  showGunShop(
    cash: number,
    level: number,
    rows: Array<{ id: string; label: string; locked: boolean }>,
  ): void {
    this.revealOverlay('gunshop');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.3rem">CLIP JOINT</p>
      <p class="blurb">Cash $${Math.floor(cash)} · Level ${level}. Carl sells steel, not sympathy.</p>
      <div class="btn-row">
        ${rows
          .map(
            (r) =>
              `<button class="btn ${r.locked ? 'ghost' : ''}" data-gun="${r.id}" ${r.locked ? 'disabled' : ''}>${r.label}</button>`,
          )
          .join('')}
        <button class="btn ghost" data-gun="leave">Leave</button>
      </div>
    `;
    this.card.querySelectorAll('[data-gun]').forEach((btn) => {
      btn.addEventListener('click', () => this.onGunShop?.((btn as HTMLElement).dataset.gun!));
    });
  }

  showBodega(cash: number, rows: Array<{ id: string; label: string; disabled?: boolean }>): void {
    this.showShopCard('bodega', 'OWL MART', `Cash $${Math.floor(cash)}. Snacks, smoke, and bad lottery math.`, rows, 'data-bodega', (id) =>
      this.onBodega?.(id),
    );
  }

  showTrap(cash: number, rows: Array<{ id: string; label: string }>): void {
    this.showShopCard('trap', 'BACK ROOM', `Cash $${Math.floor(cash)}. Cheaper bags. Same chance the smile is a badge.`, rows, 'data-trap', (id) =>
      this.onTrap?.(id),
    );
  }

  showBarber(cash: number, faded: boolean): void {
    this.showShopCard(
      'barber',
      'FADE OR DIE',
      `Cash $${Math.floor(cash)}. ${faded ? 'You already look expensive tonight.' : 'A fade makes the block take your cash more seriously.'}`,
      faded ? [] : [{ id: 'fade', label: 'Fresh fade $25 · better prices tonight' }],
      'data-barber',
      (id) => this.onBarber?.(id),
    );
  }

  private showShopCard(
    kind: OverlayKind,
    title: string,
    blurb: string,
    rows: Array<{ id: string; label: string; disabled?: boolean }>,
    attr: string,
    onPick: (id: string) => void,
  ): void {
    this.revealOverlay(kind);
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.3rem">${title}</p>
      <p class="blurb">${blurb}</p>
      <div class="btn-row">
        ${rows
          .map(
            (r) =>
              `<button class="btn ${r.disabled ? 'ghost' : ''}" ${attr}="${r.id}" ${r.disabled ? 'disabled' : ''}>${r.label}</button>`,
          )
          .join('')}
        <button class="btn ghost" ${attr}="leave">Leave</button>
      </div>
    `;
    this.card.querySelectorAll(`[${attr}]`).forEach((btn) => {
      btn.addEventListener('click', () => onPick((btn as HTMLElement).getAttribute(attr)!));
    });
  }

  showInventory(
    lines: string[],
    weapons: Array<{ id: string; label: string }>,
    items: Array<{ id: string; label: string }> = [],
  ): void {
    this.revealOverlay('inventory');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.3rem">POCKETS</p>
      <p class="blurb">${lines.join('<br/>')}</p>
      <div class="btn-row">
        ${weapons.map((w) => `<button class="btn" data-inv="${w.id}">${w.label}</button>`).join('')}
        ${items.map((item) => `<button class="btn" data-inv="item-${item.id}">${item.label}</button>`).join('')}
        <button class="btn ghost" data-inv="leave">Close</button>
      </div>
    `;
    this.card.querySelectorAll('[data-inv]').forEach((btn) => {
      btn.addEventListener('click', () => this.onInventory?.((btn as HTMLElement).dataset.inv!));
    });
  }

  showSettings(settings: GameSettings, fromPause: boolean): void {
    this.settingsState = { ...settings };
    this.settingsFromPause = fromPause;
    this.revealOverlay('settings');
    this.card.classList.add('settings-card');
    const pct = (v: number) => `${Math.round(v * 100)}`;
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.6rem">SETTINGS</p>
      <p class="subtitle">Tape deck options</p>
      <div class="settings-grid">
        <div class="settings-row">
          <span>Graphics</span>
          <div class="btn-row">
            <button class="btn ${settings.gfx === 'full' ? '' : 'ghost'}" data-gfx="full">Full</button>
            <button class="btn ${settings.gfx === 'low' ? '' : 'ghost'}" data-gfx="low">Low</button>
            <button class="btn ${settings.gfx === 'off' ? '' : 'ghost'}" data-gfx="off">Off</button>
          </div>
        </div>
        <div class="settings-row">
          <span>Profanity</span>
          <button class="btn" id="btn-profanity">PROFANITY ${settings.profanity ? 'ON' : 'OFF'}</button>
        </div>
        <div class="settings-row">
          <span>Mute</span>
          <button class="btn" id="btn-mute">${settings.muted ? 'MUTED' : 'SOUND ON'}</button>
        </div>
        <div class="settings-row settings-slider">
          <span>Master <strong id="master-vol-val">${pct(settings.masterVol)}</strong></span>
          <input id="master-vol" type="range" min="0" max="1" step="0.05" value="${settings.masterVol}" />
        </div>
        <div class="settings-row settings-slider">
          <span>SFX <strong id="sfx-vol-val">${pct(settings.sfxVol)}</strong></span>
          <input id="sfx-vol" type="range" min="0" max="1" step="0.05" value="${settings.sfxVol}" />
        </div>
        <div class="settings-row settings-slider">
          <span>Voice <strong id="voice-vol-val">${pct(settings.voiceVol)}</strong></span>
          <input id="voice-vol" type="range" min="0" max="1" step="0.05" value="${settings.voiceVol}" />
        </div>
        <div class="settings-row settings-slider">
          <span>Mouse look <strong id="mouse-sens-val">${settings.mouseSens.toFixed(1)}</strong></span>
          <input id="mouse-sens" type="range" min="0.4" max="2.5" step="0.1" value="${settings.mouseSens}" />
        </div>
        <div class="settings-row settings-slider">
          <span>Touch look <strong id="touch-sens-val">${settings.touchSens.toFixed(1)}</strong></span>
          <input id="touch-sens" type="range" min="0.5" max="2" step="0.1" value="${settings.touchSens}" />
        </div>
      </div>
      <div class="btn-row">
        <button class="btn" id="btn-back">Back</button>
      </div>
    `;
    this.card.querySelectorAll('[data-gfx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.settingsState.gfx = (btn as HTMLElement).dataset.gfx as GfxMode;
        this.onSettingsChange?.(this.settingsState);
        this.showSettings(this.settingsState, this.settingsFromPause);
      });
    });
    this.card.querySelector('#btn-profanity')!.addEventListener('click', () => {
      this.settingsState.profanity = !this.settingsState.profanity;
      this.onSettingsChange?.(this.settingsState);
      this.showSettings(this.settingsState, this.settingsFromPause);
    });
    this.card.querySelector('#btn-mute')!.addEventListener('click', () => {
      this.settingsState.muted = !this.settingsState.muted;
      this.onSettingsChange?.(this.settingsState);
      this.showSettings(this.settingsState, this.settingsFromPause);
    });
    this.bindSlider('#master-vol', '#master-vol-val', (v) => {
      this.settingsState.masterVol = clampVolume(v);
      return pct(this.settingsState.masterVol);
    });
    this.bindSlider('#sfx-vol', '#sfx-vol-val', (v) => {
      this.settingsState.sfxVol = clampVolume(v);
      return pct(this.settingsState.sfxVol);
    });
    this.bindSlider('#voice-vol', '#voice-vol-val', (v) => {
      this.settingsState.voiceVol = clampVolume(v);
      return pct(this.settingsState.voiceVol);
    });
    this.bindSlider('#mouse-sens', '#mouse-sens-val', (v) => {
      this.settingsState.mouseSens = clampMouseSens(v);
      return this.settingsState.mouseSens.toFixed(1);
    });
    this.bindSlider('#touch-sens', '#touch-sens-val', (v) => {
      this.settingsState.touchSens = clampTouchSens(v);
      return this.settingsState.touchSens.toFixed(1);
    });
    this.card.querySelector('#btn-back')!.addEventListener('click', () => this.onBackTitle?.());
  }

  syncSettingsMute(muted: boolean): void {
    this.settingsState.muted = muted;
    const btn = this.card.querySelector('#btn-mute');
    if (btn) btn.textContent = muted ? 'MUTED' : 'SOUND ON';
  }

  private bindSlider(inputSel: string, valueSel: string, apply: (value: number) => string): void {
    const input = this.card.querySelector(inputSel) as HTMLInputElement | null;
    const label = this.card.querySelector(valueSel);
    if (!input || !label) return;
    input.addEventListener('input', () => {
      label.textContent = apply(Number(input.value));
      this.onSettingsChange?.(this.settingsState);
    });
  }

  availablePerks(ranks: Partial<Record<PerkId, number>>): PerkDef[] {
    return PERKS.filter((p) => (ranks[p.id] ?? 0) < p.maxRank);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
