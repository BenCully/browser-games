import { PERKS, PERK_LANE_LABEL, type PerkDef, type PerkId } from '../data/perks';
import { xpForLevel } from '../data/perks';
import type { GameSettings, GfxMode } from '../game/Look';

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
  private tape: HTMLElement | null = null;
  private tapeTimeEl: HTMLElement | null = null;
  private lastTapeSec = -1;
  private lastTapeVisible = false;
  private settingsFromPause = false;
  private settingsState: GameSettings = { gfx: 'full', profanity: true, touchSens: 1 };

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
  }

  setTapeTime(seconds: number, visible: boolean): void {
    if (!this.tape) return;
    const s = Math.floor(seconds);
    if (s === this.lastTapeSec && visible === this.lastTapeVisible) return;
    this.lastTapeSec = s;
    this.lastTapeVisible = visible;
    this.tape.classList.toggle('visible', visible);
    const hh = String(Math.floor(s / 3600)).padStart(2, '0');
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    if (this.tapeTimeEl) this.tapeTimeEl.textContent = `${hh}:${mm}:${ss}`;
  }

  showHud(on: boolean): void {
    this.hud.classList.toggle('visible', on);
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
    window.clearTimeout((this.speech as HTMLElement & { _t?: number })._t);
    (this.speech as HTMLElement & { _t?: number })._t = window.setTimeout(() => {
      this.speech.classList.remove('visible');
    }, ms);
  }

  hideSpeech(): void {
    window.clearTimeout((this.speech as HTMLElement & { _t?: number })._t);
    this.speech.classList.remove('visible');
  }

  speechVisible(): boolean {
    return this.speech.classList.contains('visible');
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
  }

  showTitle(hasSave: boolean): void {
    this.overlayKind = 'title';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'controls';
    this.overlay.classList.add('visible');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.6rem">CONTROLS</p>
      <p class="subtitle">Don't get cute. Get moving.</p>
      <ul class="controls-list">
        <li><span>Move</span><kbd>WASD</kbd></li>
        <li><span>Look</span><kbd>Mouse</kbd></li>
        <li><span>Sprint</span><kbd>Shift</kbd></li>
        <li><span>Jump</span><kbd>Space</kbd></li>
        <li><span>Crouch</span><kbd>Alt / Option / Cmd / C / Ctrl</kbd></li>
        <li><span>Lean left / right</span><kbd>Q / E</kbd></li>
        <li><span>Interact / talk / loot / stash</span><kbd>F</kbd></li>
        <li><span>Attack</span><kbd>Click</kbd></li>
        <li><span>Pickpocket</span><kbd>G</kbd></li>
        <li><span>Use product</span><kbd>X</kbd></li>
        <li><span>Recruit / crew orders</span><kbd>R</kbd></li>
        <li><span>Skateboard</span><kbd>B</kbd></li>
        <li><span>Inventory</span><kbd>I / Tab</kbd></li>
        <li><span>Pause</span><kbd>Esc</kbd></li>
        <li><span>Mobile</span><kbd>Stick, right-side look, ACTION / HIT / JUMP / RUN</kbd></li>
        <li><span>Mobile extras</span><kbd>MORE: bag, use, crew, lift, crouch, lean, pause</kbd></li>
      </ul>
      <div class="btn-row">
        <button class="btn" id="btn-back">${fromPause ? 'Back' : 'Back to Title'}</button>
      </div>
    `;
    this.card.querySelector('#btn-back')!.addEventListener('click', () => this.onBackTitle?.());
  }

  showPause(): void {
    this.overlayKind = 'pause';
    this.overlay.classList.add('visible');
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

  showGameOver(reason: string): void {
    this.overlayKind = 'gameover';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'levelup';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'encounter';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'stash';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'gunshop';
    this.overlay.classList.add('visible');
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
    this.overlayKind = kind;
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'inventory';
    this.overlay.classList.add('visible');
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
    this.overlayKind = 'settings';
    this.overlay.classList.add('visible');
    this.card.innerHTML = `
      <p class="logo" style="font-size:2.6rem">SETTINGS</p>
      <p class="subtitle">Tape deck options</p>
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
        <span>Touch look <strong id="touch-sens-val">${settings.touchSens.toFixed(1)}</strong></span>
        <input id="touch-sens" type="range" min="0.5" max="2" step="0.1" value="${settings.touchSens}" />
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
    const sens = this.card.querySelector('#touch-sens') as HTMLInputElement;
    const sensVal = this.card.querySelector('#touch-sens-val')!;
    sens.addEventListener('input', () => {
      this.settingsState.touchSens = Number(sens.value);
      sensVal.textContent = this.settingsState.touchSens.toFixed(1);
      this.onSettingsChange?.(this.settingsState);
    });
    this.card.querySelector('#btn-back')!.addEventListener('click', () => this.onBackTitle?.());
  }

  availablePerks(ranks: Partial<Record<PerkId, number>>): PerkDef[] {
    return PERKS.filter((p) => (ranks[p.id] ?? 0) < p.maxRank);
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
