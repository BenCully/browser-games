import * as THREE from 'three';
import { AudioEngine } from '../audio/AudioEngine';
import { setVoiceMix, speak, stopSpeaking, unlockSpeech, voiceMixValue } from '../audio/Voice';
import { lineType, pickLine } from '../data/lines';
import {
  clampMouseSens,
  clampTouchSens,
  clampVolume,
  loadSettings,
  saveSettings,
  TapeLook,
  type GameSettings,
  type GfxMode,
} from './Look';
import { draftPerks, levelFromXp, PERKS, type PerkId } from '../data/perks';
import {
  BUYER_DEMAND_SEC,
  BUYER_SELL_HEAT,
  CHIPS_HEAL,
  CHIPS_REGEN_RATE,
  CHIPS_REGEN_SEC,
  CREW_JOB_SEC,
  CREW_MAX,
  CREW_RECRUIT_COST,
  CREW_RECRUIT_XP,
  CREW_SCRAP_PAY_SEC,
  CREW_SCRAP_RANGE,
  CREW_SCRAP_XP,
  CREW_SELL_CUT,
  CREW_SELL_SEC,
  CREW_SELL_XP,
  CREW_STUCK_MOVE,
  CREW_STUCK_SEC,
  DEAL_BUY_XP,
  DEAL_SELL_XP,
  drainRate,
  HOOKUP_HEAL,
  HOUSEBAG_HEAL,
  HOUSEBAG_HIGH_SEC,
  housebagPrice,
  HOOKUP_PRICE,
  KILL_XP,
  LUCK_SEC,
  PICKPOCKET_CD,
  PICKPOCKET_XP,
  pickpocketChance,
  pickpocketLoot,
  PLAYER_SCRAP_XP,
  PRODUCT_HEAL,
  PRODUCT_HIGH_SEC,
  productBuyPrice,
  productSellPrice,
  SCRAP_PRICE,
  SCRAP_RESPAWN_SEC,
  SCRAP_SELL_XP,
  SCRATCHER_CAP,
  SCRATCHER_CD,
  SCRATCHER_PRIZE_MAX,
  SCRATCHER_PRIZE_MIN,
  SCRATCHER_WIN,
  SMOKES_SEC,
  START_HP,
  SURVIVE_XP,
  SURVIVE_XP_EVERY,
} from '../data/economy';
import { UI } from '../ui/UI';
import { cameraBlocked, cameraInside, cameraSphere, dist2, resolveCapsule } from './Collision';
import { Input } from './Input';
import { animateWalk, disposeCharacter } from './Humanoid';
import { BARK_RANGE, INTERACT_RANGE, NPC, spawnRoster } from './NPC';
import { Player } from './Player';
import { clearSave, freshSave, loadSave, writeSave } from './Save';
import { BODEGA_ITEMS, ITEMS, type ItemId } from '../data/items';
import { AMMO_PACKS, SHOP_GUNS, WEAPONS, type SaveData, type WeaponId } from './types';
import { compassMarks, shouldShowOnboarding, tickOnboarding, type CompassMark } from './wayfind';
import { CombatFx } from './CombatFx';
import {
  NIGHT_REAL_SEC,
  clampNightClock,
  copHeatThreshold,
  copNoticeRange,
  dawnOneLiner,
  formatNightTape,
  crimeHeatMul,
  heatDecayPerSec,
  nightBand,
  nightHeatFloor,
  nightEventEvery,
  nightProgress,
  reachedDawn,
  readQaNightScale,
} from './night';
import { STASH_SPOT } from './layout';
import { validatePlacement } from './placement';
import { World, type Interactable } from './World';
import { TouchControls, wantsTouch } from '../ui/Touch';

type Mode = 'title' | 'play' | 'pause' | 'overlay' | 'dead' | 'dawn';


function buryAmount(count: number): number {
  if (count <= 0) return 0;
  if (count < 2) return count;
  return Math.floor(count / 2);
}

export class Game {
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: World;
  private player: Player;
  private npcs: NPC[] = [];
  private input: Input;
  private ui: UI;
  private audio = new AudioEngine();
  private save: SaveData = freshSave();
  private mode: Mode = 'title';
  private camYaw = 0;
  private camPitch = 0.32;
  private clock = new THREE.Clock();
  private time = 0;
  private playTime = 0;
  private surviveXp = 0;
  private pendingLevel = false;
  private playerFill: THREE.PointLight;
  private look: TapeLook;
  private settings: GameSettings = loadSettings();
  private bumpCd = 0;
  private encounterNpc: NPC | null = null;
  private lastAutosave = 0;
  private controlsFromPause = false;
  private leanAmt = 0;
  private frameDt = 0.016;
  private camBoom = 5.8;
  private crouchDrop = 0;
  private camX = 0;
  private camY = 3.2;
  private camZ = 11.8;
  private portrait: { x: number; y: number; z: number; lx: number; ly: number; lz: number; npc?: NPC } | null = null;
  private running = true;
  private touch: TouchControls;
  private barkGlobal = 0;
  private wheelCd = 0;
  private mobile = wantsTouch();
  private wasCrouch = false;
  private speedLeft = 0;
  private luckLeft = 0;
  private scratchCd = 0;
  private highLeft = 0;
  private lastPerkDraft: ReturnType<typeof draftPerks> = [];
  private crewScrapPayCd = 0;
  private saveWarned = false;
  private simAcc = 0;
  private readonly simDt = 1 / 60;
  private prevPlayerX = 0;
  private prevPlayerY = 0;
  private prevPlayerZ = 0;
  private prevPlayerYaw = 0;
  private renderX = 0;
  private renderY = 0;
  private renderZ = 0;
  private pendingJump = false;
  private pendingSkate = false;
  private pendingInteract = false;
  private pendingAttack = false;
  private pendingPickpocket = false;
  private pendingUse = false;
  private pendingRecruit = false;
  private pendingInventory = false;
  private session = 0;
  private speechQueue: Array<{ who: string; line: string; clipId: string; profile: string; priority: number }> = [];
  private speechBusy = false;
  private speechGen = 0;
  private speechCurrentPriority = 0;
  private speechHeard: Array<{ who: string; line: string }> = [];
  private fading = false;
  private foundDealer = false;
  private madeMoney = false;
  private hitOwlMart = false;
  private wayfindMarks: CompassMark[] = [];
  private wayfindMarkKey = '';
  private wayfindAt = 0;
  private fx: CombatFx;
  private nightClock = 0;
  private nightScale = 1;
  private nightEventCd = 40;
  private nightBandSeen: 'early' | 'mid' | 'late' = 'early';
  private nightFightIds = new Set<string>();

  constructor(canvas: HTMLCanvasElement, uiRoot: HTMLElement) {
    this.canvas = canvas;
    this.ui = new UI(uiRoot);
    this.input = new Input(canvas);
    this.touch = new TouchControls(uiRoot, this.input);
    this.applyMix();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, 1, 0.1, 180);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    if (this.mobile && !localStorage.getItem('comedown_settings_v1')) {
      this.settings = { ...this.settings, gfx: 'low' };
    }
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.32;
    const fill = new THREE.PointLight(0xffe0b0, 8, 12, 2);
    fill.position.set(0, 3, 0);
    this.scene.add(fill);
    this.playerFill = fill;
    this.world = new World(this.scene);
    this.player = new Player(this.scene);
    this.npcs = spawnRoster(this.scene);
    this.look = new TapeLook(this.renderer, this.scene, this.camera);
    this.fx = new CombatFx(this.scene, uiRoot);
    this.nightScale = import.meta.env.DEV
      ? readQaNightScale(location.hostname, location.search, true)
      : 1;
    this.applyGfx(this.settings.gfx);
    this.fx.setGfx(this.settings.gfx);
    this.look.applyToon(this.scene);
    this.world.life.rebindWind();
    this.bindUi();
    window.addEventListener('resize', () => this.resize());
    const unlockOnce = () => {
      void this.unlockMedia().then(() => {
        if (!this.audio.ready()) return;
        window.removeEventListener('pointerdown', unlockOnce);
        window.removeEventListener('touchend', unlockOnce);
        window.removeEventListener('click', unlockOnce);
        window.removeEventListener('keydown', unlockOnce);
      });
    };
    window.addEventListener('pointerdown', unlockOnce);
    window.addEventListener('touchend', unlockOnce);
    window.addEventListener('click', unlockOnce);
    window.addEventListener('keydown', unlockOnce);
    this.ui.showTitle(!!loadSave());
    if (import.meta.env.DEV) this.exposeDebug();
    document.addEventListener('visibilitychange', () => this.syncWorldAudio());
    this.loop();
  }

  private bindUi(): void {
    this.ui.onNewGame = () => this.startNew();
    this.ui.onContinue = () => this.continueGame();
    this.ui.onDawnContinue = () => this.continueNextNight();
    this.ui.onDawnTitle = () => this.toTitle();
    this.ui.onResume = () => this.resume();
    this.ui.onRestart = () => this.startNew();
    this.ui.onShowControls = () => {
      this.controlsFromPause = this.mode === 'pause';
      this.input.exitLock();
      this.ui.showControls(this.controlsFromPause);
    };
    this.ui.onBackTitle = () => {
      if (this.ui.overlayKind === 'settings') {
        if (this.mode === 'pause') this.ui.showPause();
        else this.ui.showTitle(!!loadSave());
        return;
      }
      if (this.ui.overlayKind === 'controls' && this.controlsFromPause) {
        this.ui.showPause();
        return;
      }
      if (this.ui.overlayKind === 'controls' && this.mode === 'title') {
        this.ui.showTitle(!!loadSave());
        return;
      }
      this.toTitle();
    };
    this.ui.onPerk = (id) => this.pickPerk(id);
    this.ui.onEncounterChoice = (c) => void this.resolveEncounter(c);
    this.ui.onStashAction = (a) => this.resolveStash(a);
    this.ui.onGunShop = (c) => this.resolveGunShop(c);
    this.ui.onBodega = (c) => this.resolveBodega(c);
    this.ui.onTrap = (c) => this.resolveTrap(c);
    this.ui.onBarber = (c) => this.resolveBarber(c);
    this.ui.onInventory = (c) => this.resolveInventory(c);
    this.ui.onShowSettings = () => {
      this.input.exitLock();
      this.ui.showSettings(this.settings, this.mode === 'pause' || this.controlsFromPause);
    };
    this.ui.onSettingsChange = (next) => {
      const gfxChanged = next.gfx !== this.settings.gfx;
      this.settings = {
        ...next,
        touchSens: clampTouchSens(next.touchSens),
        mouseSens: clampMouseSens(next.mouseSens),
        masterVol: clampVolume(next.masterVol),
        sfxVol: clampVolume(next.sfxVol),
        voiceVol: clampVolume(next.voiceVol),
        muted: !!next.muted,
      };
      saveSettings(this.settings);
      this.applyMix();
      if (gfxChanged) {
        this.applyGfx(this.settings.gfx);
        this.fx.setGfx(this.settings.gfx);
      }
    };
    this.ui.onMuteToggle = () => this.toggleMute();
    this.ui.onDismissOnboarding = () => this.dismissOnboarding();
    this.touch.onModeChange = () => {
      this.mobile = this.touch.armed;
      this.applyGfx(this.settings.gfx);
      this.fx.setGfx(this.settings.gfx);
      if (this.mode === 'play') this.captureLook();
    };
  }

  private async unlockMedia(): Promise<void> {
    unlockSpeech();
    await this.audio.unlock();
    this.applyMix();
  }

  private applyMix(): void {
    this.audio.setMix(this.settings.masterVol, this.settings.sfxVol, this.settings.muted);
    const voice = this.settings.muted ? 0 : this.settings.masterVol * this.settings.voiceVol;
    setVoiceMix(voice);
    this.touch.setSensitivity(this.settings.touchSens);
    this.touch.setMuted(this.settings.muted);
    this.ui.setMuted(this.settings.muted);
    this.ui.syncSettingsMute(this.settings.muted);
  }

  private toggleMute(): void {
    this.settings = { ...this.settings, muted: !this.settings.muted };
    saveSettings(this.settings);
    this.applyMix();
  }

  private handleEscape(): void {
    if (this.fading) {
      this.fading = false;
      this.bumpSession();
      this.mode = 'pause';
      this.simAcc = 0;
      this.syncWorldAudio();
      this.input.exitLock();
      this.persist();
      this.ui.showPause();
      return;
    }
    if (this.ui.overlayKind === 'settings' || this.ui.overlayKind === 'controls') {
      this.ui.onBackTitle?.();
      return;
    }
    if (this.mode === 'dawn') {
      this.toTitle();
      return;
    }
    if (this.mode === 'play') {
      this.pause();
      return;
    }
    if (this.mode === 'pause') {
      this.resume();
      return;
    }
    if (
      this.mode === 'overlay' &&
      ['inventory', 'gunshop', 'bodega', 'trap', 'barber', 'stash', 'encounter'].includes(this.ui.overlayKind)
    ) {
      this.closePlayOverlay();
    }
  }

  private closePlayOverlay(): void {
    if (['gunshop', 'bodega', 'trap', 'barber', 'encounter'].includes(this.ui.overlayKind)) this.flushShopSpeech();
    if (this.ui.overlayKind === 'encounter') this.encounterNpc = null;
    this.input.inventoryPressed = false;
    this.clearPendingPlayInput();
    this.resume();
  }

  private startNew(): void {
    clearSave();
    this.save = freshSave();
    this.pendingLevel = false;
    this.surviveXp = 0;
    this.foundDealer = false;
    this.madeMoney = false;
    this.hitOwlMart = false;
    this.nightClock = 0;
    this.nightEventCd = 40;
    this.nightBandSeen = 'early';
    this.save.nightClock = 0;
    this.save.nightIndex = 1;
    this.save.atDawn = false;
    this.save.nightCash0 = this.save.cash;
    this.save.nightXp0 = this.save.xp;
    this.save.nightCashEarned = 0;
    this.save.nightBags = 0;
    this.save.nightFights = 0;
    this.save.nightFightIds = [];
    this.nightFightIds.clear();
    void this.beginPlay();
  }

  private continueGame(): void {
    const loaded = loadSave();
    this.save = loaded ?? freshSave();
    this.pendingLevel = this.save.perkPoints > 0;
    this.surviveXp = 0;
    this.foundDealer = !!this.save.onboarding?.dealer;
    this.madeMoney = !!this.save.onboarding?.money;
    this.hitOwlMart = !!this.save.onboarding?.owl;
    this.nightClock = clampNightClock(this.save.nightClock);
    this.nightBandSeen = nightBand(nightProgress(this.nightClock));
    this.nightFightIds = new Set(this.save.nightFightIds ?? []);
    if (this.save.atDawn || reachedDawn(this.nightClock)) {
      void this.beginPlay({ forDawn: true }).then(() => this.showDawn());
      return;
    }
    void this.beginPlay();
  }

  private bumpSession(): void {
    this.session += 1;
    this.fading = false;
    this.ui.clearFade();
    this.clearSpeech();
  }

  private sessionAlive(token: number): boolean {
    return this.session === token && this.mode !== 'dead' && this.mode !== 'title' && this.mode !== 'pause';
  }

  private async beginPlay(opts?: { forDawn?: boolean }): Promise<void> {
    this.bumpSession();
    void Promise.race([this.unlockMedia(), new Promise((resolve) => window.setTimeout(resolve, 400))]);
    this.resetWorldActors();
    this.applySaveToPlayer();
    this.mode = 'play';
    this.clock.getDelta();
    this.simAcc = 0;
    this.capturePose();
    this.presentPose(1);
    this.syncWorldAudio();
    this.fx.clear();
    this.ui.clearToasts();
    this.ui.hideOverlay();
    this.ui.showHud(true);
    this.ui.setTapeLabel(formatNightTape(this.nightClock, this.save.nightIndex ?? 1), true);
    this.refreshHud();
    if (opts?.forDawn) return;
    this.captureLook();
    this.audio.sfxUi();
    this.say(null, 'player_greet', 'player');
    this.ui.toastMsg('HP is the high. Find a corner.');
  }

  private resetWorldActors(): void {
    for (const n of this.npcs) {
      disposeCharacter(n.mesh);
      this.scene.remove(n.mesh);
    }
    this.npcs = spawnRoster(this.scene);
    this.world.clearDrops();
    for (const it of this.world.interactables) {
      it.taken = false;
      it.mesh.visible = it.kind === 'stash' ? (this.save.perks.stash ?? 0) > 0 : true;
    }
    this.player.x = this.save.x;
    this.player.z = this.save.z;
    this.player.resetMotion();
    this.leanAmt = 0;
    this.portrait = null;
    this.camBoom = 5.8;
    this.crouchDrop = 0;
    this.camYaw = Math.PI;
    this.camPitch = 0.32;
    this.player.setBoard(false);
    this.speedLeft = 0;
    this.luckLeft = 0;
    this.scratchCd = 0;
    this.highLeft = 0;
    this.crewScrapPayCd = 0;
    this.lastPerkDraft = [];
    this.world.life.reset();
    this.look.applyToon(this.scene);
    this.world.life.rebindWind();
  }

  private applySaveToPlayer(): void {
    const s = this.save;
    this.player.hp = s.hp;
    this.player.armor = s.armor;
    this.player.maxArmor = s.maxArmor;
    this.player.cash = s.cash;
    this.player.product = s.product;
    this.player.scrap = s.scrap;
    this.player.setWeapon(s.weapon);
    this.player.setBoard(!!this.save.hasBoard, this.scene);
    this.toonBoard();
    this.player.x = s.x;
    this.player.z = s.z;
    this.playTime = s.playTime;
    this.nightClock = clampNightClock(s.nightClock);
    this.highLeft = s.highLeft ?? 0;
    this.scratchCd = s.scratchCd ?? 0;
    const taken = new Set(s.takenIds ?? []);
    const scrapGone = { ...(s.scrapGone ?? {}) };
    for (const id of taken) {
      if (id.startsWith('scrap-') && scrapGone[id] == null) scrapGone[id] = SCRAP_RESPAWN_SEC;
    }
    this.save.scrapGone = scrapGone;
    for (const it of this.world.interactables) {
      if (it.kind === 'scrap') {
        const left = scrapGone[it.id] ?? 0;
        it.taken = left > 0;
        it.mesh.visible = left <= 0;
        continue;
      }
      if (!taken.has(it.id)) continue;
      it.taken = true;
      if (it.kind !== 'stash') it.mesh.visible = false;
    }
    this.world.setStashVisible((s.perks.stash ?? 0) > 0);
    this.world.setScrapGlow((s.perks.scrap_sense ?? 0) > 0);
    this.lastPerkDraft = (s.pendingDraft ?? [])
      .map((id) => PERKS.find((p) => p.id === id))
      .filter((p): p is (typeof PERKS)[number] => !!p);
    this.restoreNpcSaveState();
    for (const n of this.npcs) n.applyTellVisual(s.perks.cop_tells ?? 0);
    this.syncGangFromSave();
  }

  private restoreNpcSaveState(): void {
    const truths = this.save.npcTruth ?? {};
    const revealed = new Set(this.save.npcRevealed ?? []);
    const down = new Set(this.save.npcDown ?? []);
    const robbed = new Set(this.save.npcRobbed ?? []);
    const pickCd = this.save.npcPickCd ?? {};
    for (const n of this.npcs) {
      const truth = truths[n.name];
      if (truth === 'dealer' || truth === 'cop' || truth === 'rival' || truth === 'worker') {
        n.applySavedTruth(truth);
      }
      if (revealed.has(n.name)) {
        n.revealed = true;
        this.restoreRevealedIdentity(n);
      }
      if (down.has(n.name)) n.markDown();
      n.robbed = robbed.has(n.name);
      n.pickCd = pickCd[n.name] ?? 0;
    }
  }

  private syncGangFromSave(): void {
    const savedCrew = this.save.crew ?? [];
    if (savedCrew.length) {
      let restored = 0;
      for (const entry of savedCrew) {
        if (restored >= CREW_MAX) break;
        const n = this.npcs.find((npc) => npc.name === entry.name);
        if (!n) continue;
        this.recruitNpc(n, entry.job, false);
        restored++;
      }
      return;
    }
    let left = Math.min(this.save.gangCount, CREW_MAX);
    for (const n of this.npcs) {
      if (left <= 0) break;
      if ((n.role === 'wanderer' || n.role === 'buyer') && !n.recruited && n.state !== 'down') {
        this.recruitNpc(n, 'follow', false);
        left--;
      }
    }
  }

  private restoreRevealedIdentity(npc: NPC): void {
    if (npc.role === 'trap_dealer' && npc.truth === 'cop') {
      npc.role = 'cop_patrol';
      npc.voiceKey = 'cop';
      return;
    }
    if (npc.role !== 'dealer_face') return;
    if (npc.truth === 'cop') {
      npc.role = 'cop_patrol';
      npc.voiceKey = 'cop';
    } else if (npc.truth === 'rival') {
      npc.role = 'rival';
      npc.voiceKey = 'rival';
    } else if (npc.truth === 'worker') {
      npc.role = 'worker';
      npc.voiceKey = 'worker';
    }
  }

  private recruitNpc(npc: NPC, job: 'follow' | 'sell' | 'scrap', announce: boolean): void {
    const down = npc.state === 'down';
    const downTimer = npc.downTimer;
    npc.recruited = true;
    npc.role = 'gang';
    npc.job = job;
    npc.state = down ? 'down' : job === 'follow' ? 'follow' : 'work';
    npc.voiceKey = 'gang';
    if (job === 'sell') {
      npc.targetX = 17.0;
      npc.targetZ = 14.6;
    }
    if (job === 'scrap') {
      npc.targetX = -32;
      npc.targetZ = 26;
    }
    npc.restyle(this.scene);
    this.look.applyToon(npc.mesh);
    if (down) {
      npc.downTimer = downTimer;
      npc.markDown();
    }
    if (announce) this.sayNpc(npc, 'greet');
  }

  private toTitle(): void {
    this.bumpSession();
    this.mode = 'title';
    this.syncWorldAudio();
    this.input.exitLock();
    this.ui.showHud(false);
    this.fx.clear();
    this.ui.clearToasts();
    this.ui.showTitle(!!loadSave());
  }

  private pause(): void {
    if (this.mode !== 'play') return;
    this.bumpSession();
    this.mode = 'pause';
    this.simAcc = 0;
    this.syncWorldAudio();
    this.input.exitLock();
    this.fx.clear();
    this.persist();
    this.ui.showPause();
  }

  private resume(): void {
    if (this.pendingLevel) {
      this.openLevelUp();
      return;
    }
    this.mode = 'play';
    this.simAcc = 0;
    this.syncWorldAudio();
    this.ui.hideOverlay();
    this.captureLook();
  }

  private captureLook(): void {
    if (this.touch.armed) {
      this.input.exitLock();
      this.input.lookFallback = false;
      this.input.touchPlay = true;
      return;
    }
    this.input.touchPlay = false;
    this.input.lookFallback = true;
  }

  private syncWorldAudio(): void {
    this.audio.setWorldActive(this.mode === 'play' && !document.hidden);
  }

  private gainCash(amount: number): void {
    if (amount === 0) return;
    this.player.cash += amount;
    if (amount > 0) {
      this.madeMoney = true;
      this.save.nightCashEarned = (this.save.nightCashEarned ?? 0) + amount;
      this.fx.popup('cash', amount, this.player.x, 1.85, this.player.z);
    }
  }

  private addHeat(amount: number): void {
    const scaled = amount * crimeHeatMul(nightProgress(this.nightClock), this.save.nightIndex ?? 1);
    this.save.heat = Math.min(100, this.save.heat + scaled);
  }

  private noteFight(id: string): void {
    if (this.nightFightIds.has(id)) return;
    this.nightFightIds.add(id);
    this.save.nightFightIds = [...this.nightFightIds];
    this.save.nightFights = this.nightFightIds.size;
  }

  private noteBag(): void {
    this.save.nightBags = (this.save.nightBags ?? 0) + 1;
  }

  private refreshHud(): void {
    this.ui.updateHud({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      armor: this.player.armor,
      maxArmor: this.player.maxArmor,
      xp: this.save.xp,
      level: this.save.level,
      cash: this.player.cash,
      product: this.player.product,
      scrap: this.player.scrap,
      heat: this.save.heat,
      weapon: WEAPONS[this.player.weapon].name,
      gang: this.npcs.filter((n) => n.recruited).length,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      ammo: WEAPONS[this.player.weapon].isRanged ? (this.save.ammo[this.player.weapon] ?? 0) : null,
      highLeft: this.highLeft,
    });
  }

  private tickNightEscalation(dt: number, progress: number): void {
    const band = nightBand(progress);
    if (band !== this.nightBandSeen) {
      this.nightBandSeen = band;
      if (band === 'mid') this.ui.toastMsg('The block is waking up mean.');
      if (band === 'late') this.ui.toastMsg('Late night. Sirens own the corners.');
      this.audio.playSirenWhoop();
    }
    this.nightEventCd -= dt * this.nightScale;
    if (this.nightEventCd > 0) return;
    this.nightEventCd = nightEventEvery(progress, this.save.nightIndex ?? 1);
    this.audio.playSirenWhoop();
    const cop = this.npcs.find((n) => n.role === 'cop_patrol' && n.state !== 'down');
    if (cop && progress > 0.3) {
      cop.state = this.save.heat >= copHeatThreshold(progress, this.save.nightIndex ?? 1) - 6 ? 'chase' : cop.state;
      if (progress > 0.66 && cop.state !== 'chase') {
        cop.targetX = this.player.x;
        cop.targetZ = this.player.z;
      }
    }
    if (progress > 0.55) {
      const rival = this.npcs.find(
        (n) => (n.role === 'rival' || n.truth === 'rival') && n.state !== 'down' && !n.recruited,
      );
      if (rival && Math.hypot(rival.x - this.player.x, rival.z - this.player.z) < 22) rival.state = 'fight';
    }
    if (band === 'late') this.ui.toastMsg('Heat sticks. Cops are circling.');
    else if (band === 'mid') this.ui.toastMsg('A siren cuts across the block.');
  }

  private showDawn(): void {
    if (this.mode === 'dawn' || this.mode === 'dead' || this.mode === 'title' || this.player.hp <= 0) return;
    this.nightClock = NIGHT_REAL_SEC;
    this.save.nightClock = this.nightClock;
    this.save.atDawn = true;
    this.save.onboarding = {
      ...(this.save.onboarding ?? { dealer: false, money: false, owl: false, dawn: false }),
      dawn: true,
    };
    this.ui.updateOnboarding(this.save.onboarding, false);
    this.ui.setTapeLabel(formatNightTape(this.nightClock, this.save.nightIndex ?? 1), false);
    this.bumpSession();
    this.mode = 'dawn';
    this.simAcc = 0;
    this.syncWorldAudio();
    this.input.exitLock();
    this.fx.clear();
    this.ui.clearToasts();
    this.persist();
    const cashEarned = Math.max(0, Math.floor(this.save.nightCashEarned ?? 0));
    const xpGained = Math.max(0, Math.floor(this.save.xp - (this.save.nightXp0 ?? 0)));
    this.refreshHud();
    this.ui.showHud(false);
    this.ui.showDawn({
      night: this.save.nightIndex ?? 1,
      cashEarned,
      bags: this.save.nightBags ?? 0,
      fights: this.save.nightFights ?? 0,
      xp: xpGained,
      crew: this.npcs.filter((n) => n.recruited).length,
      line: dawnOneLiner(this.save.nightIndex ?? 1, cashEarned, this.save.nightFights ?? 0),
    });
  }

  private continueNextNight(): void {
    if (this.mode !== 'dawn') return;
    this.save.nightIndex = (this.save.nightIndex ?? 1) + 1;
    this.save.nightClock = 0;
    this.nightClock = 0;
    this.save.atDawn = false;
    this.save.nightCash0 = this.player.cash;
    this.save.nightXp0 = this.save.xp;
    this.save.nightCashEarned = 0;
    this.save.nightBags = 0;
    this.save.nightFights = 0;
    this.save.nightFightIds = [];
    this.nightFightIds.clear();
    this.save.heat = Math.min(this.save.heat, 8);
    this.save.fadeNight = false;
    this.save.scratchUsed = 0;
    this.save.highLeft = 0;
    this.save.scratchCd = 0;
    this.highLeft = 0;
    this.scratchCd = 0;
    this.save.npcDown = [];
    this.save.npcRobbed = [];
    this.save.npcPickCd = {};
    this.save.buyerCd = {};
    this.save.scrapGone = {};
    this.save.takenIds = (this.save.takenIds ?? []).filter((id) => id.startsWith('wep-') || id.startsWith('skate'));
    if (this.save.quest === 'carry') this.save.quest = 'none';
    this.player.hp = Math.max(this.player.hp, START_HP);
    this.save.hp = this.player.hp;
    this.nightEventCd = 40;
    this.nightBandSeen = 'early';
    void this.beginPlay().then(() => this.persist());
  }

  private persist(): void {
    this.save.cash = this.player.cash;
    this.save.product = this.player.product;
    this.save.scrap = this.player.scrap;
    this.save.hp = this.player.hp;
    this.save.armor = this.player.armor;
    this.save.maxArmor = this.player.maxArmor;
    this.save.weapon = this.player.weapon;
    this.save.hasBoard = this.player.hasBoard;
    this.save.playTime = this.playTime;
    this.save.nightClock = this.nightClock;
    this.save.nightIndex = this.save.nightIndex ?? 1;
    this.save.atDawn = !!this.save.atDawn;
    this.save.nightCash0 = this.save.nightCash0 ?? this.player.cash;
    this.save.nightXp0 = this.save.nightXp0 ?? this.save.xp;
    this.save.nightCashEarned = this.save.nightCashEarned ?? 0;
    this.save.nightBags = this.save.nightBags ?? 0;
    this.save.nightFights = this.save.nightFights ?? 0;
    this.save.nightFightIds = [...this.nightFightIds];
    this.save.gangCount = this.npcs.filter((n) => n.recruited).length;
    this.save.crew = this.npcs
      .filter((n) => n.recruited)
      .map((n) => ({ name: n.name, job: n.job === 'sell' || n.job === 'scrap' ? n.job : 'follow' }));
    this.save.npcTruth = {};
    this.save.npcRevealed = [];
    this.save.npcDown = [];
    this.save.npcRobbed = [];
    this.save.npcPickCd = {};
    this.save.highLeft = this.highLeft;
    this.save.scratchCd = this.scratchCd;
    if (this.save.perkPoints <= 0) this.save.pendingDraft = [];
    else if (this.lastPerkDraft.length) this.save.pendingDraft = this.lastPerkDraft.map((p) => p.id);
    for (const n of this.npcs) {
      if (n.truth) this.save.npcTruth[n.name] = n.truth;
      if (n.revealed) this.save.npcRevealed.push(n.name);
      if (n.state === 'down') this.save.npcDown.push(n.name);
      if (n.robbed) this.save.npcRobbed.push(n.name);
      if (n.pickCd > 0) this.save.npcPickCd[n.name] = n.pickCd;
    }
    this.save.x = this.player.x;
    this.save.z = this.player.z;
    this.save.takenIds = this.world.interactables.filter((it) => it.taken && it.kind !== 'scrap').map((it) => it.id);
    this.save.scrapGone = { ...(this.save.scrapGone ?? {}) };
    this.save.buyerCd = { ...(this.save.buyerCd ?? {}) };
    for (const it of this.world.interactables) {
      if (it.kind !== 'scrap') continue;
      if (it.taken) {
        if (!(this.save.scrapGone[it.id] > 0)) this.save.scrapGone[it.id] = SCRAP_RESPAWN_SEC;
      } else {
        delete this.save.scrapGone[it.id];
      }
    }
    if (writeSave(this.save)) {
      this.saveWarned = false;
      return;
    }
    if (!this.saveWarned) {
      this.saveWarned = true;
      this.ui.toastMsg('Could not save. Storage is full or blocked.');
    }
  }

  private perk(id: PerkId): number {
    return this.save.perks[id] ?? 0;
  }

  private charmRank(): number {
    return this.perk('charm') + (this.save.fadeNight ? 1 : 0) + (this.luckLeft > 0 ? 1 : 0);
  }

  private addXp(amount: number): void {
    this.save.xp += amount;
    const lvl = levelFromXp(this.save.xp);
    if (lvl > this.save.level) {
      this.save.perkPoints += lvl - this.save.level;
      this.save.level = lvl;
      this.pendingLevel = true;
      this.audio.sfxLevel();
      this.ui.toastMsg(`LEVEL ${lvl} — pick a perk`);
    }
  }

  private openLevelUp(): void {
    this.mode = 'overlay';
    this.input.exitLock();
    this.ui.updateHud({
      hp: this.player.hp,
      maxHp: this.player.maxHp,
      armor: this.player.armor,
      maxArmor: this.player.maxArmor,
      xp: this.save.xp,
      level: this.save.level,
      cash: this.player.cash,
      product: this.player.product,
      scrap: this.player.scrap,
      heat: this.save.heat,
      weapon: WEAPONS[this.player.weapon].name,
      gang: this.npcs.filter((n) => n.recruited).length,
      stamina: this.player.stamina,
      maxStamina: this.player.maxStamina,
      ammo: WEAPONS[this.player.weapon].isRanged ? (this.save.ammo[this.player.weapon] ?? 0) : null,
      highLeft: this.highLeft,
    });
    const choices = this.perkChoices();
    this.persist();
    this.ui.showLevelUp(this.save.level, choices.length ? choices : PERKS.slice(0, 3), this.save.perks);
  }

  private perkChoices(): (typeof PERKS)[number][] {
    const saved = this.save.pendingDraft ?? [];
    if (saved.length) {
      const restored = saved
        .map((id) => PERKS.find((p) => p.id === id))
        .filter((p): p is (typeof PERKS)[number] => !!p && this.perk(p.id) < p.maxRank);
      if (restored.length) {
        this.lastPerkDraft = restored;
        return restored;
      }
    }
    this.lastPerkDraft = draftPerks(this.save.perks);
    this.save.pendingDraft = this.lastPerkDraft.map((p) => p.id);
    return this.lastPerkDraft;
  }

  private pickPerk(id: PerkId): void {
    const def = PERKS.find((p) => p.id === id);
    if (!def) return;
    const rank = this.perk(id);
    if (rank >= def.maxRank) return;
    this.save.perks[id] = rank + 1;
    this.save.perkPoints = Math.max(0, this.save.perkPoints - 1);
    if (id === 'armor') {
      this.player.maxArmor = 20 * (rank + 1);
      this.player.armor = this.player.maxArmor;
    }
    if (id === 'stash') this.world.setStashVisible(true);
    if (id === 'scrap_sense') this.world.setScrapGlow(true);
    if (id === 'cop_tells') {
      for (const n of this.npcs) {
        n.applyTellVisual(this.perk('cop_tells'));
        this.look.applyToon(n.mesh);
      }
    }
    this.ui.toastMsg(`Unlocked: ${def.name}`);
    this.pendingLevel = this.save.perkPoints > 0;
    this.save.pendingDraft = [];
    this.lastPerkDraft = [];
    this.persist();
    if (this.pendingLevel) this.openLevelUp();
    else this.resume();
  }

  private die(reason: string): void {
    if (this.mode === 'dead') return;
    this.bumpSession();
    this.mode = 'dead';
    this.simAcc = 0;
    this.syncWorldAudio();
    this.pendingLevel = false;
    this.input.exitLock();
    this.ui.showGameOver(reason);
    this.say(null, 'player_die', 'player');
    this.ui.showHud(false);
    this.fx.clear();
    this.ui.clearToasts();
    clearSave();
  }

  private speechPriority(key: string): number {
    if (key === 'trap_sting' || key.endsWith('_die') || key === 'player_die') return 4;
    if (key.endsWith('_deal') || key.endsWith('_broke') || key === 'player_deal') return 3;
    if (key.endsWith('_hit') || key === 'player_hit') return 2;
    if (key.endsWith('_greet') || key === 'player_greet') return 1;
    return 0;
  }

  private say(npc: NPC | null, key: string, profile?: string): void {
    const picked = pickLine(key, this.settings.profanity);
    const who = npc?.name ?? 'You';
    this.enqueueSpeech(who, picked.line, picked.clipId, profile ?? npc?.voiceKey ?? 'player', this.speechPriority(key));
  }

  private enqueueSpeech(who: string, line: string, clipId: string, profile: string, priority: number): void {
    if (this.mode === 'pause' || this.mode === 'title') return;
    if (this.mode === 'dead' && priority < 4) return;
    if (priority === 0 && (this.speechBusy || this.speechQueue.length > 0)) return;
    if (priority === 2 && (this.speechCurrentPriority === 2 || this.speechQueue.some((item) => item.priority === 2))) {
      return;
    }
    const preempt =
      (priority === 4 && this.speechBusy && this.speechCurrentPriority < 4) ||
      (priority >= 3 && this.speechBusy && this.speechCurrentPriority <= 1) ||
      (priority >= 2 && this.speechBusy && this.speechCurrentPriority === 0);
    if (preempt) {
      this.speechGen += 1;
      stopSpeaking();
      this.speechBusy = false;
      this.ui.hideSpeech();
    }
    if (this.speechQueue.length >= 4) {
      let drop = this.speechQueue.length - 1;
      for (let i = this.speechQueue.length - 2; i >= 0; i--) {
        if (this.speechQueue[i]!.priority < this.speechQueue[drop]!.priority) drop = i;
      }
      if (priority <= this.speechQueue[drop]!.priority) return;
      this.speechQueue.splice(drop, 1);
    }
    this.speechQueue.push({ who, line, clipId, profile, priority });
    void this.pumpSpeech();
  }

  private async pumpSpeech(): Promise<void> {
    if (this.speechBusy) return;
    const item = this.speechQueue.shift();
    if (!item) return;
    this.speechBusy = true;
    this.speechCurrentPriority = item.priority;
    const gen = this.speechGen;
    await speak(
      item.line,
      item.profile,
      (durationMs) => {
        if (gen !== this.speechGen) return;
        this.ui.showSpeech(item.who, item.line, durationMs + 280);
        this.speechHeard.push({ who: item.who, line: item.line });
        if (this.speechHeard.length > 8) this.speechHeard.shift();
      },
      item.clipId,
    );
    if (gen !== this.speechGen) return;
    this.ui.hideSpeech();
    this.speechBusy = false;
    this.speechCurrentPriority = 0;
    void this.pumpSpeech();
  }

  private clearSpeech(): void {
    this.speechGen += 1;
    this.speechQueue = [];
    this.speechBusy = false;
    this.speechCurrentPriority = 0;
    stopSpeaking();
    this.ui.hideSpeech();
  }

  private flushShopSpeech(): void {
    this.speechQueue = this.speechQueue.filter((item) => item.priority >= 4);
    if (this.speechBusy && this.speechCurrentPriority < 4) {
      this.speechGen += 1;
      stopSpeaking();
      this.speechBusy = false;
      this.speechCurrentPriority = 0;
      this.ui.hideSpeech();
    }
    void this.pumpSpeech();
  }

  private sayNpc(npc: NPC, ctx: string): void {
    const kind = lineType(npc.role, npc.truth, npc.revealed, npc.recruited);
    const profile =
      kind === 'undercover'
        ? 'undercover'
        : kind === 'hookup'
          ? 'worker'
          : kind === 'crew'
            ? 'gang'
            : kind === 'gun'
              ? 'gun_clerk'
              : kind;
    this.say(npc, `${kind}_${ctx}`, profile);
  }

  private hasLineOfSight(x: number, z: number): boolean {
    const headY = this.player.y + (this.player.crouching ? 1.02 : 1.48);
    return cameraBlocked(this.player.x, headY, this.player.z, x, headY, z, this.world.colliders) >= 0.99;
  }

  private facingScore(x: number, z: number): number {
    const dx = x - this.player.x;
    const dz = z - this.player.z;
    const dist = Math.hypot(dx, dz) || 1;
    const faceX = Math.sin(this.player.yaw);
    const faceZ = Math.cos(this.player.yaw);
    const viewX = Math.sin(this.camYaw);
    const viewZ = Math.cos(this.camYaw);
    const face = (dx / dist) * faceX + (dz / dist) * faceZ;
    const view = (dx / dist) * viewX + (dz / dist) * viewZ;
    return Math.max(face, view);
  }

  private nearestInteractable(): Interactable | null {
    let best: Interactable | null = null;
    let bestD = INTERACT_RANGE * INTERACT_RANGE;
    for (const it of this.world.interactables) {
      if (it.taken) continue;
      if (it.kind === 'stash' && this.perk('stash') <= 0) continue;
      const d = dist2(this.player.x, this.player.z, it.x, it.z);
      if (d >= bestD) continue;
      if (this.facingScore(it.x, it.z) < 0.15 && d > 0.7 * 0.7) continue;
      if (!this.hasLineOfSight(it.x, it.z)) continue;
      bestD = d;
      best = it;
    }
    return best;
  }

  private nearestNpc(max = INTERACT_RANGE): NPC | null {
    let best: NPC | null = null;
    let bestScore = -Infinity;
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      const d = Math.hypot(n.x - this.player.x, n.z - this.player.z);
      if (d > max) continue;
      const face = this.facingScore(n.x, n.z);
      if (face < 0.28 && d > 0.85) continue;
      if (!this.hasLineOfSight(n.x, n.z)) continue;
      const score = face * 2 - d;
      if (score > bestScore) {
        bestScore = score;
        best = n;
      }
    }
    return best;
  }

  private promptText(): string | null {
    const it = this.nearestInteractable();
    let text: string | null = null;
    if (it) {
      if (it.kind === 'scrap') text = 'F  Grab scrap';
      else if (it.kind === 'weapon') text = `F  Pick up ${WEAPONS[it.weapon!].name}`;
      else if (it.kind === 'cash') text = 'F  Pocket cash';
      else if (it.kind === 'store') text = it.taken ? null : 'F  Stick up the corner store';
      else if (it.kind === 'scrapyard') text = 'F  Sell scrap';
      else if (it.kind === 'stash') text = 'F  Stash spot';
      else if (it.kind === 'skate') text = 'F  Pick up skateboard';
      else if (it.kind === 'gunshop') text = 'F  Talk to Clip Joint';
      else if (it.kind === 'bodega') text = 'F  Shop Owl Mart';
      else if (it.kind === 'traphouse') text = 'F  Talk in the back room';
      else if (it.kind === 'barber') text = 'F  Sit for a fade';
      else if (it.kind === 'drop') text = 'F  Grab dropped cash';
    } else {
      const npc = this.nearestNpc();
      if (npc) {
        if (npc.role === 'dealer_face' && !npc.revealed) text = 'F  Talk to the corner';
        else if (npc.role === 'buyer') {
          text = this.perk('gang') > 0 && !npc.recruited ? 'F  Sell product · R  Recruit' : 'F  Sell product';
        } else if (npc.recruited) text = 'F  Talk · R  Crew orders';
        else if (this.perk('gang') > 0 && npc.role === 'wanderer') text = 'F  Talk · R  Recruit';
        else text = 'F  Talk';
        const lift = this.pickpocketPrompt(npc);
        if (lift) text = `${text} · ${lift}`;
      }
    }
    if (!text || !this.touch.armed) return text;
    return text
      .replace(/^F  /, '')
      .replace(/ · R  /g, ' · CREW ')
      .replace(/ · G  Lift pocket/g, ' · LIFT pocket')
      .replace(/ · G  Wait /g, ' · LIFT Wait ')
      .replace(/ · G  Pockets empty/g, ' · LIFT empty');
  }

  private pickpocketPrompt(npc: NPC): string | null {
    if (npc.role !== 'wanderer' && npc.role !== 'buyer') return null;
    if (npc.robbed) return 'G  Pockets empty';
    if (npc.pickCd > 0) return `G  Wait ${Math.ceil(npc.pickCd)}s`;
    return 'G  Lift pocket';
  }

  private takeScrapPile(it: Interactable): void {
    it.taken = true;
    it.mesh.visible = false;
    this.save.scrapGone = { ...(this.save.scrapGone ?? {}), [it.id]: SCRAP_RESPAWN_SEC };
  }

  private tickScrapRespawn(dt: number): void {
    const gone = { ...(this.save.scrapGone ?? {}) };
    let changed = false;
    for (const it of this.world.interactables) {
      if (it.kind !== 'scrap') continue;
      const left = gone[it.id] ?? 0;
      if (left <= 0) continue;
      const next = left - dt;
      if (next <= 0) {
        delete gone[it.id];
        it.taken = false;
        it.mesh.visible = true;
        changed = true;
      } else {
        gone[it.id] = next;
      }
    }
    this.save.scrapGone = gone;
    if (changed && this.perk('scrap_sense') > 0) this.world.setScrapGlow(true);
  }

  private tickBuyerDemand(dt: number): void {
    const cds = { ...(this.save.buyerCd ?? {}) };
    for (const [name, left] of Object.entries(cds)) {
      const next = left - dt;
      if (next <= 0) delete cds[name];
      else cds[name] = next;
    }
    this.save.buyerCd = cds;
  }

  private crewScrapTarget(npc: NPC, claimed: Set<string>): Interactable | null {
    const current = npc.scrapTargetId
      ? this.world.interactables.find((it) => it.id === npc.scrapTargetId && it.kind === 'scrap' && !it.taken)
      : null;
    if (current) return current;
    let best: Interactable | null = null;
    let bestD = Infinity;
    for (const it of this.world.interactables) {
      if (it.kind !== 'scrap' || it.taken || claimed.has(it.id)) continue;
      const d = dist2(npc.x, npc.z, it.x, it.z);
      if (d < bestD) {
        bestD = d;
        best = it;
      }
    }
    return best;
  }

  private interact(): void {
    const it = this.nearestInteractable();
    if (it) {
      this.useInteractable(it);
      return;
    }
    const npc = this.nearestNpc();
    if (!npc) return;
    this.talk(npc);
  }

  private useInteractable(it: Interactable): void {
    if (it.kind === 'scrap') {
      this.takeScrapPile(it);
      this.player.scrap += 1;
      this.audio.sfxPickup();
      this.say(null, 'player_deal', 'player');
      this.addXp(PLAYER_SCRAP_XP);
      this.ui.toastMsg('+1 scrap');
      this.persist();
      return;
    }
    if (it.kind === 'weapon' && it.weapon) {
      it.taken = true;
      it.mesh.visible = false;
      this.giveWeapon(it.weapon);
      this.ensureAmmo(it.weapon);
      this.audio.sfxPickup();
      this.ui.toastMsg(`Picked up ${WEAPONS[it.weapon].name}`);
      return;
    }
    if (it.kind === 'cash') {
      it.taken = true;
      it.mesh.visible = false;
      const amt = it.cash ?? 8;
      this.gainCash(amt);
      this.audio.sfxPickup();
      this.ui.toastMsg(`Found $${amt}`);
      return;
    }
    if (it.kind === 'scrapyard') {
      if (this.player.scrap <= 0) {
        this.ui.toastMsg('No scrap. Go be a raccoon.');
        return;
      }
      const pay = this.player.scrap * SCRAP_PRICE;
      this.gainCash(pay);
      this.ui.toastMsg(`Sold scrap for $${pay}`);
      this.player.scrap = 0;
      this.audio.sfxBuy();
      this.say(null, 'player_deal', 'player');
      this.addXp(SCRAP_SELL_XP);
      return;
    }
    if (it.kind === 'store') {
      if (it.taken) {
        this.ui.toastMsg('Register is already empty.');
        return;
      }
      this.robStore(it);
      return;
    }
    if (it.kind === 'stash') {
      this.openStash();
      return;
    }
    if (it.kind === 'skate') {
      it.taken = true;
      it.mesh.visible = false;
      this.player.setBoard(true, this.scene);
      this.toonBoard();
      this.save.hasBoard = true;
      this.audio.sfxPickup();
      this.ui.toastMsg(this.touch.armed ? 'Board acquired. Tap SK8 to ride.' : 'Board acquired. Press B to ride.');
      return;
    }
    if (it.kind === 'drop') {
      it.taken = true;
      it.mesh.visible = false;
      const amt = it.cash ?? 8;
      this.gainCash(amt);
      this.audio.sfxPickup();
      this.ui.toastMsg(`Scooped $${amt}`);
      return;
    }
    if (it.kind === 'gunshop') {
      const clerk = this.npcs.find((n) => n.role === 'gun_clerk');
      if (!clerk || clerk.state === 'down') {
        this.ui.toastMsg('Clip Joint is closed. Carl is face-down.');
        return;
      }
      this.openGunShop();
      return;
    }
    if (it.kind === 'bodega') {
      this.openBodega();
      return;
    }
    if (it.kind === 'traphouse') {
      this.openTrap();
      return;
    }
    if (it.kind === 'barber') {
      this.openBarber();
    }
  }

  private ensureAmmo(id: WeaponId): void {
    if (!WEAPONS[id].isRanged) return;
    if ((this.save.ammo[id] ?? 0) <= 0) this.save.ammo[id] = 6;
  }

  private toonBoard(): void {
    if (this.player.boardMesh) this.look.applyToon(this.player.boardMesh);
  }

  private giveWeapon(id: WeaponId): void {
    if (!this.save.ownedWeapons.includes(id)) this.save.ownedWeapons.push(id);
    this.player.setWeapon(id);
    this.look.applyToon(this.player.mesh);
    this.save.weapon = id;
  }

  private robStore(store?: Interactable): void {
    const it = store ?? this.world.interactables.find((i) => i.kind === 'store');
    if (it?.taken) {
      this.ui.toastMsg('Register is already empty.');
      return;
    }
    const clerk = this.npcs.find((n) => n.role === 'clerk');
    if (clerk) this.sayNpc(clerk, 'hit');
    const take = 22 + Math.floor(Math.random() * 28);
    this.gainCash(take);
    this.addHeat(28);
    this.addXp(10);
    this.audio.sfxBuy();
    this.ui.toastMsg(`Register: +$${take} · heat rising`);
    this.say(null, 'player_deal', 'player');
    if (it) it.taken = true;
  }

  private talk(npc: NPC): void {
    if (npc.role === 'dealer_face' && !npc.revealed) {
      this.revealDealer(npc);
      return;
    }
    if (npc.role === 'gun_clerk') {
      this.openGunShop();
      return;
    }
    if (npc.role === 'bodega_clerk') {
      this.openBodega();
      return;
    }
    if (npc.role === 'trap_dealer') {
      this.openTrap();
      return;
    }
    if (npc.role === 'barber') {
      this.openBarber();
      return;
    }
    if (npc.truth === 'dealer') {
      this.openDealerShop(npc);
      return;
    }
    if (npc.role === 'buyer') {
      this.openBuyer(npc);
      return;
    }
    if (npc.role === 'worker' || npc.truth === 'worker') {
      this.openWorker(npc);
      return;
    }
    if (npc.role === 'cop_patrol' || npc.truth === 'cop') {
      this.sayNpc(npc, 'greet');
      npc.state = 'chase';
      this.addHeat(20);
      return;
    }
    if (npc.role === 'rival' || npc.truth === 'rival') {
      this.sayNpc(npc, 'greet');
      npc.state = 'fight';
      return;
    }
    if (npc.recruited) {
      this.sayNpc(npc, 'greet');
      return;
    }
    this.sayNpc(npc, 'greet');
  }

  private revealDealer(npc: NPC): void {
    npc.revealed = true;
    const truth = npc.truth ?? 'dealer';
    if (truth === 'dealer') {
      this.sayNpc(npc, 'greet');
      this.openDealerShop(npc);
    } else if (truth === 'cop') {
      this.sayNpc(npc, 'greet');
      npc.role = 'cop_patrol';
      npc.voiceKey = 'cop';
      npc.state = 'chase';
      this.addHeat(40);
      this.audio.playSirenWhoop();
      this.addXp(6);
    } else if (truth === 'rival') {
      this.sayNpc(npc, 'greet');
      npc.role = 'rival';
      npc.voiceKey = 'rival';
      npc.state = 'fight';
      this.addXp(4);
    } else {
      this.sayNpc(npc, 'greet');
      npc.role = 'worker';
      npc.voiceKey = 'worker';
      this.openWorker(npc);
    }
    this.persist();
  }

  private openDealerShop(npc: NPC): void {
    this.foundDealer = true;
    this.encounterNpc = npc;
    this.mode = 'overlay';
    this.input.exitLock();
    const price = productBuyPrice(this.charmRank());
    this.ui.showEncounter(npc.name, `Product on deck. $${price} a bag. HP is a subscription.`, [
      { id: 'buy', label: `Buy ($${price})` },
      { id: 'leave', label: 'Walk' },
    ]);
  }

  private openBuyer(npc: NPC): void {
    this.encounterNpc = npc;
    this.mode = 'overlay';
    this.input.exitLock();
    this.sayNpc(npc, 'greet');
    const price = productSellPrice(this.charmRank());
    this.ui.showEncounter(npc.name, `They want what you're holding. Offer: $${price}.`, [
      { id: 'sell', label: `Sell 1 ($${price})` },
      { id: 'leave', label: 'Nah' },
    ]);
  }

  private openWorker(npc: NPC): void {
    this.encounterNpc = npc;
    this.mode = 'overlay';
    this.input.exitLock();
    this.ui.showEncounter(npc.name, `Fade-to-black special. $${HOOKUP_PRICE}. Cinema rules apply.`, [
      { id: 'hookup', label: `Pay $${HOOKUP_PRICE}` },
      { id: 'leave', label: 'Pass' },
    ]);
  }

  private async resolveEncounter(choice: string): Promise<void> {
    const npc = this.encounterNpc;
    this.encounterNpc = null;
    if (!npc || choice === 'leave') {
      if (npc?.role === 'worker' || npc?.truth === 'worker') this.sayNpc(npc, 'greet');
      this.resume();
      return;
    }
    if (choice === 'buy') {
      const price = productBuyPrice(this.charmRank());
      if (this.player.cash < price) {
        this.sayNpc(npc, 'deal');
        this.ui.toastMsg('Not enough cash');
        this.resume();
        return;
      }
      this.player.cash -= price;
      this.player.product += 1;
      this.audio.sfxBuy();
      this.sayNpc(npc, 'deal');
      this.say(null, 'player_deal', 'player');
      this.addXp(DEAL_BUY_XP);
      this.ui.toastMsg(this.touch.armed ? 'Bought product. Tap USE to take it.' : 'Bought product. Press X to use.');
      this.resume();
      return;
    }
    if (choice === 'sell') {
      if (this.player.product <= 0) {
        this.sayNpc(npc, 'deal');
        this.resume();
        return;
      }
      const wait = this.save.buyerCd?.[npc.name] ?? 0;
      if (wait > 0) {
        this.ui.toastMsg(`${npc.name} is tapped out. Wait ${Math.ceil(wait)}s.`);
        this.resume();
        return;
      }
      const price = productSellPrice(this.charmRank());
      this.player.product -= 1;
      this.gainCash(price);
      this.noteBag();
      this.save.buyerCd = { ...(this.save.buyerCd ?? {}), [npc.name]: BUYER_DEMAND_SEC };
      this.addHeat(BUYER_SELL_HEAT);
      this.audio.sfxBuy();
      this.sayNpc(npc, 'deal');
      this.say(null, 'player_deal', 'player');
      this.addXp(DEAL_SELL_XP);
      this.ui.toastMsg(`Sold for $${price}`);
      this.persist();
      this.resume();
      return;
    }
    if (choice === 'hookup') {
      if (this.player.cash < HOOKUP_PRICE) {
        this.ui.toastMsg('Come back with cash, poet.');
        this.resume();
        return;
      }
      this.player.cash -= HOOKUP_PRICE;
      this.sayNpc(npc, 'deal');
      this.say(null, 'player_deal', 'player');
      this.ui.hideOverlay();
      const token = this.session;
      this.fading = true;
      const faded = await this.ui.fadeBlack(1400, () => this.sessionAlive(token) && this.fading);
      this.fading = false;
      if (!faded || !this.sessionAlive(token)) return;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + HOOKUP_HEAL);
      this.ui.toastMsg(`Dignity -1 · HP +${HOOKUP_HEAL} · wallet lighter`);
      this.addXp(5);
      this.resume();
    }
  }

  private openStash(): void {
    this.mode = 'overlay';
    this.input.exitLock();
    this.ui.showStash(
      this.player.cash,
      this.player.product,
      this.save.stashCash,
      this.save.stashProduct,
      this.save.stashWeapon,
      this.ammoTotal(this.save.stashAmmo),
    );
  }

  private ammoTotal(bag: Partial<Record<WeaponId, number>>): number {
    return Object.values(bag).reduce((sum, n) => sum + (n ?? 0), 0);
  }

  private resolveStash(action: string): void {
    if (action === 'deposit') {
      const c = buryAmount(this.player.cash);
      const p = buryAmount(this.player.product);
      this.player.cash -= c;
      this.player.product -= p;
      this.save.stashCash += c;
      this.save.stashProduct += p;
      for (const id of ['pistol', 'shotgun', 'smg'] as WeaponId[]) {
        const rounds = this.save.ammo[id] ?? 0;
        const bury = buryAmount(rounds);
        this.save.ammo[id] = rounds - bury;
        this.save.stashAmmo[id] = (this.save.stashAmmo[id] ?? 0) + bury;
      }
      if (this.player.weapon !== 'fists' && !this.save.stashWeapon) {
        this.save.stashWeapon = this.player.weapon;
        this.player.setWeapon('fists');
        this.save.weapon = 'fists';
      }
      this.ui.toastMsg('Buried the evidence.');
    } else if (action === 'withdraw') {
      this.player.cash += this.save.stashCash;
      this.player.product += this.save.stashProduct;
      this.save.stashCash = 0;
      this.save.stashProduct = 0;
      for (const id of ['pistol', 'shotgun', 'smg'] as WeaponId[]) {
        this.save.ammo[id] = (this.save.ammo[id] ?? 0) + (this.save.stashAmmo[id] ?? 0);
        this.save.stashAmmo[id] = 0;
      }
      if (this.save.stashWeapon) {
        this.giveWeapon(this.save.stashWeapon);
        this.save.stashWeapon = null;
      }
      this.ui.toastMsg('Dug it up.');
    }
    this.persist();
    this.resume();
  }

  private ownsWeapon(id: WeaponId): boolean {
    return this.save.ownedWeapons.includes(id) || this.save.stashWeapon === id;
  }

  private openGunShop(greet = true): void {
    const clerk = this.npcs.find((n) => n.role === 'gun_clerk');
    if (!clerk || clerk.state === 'down') {
      this.ui.toastMsg('Clip Joint is closed. Carl is face-down.');
      this.resume();
      return;
    }
    if (greet) this.sayNpc(clerk, 'greet');
    this.mode = 'overlay';
    this.input.exitLock();
    const rows = [
      ...SHOP_GUNS.map((g) => ({
        id: `buy-${g.id}`,
        label: this.ownsWeapon(g.id)
          ? `${WEAPONS[g.id].name} · Owned`
          : `${WEAPONS[g.id].name} $${g.price} · Lv ${g.level}`,
        locked: this.save.level < g.level || this.ownsWeapon(g.id),
      })),
      ...AMMO_PACKS.map((a) => ({
        id: `ammo-${a.id}`,
        label: `${WEAPONS[a.id].name} ammo +${a.rounds} $${a.price}`,
        locked: !this.ownsWeapon(a.id),
      })),
    ];
    this.ui.showGunShop(this.player.cash, this.save.level, rows);
  }

  private resolveGunShop(choice: string): void {
    const clerk = this.npcs.find((n) => n.role === 'gun_clerk') ?? null;
    if (choice === 'leave') {
      this.flushShopSpeech();
      this.resume();
      return;
    }
    if (choice.startsWith('buy-')) {
      const id = choice.slice(4) as WeaponId;
      const gun = SHOP_GUNS.find((g) => g.id === id);
      if (!gun) {
        this.resume();
        return;
      }
      if (this.ownsWeapon(id)) {
        this.ui.toastMsg('You already own that.');
        this.openGunShop(false);
        return;
      }
      if (this.save.level < gun.level) {
        this.ui.toastMsg('Carl wants a higher level.');
        this.openGunShop(false);
        return;
      }
      if (this.player.cash < gun.price) {
        this.ui.toastMsg('Not enough cash.');
        this.openGunShop(false);
        return;
      }
      this.player.cash -= gun.price;
      this.giveWeapon(id);
      this.save.ammo[id] = (this.save.ammo[id] ?? 0) + gun.ammo;
      this.audio.sfxBuy();
      if (clerk) this.sayNpc(clerk, 'deal');
      this.say(null, 'player_deal', 'player');
      this.ui.toastMsg(`Bought ${WEAPONS[id].name}`);
      this.persist();
      this.openGunShop(false);
      return;
    }
    if (choice.startsWith('ammo-')) {
      const id = choice.slice(5) as WeaponId;
      const pack = AMMO_PACKS.find((a) => a.id === id);
      if (!pack || !this.ownsWeapon(id)) {
        this.openGunShop();
        return;
      }
      if (this.player.cash < pack.price) {
        this.ui.toastMsg('Not enough cash.');
        this.openGunShop(false);
        return;
      }
      this.player.cash -= pack.price;
      this.save.ammo[id] = (this.save.ammo[id] ?? 0) + pack.rounds;
      this.audio.sfxBuy();
      if (clerk) this.sayNpc(clerk, 'deal');
      this.ui.toastMsg(`+${pack.rounds} rounds`);
      this.persist();
      this.openGunShop(false);
    }
  }

  private shopNpc(role: 'bodega_clerk' | 'trap_dealer' | 'barber', closed: string): NPC | null {
    const npc = this.npcs.find((n) => n.role === role) ?? null;
    if (!npc || npc.state === 'down') {
      this.ui.toastMsg(closed);
      this.resume();
      return null;
    }
    return npc;
  }

  private openBodega(greet = true): void {
    const clerk = this.npcs.find((n) => n.role === 'bodega_clerk');
    if ((!clerk || clerk.state === 'down') && this.save.quest === 'carry') {
      this.save.quest = 'none';
      this.ui.toastMsg('Odie is down. The sealed drop is burned.');
      this.persist();
    }
    if (!clerk || clerk.state === 'down') {
      this.ui.toastMsg('Owl Mart is closed. Odie is face-down.');
      this.resume();
      return;
    }
    this.hitOwlMart = true;
    if (this.save.quest === 'carry') {
      this.save.quest = 'done';
      this.gainCash(40);
      this.save.items.housebag = (this.save.items.housebag ?? 0) + 1;
      this.sayNpc(clerk, 'deal');
      this.ui.toastMsg('Bag dropped. +$40 and a back-room bag.');
      this.addXp(12);
      this.persist();
    } else if (greet) this.sayNpc(clerk, 'greet');
    this.mode = 'overlay';
    this.input.exitLock();
    this.ui.showBodega(
      this.player.cash,
      BODEGA_ITEMS.map((item) => {
        const soldOut =
          item.id === 'scratcher' &&
          this.save.scratchUsed + (this.save.items.scratcher ?? 0) >= SCRATCHER_CAP;
        return {
          id: item.id,
          label: soldOut
            ? `${item.name} — three a night. Machine's done.`
            : `${item.name} $${item.price} · ${item.blurb}`,
          disabled: soldOut,
        };
      }),
    );
  }

  private resolveBodega(choice: string): void {
    if (choice === 'leave') {
      this.flushShopSpeech();
      this.resume();
      return;
    }
    const item = BODEGA_ITEMS.find((i) => i.id === choice);
    const clerk = this.npcs.find((n) => n.role === 'bodega_clerk') ?? null;
    if (!item) {
      this.openBodega(false);
      return;
    }
    if (item.id === 'scratcher' && this.save.scratchUsed + (this.save.items.scratcher ?? 0) >= SCRATCHER_CAP) {
      this.ui.toastMsg('Three scratchers a night. The machine is done with you.');
      this.openBodega(false);
      return;
    }
    if (this.player.cash < item.price) {
      if (clerk) this.sayNpc(clerk, 'broke');
      this.ui.toastMsg('Not enough cash.');
      this.openBodega(false);
      return;
    }
    this.player.cash -= item.price;
    this.save.items[item.id] = (this.save.items[item.id] ?? 0) + 1;
    this.audio.sfxBuy();
    if (clerk) this.sayNpc(clerk, 'deal');
    this.ui.toastMsg(`Bought ${item.name}. Use it from pockets.`);
    this.persist();
    this.openBodega(false);
  }

  private openTrap(greet = true): void {
    const dealer = this.npcs.find((n) => n.role === 'trap_dealer');
    if (!dealer) {
      const blown = this.npcs.some((n) => n.name === 'Back Room Bo');
      this.ui.toastMsg(blown ? 'Back room is blown. Bo made you.' : 'Back room is empty.');
      this.resume();
      return;
    }
    if (dealer.state === 'down') {
      this.ui.toastMsg('Back room is empty. Bo is face-down.');
      this.resume();
      return;
    }
    if (!dealer.revealed) {
      dealer.revealed = true;
      if (dealer.truth === 'cop') {
        this.say(dealer, 'trap_sting', 'undercover');
        dealer.role = 'cop_patrol';
        dealer.voiceKey = 'cop';
        dealer.state = 'chase';
        this.addHeat(36);
        this.audio.playSirenWhoop();
        this.addXp(6);
        this.persist();
        this.resume();
        return;
      }
    }
    this.foundDealer = true;
    if (greet) this.sayNpc(dealer, 'greet');
    this.mode = 'overlay';
    this.input.exitLock();
    const price = housebagPrice(this.charmRank());
    const rows = [{ id: 'buy', label: `Back-room bag $${price} · heavier HP + longer high` }];
    if (this.save.quest === 'none') rows.push({ id: 'quest', label: 'Take the sealed drop to Owl Mart' });
    if (this.save.quest === 'carry') rows.push({ id: 'quest', label: 'Drop is in your pocket. Take it to Owl Mart.' });
    this.ui.showTrap(this.player.cash, rows);
  }

  private resolveTrap(choice: string): void {
    const dealer = this.npcs.find((n) => n.role === 'trap_dealer') ?? null;
    if (choice === 'leave') {
      this.flushShopSpeech();
      this.resume();
      return;
    }
    if (choice === 'quest') {
      if (this.save.quest === 'none') {
        this.save.quest = 'carry';
        if (dealer) this.sayNpc(dealer, 'ambient');
        this.ui.toastMsg('Sealed bag. Owl Mart. Do not open it.');
        this.persist();
      }
      this.openTrap(false);
      return;
    }
    if (choice === 'buy') {
      const price = housebagPrice(this.charmRank());
      if (this.player.cash < price) {
        if (dealer) this.sayNpc(dealer, 'broke');
        this.ui.toastMsg('Not enough cash.');
        this.openTrap(false);
        return;
      }
      this.player.cash -= price;
      this.save.items.housebag = (this.save.items.housebag ?? 0) + 1;
      this.audio.sfxBuy();
      if (dealer) this.sayNpc(dealer, 'deal');
      this.ui.toastMsg('Back-room bag pocketed.');
      this.addXp(8);
      this.persist();
      this.openTrap(false);
    }
  }

  private openBarber(greet = true): void {
    const barber = this.shopNpc('barber', 'Fade Or Die is closed. Cass is face-down.');
    if (!barber) return;
    if (greet) this.sayNpc(barber, 'greet');
    this.mode = 'overlay';
    this.input.exitLock();
    this.ui.showBarber(this.player.cash, this.save.fadeNight);
  }

  private resolveBarber(choice: string): void {
    const barber = this.npcs.find((n) => n.role === 'barber') ?? null;
    if (choice === 'leave') {
      this.flushShopSpeech();
      this.resume();
      return;
    }
    if (choice === 'fade') {
      if (this.save.fadeNight) {
        this.ui.toastMsg('Already faded tonight.');
        this.openBarber(false);
        return;
      }
      if (this.player.cash < 25) {
        if (barber) this.sayNpc(barber, 'broke');
        this.ui.toastMsg('Not enough cash.');
        this.openBarber(false);
        return;
      }
      this.player.cash -= 25;
      this.save.fadeNight = true;
      this.audio.sfxBuy();
      if (barber) this.sayNpc(barber, 'deal');
      this.ui.toastMsg('Fresh fade. Prices like you better tonight.');
      this.persist();
      this.openBarber(false);
    }
  }

  private useItem(id: ItemId): void {
    const count = this.save.items[id] ?? 0;
    if (count <= 0) {
      this.ui.toastMsg('Pockets are empty of that.');
      return;
    }
    if (id === 'chips' && this.player.regenLeft > 0) {
      this.ui.toastMsg('Still chewing. Finish the bag first.');
      return;
    }
    if (id === 'smokes' && this.speedLeft > 0) {
      this.ui.toastMsg('Already lit. Let that one burn out.');
      return;
    }
    if (id === 'scratcher' && (this.scratchCd > 0 || this.save.scratchUsed >= SCRATCHER_CAP)) {
      this.ui.toastMsg(
        this.save.scratchUsed >= SCRATCHER_CAP
          ? 'Three scratchers a night. The machine is done with you.'
          : 'Scratcher needs a minute.',
      );
      return;
    }
    this.save.items[id] = count - 1;
    this.audio.sfxItem();
    if (id === 'chips') {
      this.player.regenLeft = CHIPS_REGEN_SEC;
      this.player.regenRate = CHIPS_REGEN_RATE;
      this.ui.toastMsg(`Chips in. +${CHIPS_HEAL} HP if you live that long.`);
    } else if (id === 'soda') {
      this.player.stamina = this.player.maxStamina;
      this.ui.toastMsg('Soda down. Stamina back.');
    } else if (id === 'smokes') {
      this.speedLeft = SMOKES_SEC;
      this.ui.toastMsg('Short speed kick.');
    } else if (id === 'scratcher') {
      this.scratchCd = SCRATCHER_CD;
      this.save.scratchUsed += 1;
      this.luckLeft = LUCK_SEC;
      const win = Math.random() < SCRATCHER_WIN;
      if (win) {
        const prize = SCRATCHER_PRIZE_MIN + Math.floor(Math.random() * (SCRATCHER_PRIZE_MAX - SCRATCHER_PRIZE_MIN + 1));
        this.gainCash(prize);
        this.ui.toastMsg(`Scratcher hit. +$${prize}. Luck sticks.`);
      } else {
        this.ui.toastMsg('Scratcher lost. Luck still sticks for a bit.');
      }
    } else if (id === 'housebag') {
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + HOUSEBAG_HEAL);
      this.highLeft = Math.max(this.highLeft, HOUSEBAG_HIGH_SEC);
      this.noteBag();
      this.ui.toastMsg(`Back-room bag. HP jumps. High holds ${HOUSEBAG_HIGH_SEC}s.`);
    }
    this.persist();
  }

  private openInventory(refresh = false): void {
    if (!refresh && this.mode !== 'play') return;
    this.mode = 'overlay';
    this.input.exitLock();
    const weapons = this.save.ownedWeapons
      .filter((id) => id !== this.save.stashWeapon)
      .map((id) => ({
        id,
        label: `${WEAPONS[id].name}${WEAPONS[id].isRanged ? ` (${this.save.ammo[id] ?? 0})` : ''}`,
      }));
    const items = (Object.keys(ITEMS) as ItemId[])
      .filter((id) => (this.save.items[id] ?? 0) > 0)
      .map((id) => ({ id, label: `Use ${ITEMS[id].name} x${this.save.items[id]}` }));
    this.ui.showInventory(
      [
        `Cash $${Math.floor(this.player.cash)}`,
        `Product ${this.player.product} · Scrap ${this.player.scrap}`,
        `Board ${this.player.hasBoard ? 'yes' : 'no'}`,
        `Stash gun ${this.save.stashWeapon ? WEAPONS[this.save.stashWeapon].name : 'empty'}`,
        this.save.quest === 'carry' ? 'Quest: sealed bag for Owl Mart' : this.save.fadeNight ? 'Fade: prices like you tonight' : 'No errand',
      ],
      weapons,
      items,
    );
  }

  private resolveInventory(choice: string): void {
    if (choice.startsWith('item-')) {
      this.useItem(choice.slice(5) as ItemId);
      this.openInventory(true);
      return;
    }
    if (
      choice !== 'leave' &&
      choice !== this.save.stashWeapon &&
      this.save.ownedWeapons.includes(choice as WeaponId)
    ) {
      this.giveWeapon(choice as WeaponId);
    }
    this.resume();
  }

  private useProduct(): void {
    if (this.player.product <= 0) {
      this.ui.toastMsg('Nothing to use. Find a corner.');
      return;
    }
    this.player.product -= 1;
    this.noteBag();
    this.player.hp = Math.min(this.player.maxHp, this.player.hp + PRODUCT_HEAL);
    this.highLeft = Math.max(this.highLeft, PRODUCT_HIGH_SEC);
    this.audio.sfxPickup();
    this.say(null, 'player_ambient', 'player');
    this.ui.toastMsg(`The high holds. Drain pauses ${PRODUCT_HIGH_SEC}s.`);
    this.persist();
  }

  private tryRecruit(): void {
    if (this.perk('gang') <= 0) {
      this.ui.toastMsg('Form a crew first (level perk).');
      return;
    }
    const npc = this.nearestNpc(INTERACT_RANGE);
    if (!npc || npc.recruited) {
      this.cycleCrewOrders();
      return;
    }
    if (npc.role !== 'wanderer' && npc.role !== 'buyer') {
      this.ui.toastMsg('They are not joining your LinkedIn.');
      return;
    }
    if (this.npcs.filter((n) => n.recruited).length >= CREW_MAX) {
      this.ui.toastMsg(`Crew is full (${CREW_MAX}).`);
      return;
    }
    if (this.player.cash < CREW_RECRUIT_COST) {
      this.ui.toastMsg(`Recruiting costs $${CREW_RECRUIT_COST}.`);
      return;
    }
    this.player.cash -= CREW_RECRUIT_COST;
    this.recruitNpc(npc, 'follow', true);
    this.addXp(CREW_RECRUIT_XP);
    this.ui.toastMsg(`${npc.name} joined the crew`);
    this.persist();
  }

  private cycleCrewOrders(): void {
    const crew = this.npcs.filter((n) => n.recruited);
    if (!crew.length) return;
    const order: Array<NPC['job']> = ['follow', 'sell', 'scrap'];
    for (const n of crew) {
      const i = order.indexOf(n.job);
      n.job = order[(i + 1) % order.length]!;
      n.state = n.job === 'follow' ? 'follow' : 'work';
      if (n.job === 'sell') {
        n.targetX = 4;
        n.targetZ = 12;
      }
      if (n.job === 'scrap') {
        n.targetX = -32;
        n.targetZ = 26;
      }
    }
    const job = crew[0]!.job;
    this.ui.toastMsg(`Crew orders: ${job}`);
    this.sayNpc(crew[0]!, 'deal');
    this.persist();
  }

  private attack(): void {
    const w = WEAPONS[this.player.weapon];
    const speedMul = 1 - this.perk('weapon_speed') * 0.12;
    if (this.player.attackCd > 0) return;
    this.player.attackCd = w.cooldown * speedMul;
    if (w.isRanged) {
      const rounds = this.save.ammo[w.id] ?? 0;
      if (rounds <= 0) {
        this.ui.toastMsg('Empty. Buy ammo at Clip Joint.');
        this.player.attackCd = 0.2;
        return;
      }
      this.save.ammo[w.id] = rounds - 1;
      this.audio.sfxGun();
    } else this.audio.sfxSwing();

    const yaw = this.camYaw;
    const mx = this.player.x + Math.sin(yaw) * 1.28;
    const mz = this.player.z + Math.cos(yaw) * 1.28;
    if (w.isRanged) this.fx.muzzle(mx, this.player.y + 1.38, mz);

    const dmgMul = 1 + this.perk('weapon_damage') * 0.25;
    const cone = w.spread ?? (w.isRanged ? 0.35 : 0.9);
    const hits: Array<{ n: NPC; dist: number }> = [];
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      const dx = n.x - this.player.x;
      const dz = n.z - this.player.z;
      const dist = Math.hypot(dx, dz);
      if (dist > w.range) continue;
      const facing = Math.atan2(dx, dz);
      let diff = facing - (w.isRanged ? this.camYaw : this.player.yaw);
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > cone) continue;
      if (w.isRanged && !this.hasLineOfSight(n.x, n.z)) continue;
      hits.push({ n, dist });
    }
    hits.sort((a, b) => a.dist - b.dist);
    const pellets = w.pellets ?? 1;
    const victims = pellets > 1 ? hits : hits.slice(0, 1);
    let hit = false;
    for (const { n, dist } of victims) {
      hit = true;
      const falloff = pellets > 1 ? Math.max(0.4, 1 - dist / (w.range * 1.35)) : 1;
      const dmg = w.damage * pellets * falloff * dmgMul;
      const down = n.takeDamage(dmg);
      this.noteFight(n.name);
      this.fx.popup('dmg', dmg, n.x, 1.7, n.z);
      this.fx.triggerHitstop();
      if (w.isRanged) {
        this.fx.tracer(mx, this.player.y + 1.42, mz, n.x, 1.35, n.z);
      }
      if (w.knockback) {
        const push = w.knockback * falloff;
        const len = Math.hypot(n.x - this.player.x, n.z - this.player.z) || 1;
        const dx = ((n.x - this.player.x) / len) * push;
        const dz = ((n.z - this.player.z) / len) * push;
        n.displace(dx, dz, this.world.colliders, this.world.bounds);
      }
      if (n.role === 'wanderer' || n.role === 'buyer' || n.role === 'clerk' || n.role === 'bodega_clerk' || n.role === 'barber') {
        this.addHeat(12);
      }
      if (n.role === 'cop_patrol' || n.truth === 'cop' || n.role === 'gun_clerk') {
        this.addHeat(22);
      }
      if (down) this.onNpcKilled(n);
      else this.sayNpc(n, 'hit');
    }
    if (hit) this.audio.sfxHit();
    if (!hit) {
      this.ui.setPrompt(null);
      if (w.isRanged) {
        const y0 = this.player.y + 1.42;
        const x1 = this.player.x + Math.sin(yaw) * w.range;
        const z1 = this.player.z + Math.cos(yaw) * w.range;
        const y1 = 1.2;
        const clip = cameraBlocked(mx, y0, mz, x1, y1, z1, this.world.colliders);
        this.fx.tracer(mx, y0, mz, mx + (x1 - mx) * clip, y0 + (y1 - y0) * clip, mz + (z1 - mz) * clip);
      }
    }
  }

  private onNpcKilled(n: NPC): void {
    this.addXp(KILL_XP);
    this.sayNpc(n, 'die');
    if (n.weaponDrop && Math.random() < 0.7) {
      this.giveWeapon(n.weaponDrop);
      this.ensureAmmo(n.weaponDrop);
      this.ui.toastMsg(`Took ${WEAPONS[n.weaponDrop].name} off ${n.name}`);
    }
    const loot = 6 + Math.floor(Math.random() * 14);
    this.world.spawnDrop(n.x + 0.4, n.z, loot, this.world.colliders, this.world.bounds);
    this.ui.toastMsg(`${n.name} dropped $${loot}`);
    const civilian =
      n.role === 'wanderer' ||
      n.role === 'buyer' ||
      n.role === 'clerk' ||
      n.role === 'worker' ||
      n.role === 'gun_clerk' ||
      n.role === 'bodega_clerk' ||
      n.role === 'barber';
    this.addHeat(n.role === 'cop_patrol' ? 34 : civilian ? 22 : 14);
    for (const other of this.npcs) {
      if (other === n || other.state === 'down') continue;
      const d = Math.hypot(other.x - n.x, other.z - n.z);
      if (other.role === 'cop_patrol' && d < 32) other.state = 'chase';
      else if ((other.role === 'rival' || other.truth === 'rival') && d < 18) other.state = 'fight';
      else if (d < 12 && (other.role === 'wanderer' || other.role === 'buyer' || other.role === 'worker')) {
        other.state = 'flee';
      }
    }
    const witness = this.npcs.find((o) => o !== n && o.state === 'flee');
    if (witness) {
      const token = this.session;
      window.setTimeout(() => {
        if (!this.sessionAlive(token) || this.mode !== 'play' || witness.state !== 'flee') return;
        this.sayNpc(witness, 'ambient');
      }, 1600);
    }
    if (n.recruited) this.ui.toastMsg(`${n.name} is down. Crew respawns later.`);
    if (witness || n.role === 'cop_patrol' || this.save.heat >= 35) this.audio.playSirenWhoop();
    this.persist();
  }

  private stealFrom(npc: NPC): void {
    if (npc.robbed) {
      this.ui.toastMsg(`${npc.name}'s pockets are already empty.`);
      return;
    }
    if (npc.pickCd > 0) {
      this.ui.toastMsg(`Wait ${Math.ceil(npc.pickCd)}s. They felt that.`);
      return;
    }
    npc.pickCd = PICKPOCKET_CD;
    const chance = pickpocketChance(this.perk('charm'), this.player.crouching);
    if (Math.random() < chance) {
      const loot = pickpocketLoot();
      this.gainCash(loot);
      this.addHeat(10);
      this.say(null, 'player_deal', 'player');
      this.sayNpc(npc, 'hit');
      this.ui.toastMsg(`Pickpocket +$${loot}`);
      this.addXp(PICKPOCKET_XP);
      npc.robbed = true;
      npc.state = 'flee';
    } else {
      this.sayNpc(npc, 'hit');
      this.addHeat(16);
      this.ui.toastMsg(`${npc.name} felt the lift. ${PICKPOCKET_CD}s before another try.`);
      npc.state = 'flee';
    }
    this.persist();
  }

  private updateCombat(dt: number): void {
    for (const n of this.npcs) {
      if (n.state !== 'fight' && n.state !== 'chase') continue;
      const d = Math.hypot(n.x - this.player.x, n.z - this.player.z);
      if (n.state === 'chase' && d < 1.5) {
        this.arrest();
        return;
      }
      if (n.state === 'fight' && d < 1.7 && n.attackCd <= 0) {
        n.attackCd = 0.85;
        const dmg = this.player.takeDamage(7 + Math.random() * 5);
        if (dmg > 0) {
          this.audio.sfxHurt();
          this.say(null, 'player_hit', 'player');
          this.noteFight(n.name);
          this.fx.popup('hurt', dmg, this.player.x, 1.8, this.player.z);
          this.fx.triggerHitstop();
        }
      }
      if (n.recruited) continue;
    }
    // Crew fights nearby hostiles
    for (const g of this.npcs.filter((n) => n.recruited && n.state !== 'down')) {
      for (const h of this.npcs) {
        if (h.state !== 'fight' && h.state !== 'chase') continue;
        if (Math.hypot(g.x - h.x, g.z - h.z) < 1.8 && g.attackCd <= 0) {
          g.attackCd = 0.9;
          if (h.takeDamage(9)) this.onNpcKilled(h);
        }
      }
      if (g.state === 'fight' || Math.hypot(g.x - this.player.x, g.z - this.player.z) < 10) {
        const threat = this.npcs.find(
          (h) => (h.state === 'fight' || h.state === 'chase') && Math.hypot(h.x - g.x, h.z - g.z) < 8,
        );
        if (threat) {
          g.state = 'fight';
          g.targetX = threat.x;
          g.targetZ = threat.z;
        } else if (g.job === 'follow') g.state = 'follow';
      }
    }
    void dt;
  }

  private arrest(): void {
    const arresting = this.npcs.find((n) => n.state === 'chase');
    if (arresting) this.sayNpc(arresting, 'greet');
    const seized = Math.floor(this.player.cash * 0.4);
    this.player.cash -= seized;
    this.player.product = 0;
    this.save.heat = 8;
    this.player.hp = Math.max(18, this.player.hp - 12);
    this.player.x = -8.8;
    this.player.z = 10.6;
    this.player.resetMotion();
    this.leanAmt = 0;
    for (const n of this.npcs) {
      if (n.state === 'chase') n.state = 'wander';
    }
    if (this.save.quest === 'carry') {
      this.save.quest = 'none';
      this.ui.toastMsg(`Busted. Lost $${seized}, your product, and the sealed drop.`);
    } else {
      this.ui.toastMsg(`Busted. Lost $${seized} and your product.`);
    }
    this.persist();
  }

  private updatePassive(dt: number): void {
    this.speedLeft = Math.max(0, this.speedLeft - dt);
    this.luckLeft = Math.max(0, this.luckLeft - dt);
    this.scratchCd = Math.max(0, this.scratchCd - dt);
    this.highLeft = Math.max(0, this.highLeft - dt);
    this.crewScrapPayCd = Math.max(0, this.crewScrapPayCd - dt);
    this.tickScrapRespawn(dt);
    this.tickBuyerDemand(dt);
    this.player.speedMul = this.speedLeft > 0 ? 1.18 : 1;
    const drain = drainRate(this.perk('slow_drain'));
    if (this.highLeft <= 0) this.player.hp -= drain * dt;
    if (this.player.hp <= 0) {
      this.die('Came down too hard.');
      return;
    }
    const progress = nightProgress(this.nightClock);
    const nightIndex = this.save.nightIndex ?? 1;
    const nightDt = dt * this.nightScale;
    this.save.heat = Math.max(0, this.save.heat - nightDt * heatDecayPerSec(progress, nightIndex));
    this.save.heat = Math.max(this.save.heat, nightHeatFloor(progress, nightIndex));
    this.playTime += dt;
    this.nightClock = clampNightClock(this.nightClock + nightDt);
    this.tickNightEscalation(dt, progress);
    if (this.player.hp <= 0) {
      this.die('Came down too hard.');
      return;
    }
    if (reachedDawn(this.nightClock)) {
      this.showDawn();
      return;
    }
    if (this.save.quest === 'carry') {
      const odie = this.npcs.find((n) => n.role === 'bodega_clerk');
      if (!odie || odie.state === 'down') {
        this.save.quest = 'none';
        this.ui.toastMsg('Odie is down. The sealed drop is burned.');
        this.persist();
      }
    }
    this.surviveXp += dt;
    if (this.surviveXp >= SURVIVE_XP_EVERY) {
      this.surviveXp = 0;
      this.addXp(SURVIVE_XP);
    }
    const claimedScrap = new Set<string>();
    for (const n of this.npcs) {
      if (!n.recruited || n.job !== 'scrap' || n.state === 'down') continue;
      if (n.scrapTargetId) claimedScrap.add(n.scrapTargetId);
    }
    for (const n of this.npcs) {
      if (!n.recruited || n.job === 'follow' || n.state === 'down') continue;
      if (n.job === 'sell') {
        n.jobTimer += dt;
        if (n.jobTimer > CREW_SELL_SEC) {
          n.jobTimer = 0;
          // Keep one bag and a usable HP floor so crew sales cannot flatline the player.
          if (this.player.product > 1 && this.player.hp >= 40) {
            this.player.product -= 1;
            const pay = productSellPrice(0) - CREW_SELL_CUT;
            this.gainCash(pay);
            this.noteBag();
            this.ui.toastMsg(`${n.name} sold a bag (+$${pay})`);
            this.addXp(CREW_SELL_XP);
          }
        }
        continue;
      }
      if (n.job !== 'scrap') continue;
      const pile = this.crewScrapTarget(n, claimedScrap);
      if (!pile) {
        n.scrapTargetId = null;
        n.targetX = -32;
        n.targetZ = 26;
        n.jobTimer = 0;
        continue;
      }
      n.scrapTargetId = pile.id;
      claimedScrap.add(pile.id);
      n.targetX = pile.x;
      n.targetZ = pile.z;
      const dist = Math.hypot(n.x - pile.x, n.z - pile.z);
      if (dist > CREW_SCRAP_RANGE) {
        const moved = Math.hypot(n.x - n.scrapLastX, n.z - n.scrapLastZ);
        if (moved < CREW_STUCK_MOVE) n.scrapStuckT += dt;
        else {
          n.scrapStuckT = 0;
          n.scrapLastX = n.x;
          n.scrapLastZ = n.z;
        }
        if (n.scrapStuckT >= CREW_STUCK_SEC) {
          claimedScrap.delete(pile.id);
          n.scrapTargetId = null;
          n.scrapStuckT = 0;
          const side = (n.id % 2 === 0 ? 1 : -1) * 1.6;
          n.displace(side, -side * 0.6, this.world.colliders, this.world.bounds);
        }
        continue;
      }
      n.scrapStuckT = 0;
      n.jobTimer += dt;
      if (n.jobTimer > CREW_JOB_SEC && this.crewScrapPayCd <= 0) {
        n.jobTimer = 0;
        this.crewScrapPayCd = CREW_SCRAP_PAY_SEC;
        this.takeScrapPile(pile);
        n.scrapTargetId = null;
        this.player.scrap += 1;
        this.ui.toastMsg(`${n.name} hauled scrap from the pile`);
        this.addXp(CREW_SCRAP_XP);
        this.persist();
      }
    }
    if (this.player.hp <= 0) this.die('Came down too hard.');
  }

  private separateBodies(): void {
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      if (this.player.y >= n.y + 1.45) continue;
      let dx = this.player.x - n.x;
      let dz = this.player.z - n.z;
      let dist = Math.hypot(dx, dz);
      const min = this.player.radius + n.radius;
      if (dist <= 0.001) {
        dx = 1;
        dz = 0;
        dist = 1;
      }
      if (dist < min) {
        const push = (min - dist) / dist;
        this.player.x += dx * push * 0.55;
        this.player.z += dz * push * 0.55;
        n.displace(-dx * push * 0.45, -dz * push * 0.45, this.world.colliders, this.world.bounds);
      }
    }
    for (let i = 0; i < this.npcs.length; i++) {
      const a = this.npcs[i]!;
      if (a.state === 'down') continue;
      for (let j = i + 1; j < this.npcs.length; j++) {
        const b = this.npcs[j]!;
        if (b.state === 'down') continue;
        let dx = a.x - b.x;
        let dz = a.z - b.z;
        let dist = Math.hypot(dx, dz);
        const min = a.radius + b.radius;
        if (dist <= 0.001) {
          dx = 1;
          dz = 0;
          dist = 1;
        }
        if (dist < min) {
          const push = ((min - dist) / dist) * 0.5;
          a.displace(dx * push, dz * push, this.world.colliders, this.world.bounds);
          b.displace(-dx * push, -dz * push, this.world.colliders, this.world.bounds);
        }
      }
    }
  }

  private updateBumps(dt: number): void {
    this.bumpCd = Math.max(0, this.bumpCd - dt);
    if (this.bumpCd > 0) return;
    for (const n of this.npcs) {
      if (n.state === 'down' || n.state === 'fight' || n.state === 'chase' || n.recruited) continue;
      if (Math.hypot(n.x - this.player.x, n.z - this.player.z) < 0.95) {
        this.bumpCd = 2.4;
        this.sayNpc(n, 'hit');
        break;
      }
    }
  }

  private updateCamera(): void {
    if (this.portrait) {
      const p = this.portrait;
      if (p.npc) {
        p.npc.yaw = 0;
        p.npc.mesh.rotation.y = 0;
        p.x = p.npc.x + 0.08;
        p.y = 1.34;
        p.z = p.npc.z + 1.55;
        p.lx = p.npc.x;
        p.ly = 1.22;
        p.lz = p.npc.z;
      }
      this.camera.up.set(0, 1, 0);
      this.camera.position.set(p.x, p.y, p.z);
      this.camera.lookAt(p.lx, p.ly, p.lz);
      return;
    }
    const dist = 5.8;
    const px = this.mode === 'play' ? this.renderX : this.player.x;
    const py = this.mode === 'play' ? this.renderY : this.player.y;
    const pz = this.mode === 'play' ? this.renderZ : this.player.z;
    const crouchTarget = this.player.crouching ? 0.42 : 0;
    this.crouchDrop += (crouchTarget - this.crouchDrop) * (1 - Math.exp(-10 * this.frameDt));
    const crouchDrop = this.crouchDrop;
    const lean = this.mode === 'play' ? this.input.lean() : 0;
    this.leanAmt += (lean - this.leanAmt) * (1 - Math.exp(-12 * this.frameDt));
    const sideX = Math.cos(this.camYaw);
    const sideZ = -Math.sin(this.camYaw);
    const headY = py + (this.player.crouching ? 1.02 : 1.48);
    const lookLift = Math.max(0, -this.camPitch) * 2.8;
    const lookY = py + (this.player.crouching ? 0.78 : 1.28) + lookLift;
    const heightPitch = Math.max(this.camPitch, 0.08);
    const height = py + 2.05 + heightPitch * 1.15 - crouchDrop;
    const leanSide = this.leanAmt * 1.45;

    let cy = Math.max(py + 0.52, Math.min(height, lookY + 1.45));
    for (const room of this.world.interiors) {
      if (px > room.minX && px < room.maxX && pz > room.minZ && pz < room.maxZ) {
        cy = Math.min(cy, 3.12);
      }
    }
    const hit = cameraSphere(
      px,
      headY,
      pz,
      px - Math.sin(this.camYaw) * dist + sideX * leanSide,
      cy,
      pz - Math.cos(this.camYaw) * dist + sideZ * leanSide,
      0.28,
      this.world.colliders,
    );
    const targetBoom = Math.max(0.45, hit * dist - 0.18);
    const boomRate = targetBoom < this.camBoom ? 16 : 8;
    this.camBoom += (targetBoom - this.camBoom) * (1 - Math.exp(-boomRate * this.frameDt));
    let cx = px - Math.sin(this.camYaw) * this.camBoom + sideX * leanSide;
    let cz = pz - Math.cos(this.camYaw) * this.camBoom + sideZ * leanSide;
    if (cameraInside(cx, cy, cz, this.world.colliders)) {
      this.camBoom = Math.max(0.45, this.camBoom * 0.82);
      cx = px - Math.sin(this.camYaw) * this.camBoom + sideX * leanSide;
      cz = pz - Math.cos(this.camYaw) * this.camBoom + sideZ * leanSide;
    }
    for (const room of this.world.interiors) {
      if (px > room.minX && px < room.maxX && pz > room.minZ && pz < room.maxZ) {
        cx = Math.max(room.minX + 0.2, Math.min(room.maxX - 0.2, cx));
        cz = Math.max(room.minZ + 0.2, Math.min(room.maxZ - 0.2, cz));
      }
    }
    const follow = 1 - Math.exp(-14 * this.frameDt);
    this.camX += (cx - this.camX) * follow;
    this.camY += (cy - this.camY) * follow;
    this.camZ += (cz - this.camZ) * follow;
    if (cameraInside(this.camX, this.camY, this.camZ, this.world.colliders)) {
      for (let step = 0.2; step <= 1; step += 0.2) {
        const tx = px + (this.camX - px) * (1 - step);
        const ty = py + 1.4 + (this.camY - py - 1.4) * (1 - step);
        const tz = pz + (this.camZ - pz) * (1 - step);
        if (!cameraInside(tx, ty, tz, this.world.colliders)) {
          this.camX = tx;
          this.camY = ty;
          this.camZ = tz;
          break;
        }
      }
    }
    this.world.fadeFrom(this.camX, this.camY, this.camZ, px, pz);
    this.world.syncTrapBulb(this.camX, this.camY, this.camZ, px, pz);
    this.camera.up.set(0, 1, 0);
    this.camera.position.set(this.camX, this.camY, this.camZ);
    this.camera.lookAt(
      px + sideX * this.leanAmt * 0.95,
      lookY,
      pz + sideZ * this.leanAmt * 0.95,
    );
    if (Math.abs(this.leanAmt) > 0.001) this.camera.rotateZ(-this.leanAmt * 0.32);
  }

  private applyGfx(mode: GfxMode): void {
    this.look.setMode(mode);
    const shadows = mode === 'full' && !this.mobile;
    this.renderer.shadowMap.enabled = shadows;
    this.world.setQuality(mode);
    const pixelRatio = mode === 'full' && !this.mobile ? Math.min(window.devicePixelRatio, 1.5) : 1;
    this.renderer.setPixelRatio(pixelRatio);
    this.resize();
  }

  private resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const offScale = this.look.mode === 'off' ? 0.58 : 1;
    this.renderer.setSize(Math.max(2, Math.floor(w * offScale)), Math.max(2, Math.floor(h * offScale)), false);
    this.look.resize(w, h);
  }

  private latchPlayInput(): void {
    this.pendingJump = this.pendingJump || this.input.jumpPressed;
    this.pendingSkate = this.pendingSkate || this.input.skatePressed;
    this.pendingInteract = this.pendingInteract || this.input.interactPressed;
    this.pendingAttack = this.pendingAttack || this.input.attackPressed;
    this.pendingPickpocket = this.pendingPickpocket || this.input.pickpocketPressed;
    this.pendingUse = this.pendingUse || this.input.usePressed;
    this.pendingRecruit = this.pendingRecruit || this.input.recruitPressed;
    this.pendingInventory = this.pendingInventory || this.input.inventoryPressed;
  }

  private clearPendingPlayInput(): void {
    this.pendingJump = false;
    this.pendingSkate = false;
    this.pendingInteract = false;
    this.pendingAttack = false;
    this.pendingPickpocket = false;
    this.pendingUse = false;
    this.pendingRecruit = false;
    this.pendingInventory = false;
  }

  private simulatePlay(dt: number, consumePresses: boolean): void {
    this.time += dt;
    this.world.update(dt, this.time, this.player.x, this.player.z, this.player.sprinting);
    this.world.life.updateWind(this.time);
    this.world.life.update(dt, this.time, this.player.x, this.player.z, this.player.sprinting, () => this.audio.sfxRat());
    if (this.pendingLevel) return;

    const sprint = this.input.sprintHeld();
    const wasSkating = this.player.skating;
    const wasBail = this.player.bailTimer;
    this.player.update(
      dt,
      this.input.axis(),
      this.camYaw,
      {
        sprint,
        jump: consumePresses && this.pendingJump,
        crouch: this.input.crouchHeld(),
        sprintRank: this.perk('sprint'),
        skate: consumePresses && this.pendingSkate,
      },
      this.world.colliders,
      this.world.bounds,
    );
    if (this.player.skating && !wasSkating) {
      this.ui.toastMsg('Rolling.');
      this.say(null, 'player_skate', 'player');
    }
    if (this.player.crouching && !this.wasCrouch) this.say(null, 'player_sneak', 'player');
    this.wasCrouch = this.player.crouching;
    if (!this.player.skating && wasSkating && this.player.bailTimer > wasBail) {
      this.audio.sfxBail();
      this.say(null, 'player_hit', 'player');
    }
    this.wheelCd -= dt;
    if (this.player.skating && this.wheelCd <= 0) {
      this.wheelCd = 0.12;
      this.audio.sfxWheels(Math.hypot(this.player.boardVx, this.player.boardVz));
    }
    const notice = this.player.crouching ? 0.55 : 1;
    if (this.portrait?.npc) {
      animateWalk(this.portrait.npc.mesh, this.time, false);
    } else {
      this.barkGlobal = Math.max(0, this.barkGlobal - dt);
      for (const n of this.npcs) {
        n.update(
          dt,
          this.player.x,
          this.player.z,
          this.world.colliders,
          this.world.bounds,
          this.save.heat,
          notice,
          this.npcs,
          copHeatThreshold(nightProgress(this.nightClock), this.save.nightIndex ?? 1),
          copNoticeRange(nightProgress(this.nightClock), this.save.nightIndex ?? 1),
        );
        if (
          n.state !== 'down' &&
          this.barkGlobal <= 0 &&
          n.barkCd <= 0 &&
          Math.hypot(n.x - this.player.x, n.z - this.player.z) < BARK_RANGE
        ) {
          n.barkCd = 14 + Math.random() * 10;
          this.barkGlobal = 5.5;
          if (Math.random() < 0.4) this.sayNpc(n, 'ambient');
        }
        const near = Math.hypot(n.x - this.player.x, n.z - this.player.z);
        if (this.barkGlobal <= 0 && n.barkCd <= 0 && near < 5.2 && n.state !== 'down') {
          if (this.player.skating) {
            n.barkCd = 12;
            this.barkGlobal = 4;
            this.sayNpc(n, 'skate');
          } else if (this.player.crouching) {
            n.barkCd = 12;
            this.barkGlobal = 4;
            this.sayNpc(n, 'sneak');
          }
        }
      }
    }
    this.separateBodies();
    const held = resolveCapsule(
      this.player.x,
      this.player.z,
      this.player.y,
      this.player.radius,
      this.player.height,
      this.world.colliders,
      this.world.bounds,
      this.player.grounded ? 0.45 : 0.12,
    );
    this.player.x = held.x;
    this.player.z = held.z;
    this.player.syncMesh();
    for (const n of this.npcs) {
      if (n.state === 'down') continue;
      n.resolveMove(this.world.colliders, this.world.bounds);
      const posting = n.state !== 'fight' && n.state !== 'chase' && n.state !== 'flee' && n.state !== 'follow';
      const atPost = Math.hypot(n.x - n.homeX, n.z - n.homeZ) < 1.8;
      if (posting && atPost && n.role === 'bodega_clerk') n.x = Math.min(n.x, n.homeX + 0.15);
      if (posting && atPost && (n.role === 'trap_dealer' || n.role === 'barber')) n.x = Math.max(n.x, n.homeX - 0.15);
      if (posting) n.resolveMove(this.world.colliders, this.world.bounds);
      n.sync();
    }
    if (consumePresses) {
      if (this.pendingInteract) this.interact();
      if (this.pendingAttack) this.attack();
      if (this.pendingPickpocket) {
        const npc = this.nearestNpc(INTERACT_RANGE);
        if (npc && (npc.role === 'wanderer' || npc.role === 'buyer')) this.stealFrom(npc);
        else this.ui.toastMsg('Nobody close enough to lift.');
      }
      if (this.pendingUse) this.useProduct();
      if (this.pendingRecruit) this.tryRecruit();
      if (this.pendingInventory) this.openInventory();
      this.clearPendingPlayInput();
    }
    this.updateCombat(dt);
    this.updatePassive(dt);
    if (this.mode !== 'play') return;
    this.updateBumps(dt);
    this.lastAutosave += dt;
    if (this.lastAutosave > 8) {
      this.lastAutosave = 0;
      this.persist();
    }
  }

  private loop = (): void => {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const frameDt = Math.min(0.25, this.clock.getDelta());
    this.frameDt = frameDt;
    this.input.gameplay = this.mode === 'play';
    this.input.captureTab =
      this.mode === 'play' ||
      (this.mode === 'overlay' &&
        ['inventory', 'bodega', 'trap', 'barber', 'gunshop', 'stash', 'encounter'].includes(this.ui.overlayKind));
    this.touch.sync(this.mode === 'play');
    this.input.touchPlay = this.touch.armed && this.mode === 'play';
    if (this.mode === 'play') {
      this.touch.setPlayState({
        prompt: this.promptText(),
        hasBoard: this.player.hasBoard,
        skating: this.player.skating,
      });
    }
    this.syncWorldAudio();
    this.latchPlayInput();

    if (this.input.mutePressed) this.toggleMute();
    if (this.input.pausePressed) this.handleEscape();
    if (
      this.input.inventoryPressed &&
      this.mode === 'overlay' &&
      ['inventory', 'bodega', 'trap', 'barber', 'gunshop', 'stash', 'encounter'].includes(this.ui.overlayKind)
    ) {
      this.closePlayOverlay();
      this.input.inventoryPressed = false;
    }

    if (this.mode === 'play') {
      if (this.pendingLevel) {
        this.openLevelUp();
        this.time += frameDt;
        this.world.update(frameDt, this.time, this.player.x, this.player.z, this.player.sprinting);
        this.world.life.updateWind(this.time);
        this.clearPendingPlayInput();
      } else {
        const mouse = this.input.consumeMouse();
        const lookSens = this.input.touchPlay ? 1 : this.settings.mouseSens;
        this.camYaw -= mouse.dx * 0.0024 * lookSens;
        this.camPitch = Math.max(-0.38, Math.min(0.72, this.camPitch + mouse.dy * 0.002 * lookSens));
        if (!this.fx.frozen()) this.simAcc += frameDt;
        let steps = 0;
        const maxSteps = 15;
        while (
          !this.fx.frozen() &&
          this.simAcc >= this.simDt &&
          steps < maxSteps &&
          this.mode === 'play' &&
          !this.pendingLevel
        ) {
          this.capturePose();
          this.simulatePlay(this.simDt, steps === 0);
          this.simAcc -= this.simDt;
          steps += 1;
        }
        if (steps === maxSteps || this.mode !== 'play' || this.pendingLevel) this.simAcc = 0;
        this.presentPose(this.simDt > 0 ? this.simAcc / this.simDt : 0);
        if (steps === 0) {
          this.world.life.updateWind(this.time);
        }
        this.ui.setPrompt(this.promptText());
        this.refreshHud();
      }
    } else {
      this.input.consumeMouse();
      this.time += frameDt;
      this.world.update(frameDt, this.time, this.player.x, this.player.z, this.player.sprinting);
      this.world.life.updateWind(this.time);
      this.clearPendingPlayInput();
    }

    if (this.portrait) {
      this.player.mesh.visible = false;
      for (const n of this.npcs) {
        if (!this.portrait.npc) {
          n.mesh.visible = n.state !== 'down' || n.downTimer > 0;
          continue;
        }
        n.mesh.visible = n === this.portrait.npc;
        if (n === this.portrait.npc) {
          n.yaw = 0;
          n.sync();
          n.mesh.rotation.y = 0;
          n.mesh.visible = true;
        }
      }
    }
    if (this.portrait?.npc) {
      this.playerFill.position.set(this.portrait.npc.x, 2.4, this.portrait.npc.z + 1.1);
      this.playerFill.intensity = 14;
    } else if (this.portrait) {
      this.playerFill.position.set(this.portrait.lx, 2.3, this.portrait.lz);
      this.playerFill.intensity = 16;
    } else {
      this.playerFill.position.set(this.player.x, 3.1, this.player.z);
      this.playerFill.intensity = 8;
    }
    this.updateCamera();
    this.cullDistantActors();
    this.fx.present(this.camera, window.innerWidth, window.innerHeight);
    this.look.render(this.time);
    this.fx.tick(frameDt);
    this.ui.setTapeLabel(
      formatNightTape(this.nightClock, this.save.nightIndex ?? 1),
      this.mode === 'play' || this.mode === 'pause',
    );
    if (this.mode === 'play') this.syncWayfind();
    this.input.endFrame();
  };

  private dismissOnboarding(): void {
    this.save.onboardingDismissed = true;
    this.persist();
    this.ui.updateOnboarding(this.save.onboarding, false);
  }

  private syncWayfind(): void {
    const now = this.time;
    if (now - this.wayfindAt < 0.08 && this.wayfindAt > 0) return;
    this.wayfindAt = now;
    const next = tickOnboarding(this.save.onboarding ?? { dealer: false, money: false, owl: false, dawn: false }, {
      talkedDealer: this.foundDealer,
      cashGained: this.madeMoney,
      openedOwlMart: this.hitOwlMart,
      playTime: this.playTime,
      reachedDawn: reachedDawn(this.nightClock) || !!this.save.atDawn || !!this.save.onboarding?.dawn,
    });
    const changed =
      next.dealer !== this.save.onboarding.dealer ||
      next.money !== this.save.onboarding.money ||
      next.owl !== this.save.onboarding.owl ||
      next.dawn !== this.save.onboarding.dawn;
    this.save.onboarding = next;
    if (changed) this.persist();
    const markKey = `${(this.save.perks.stash ?? 0) > 0 ? 1 : 0}:${this.save.quest === 'carry' ? 1 : 0}`;
    if (markKey !== this.wayfindMarkKey) {
      this.wayfindMarkKey = markKey;
      this.wayfindMarks = compassMarks({
        stashOpen: (this.save.perks.stash ?? 0) > 0,
        questCarry: this.save.quest === 'carry',
        stash: STASH_SPOT,
      });
    }
    this.ui.updateCompass(this.camYaw, this.player.x, this.player.z, this.wayfindMarks);
    this.ui.updateOnboarding(
      next,
      shouldShowOnboarding({
        dismissed: !!this.save.onboardingDismissed,
        ticks: next,
      }),
    );
  }

  private cullDistantActors(): void {
    if (this.portrait?.npc) return;
    // Keep distant fogged actors from inflating draw calls.
    const maxDist = 58;
    for (const n of this.npcs) {
      const dist = Math.hypot(n.x - this.camera.position.x, n.z - this.camera.position.z);
      const alive = n.state !== 'down' || n.downTimer > 0;
      n.mesh.visible = alive && dist <= maxDist;
    }
    for (const it of this.world.interactables) {
      if (it.taken || it.kind === 'stash') continue;
      if (it.kind === 'scrap' || it.kind === 'weapon' || it.kind === 'cash' || it.kind === 'skate' || it.kind === 'drop') {
        const dist = Math.hypot(it.x - this.camera.position.x, it.z - this.camera.position.z);
        it.mesh.visible = dist <= maxDist + 6;
      }
    }
  }

  private capturePose(): void {
    this.prevPlayerX = this.player.x;
    this.prevPlayerY = this.player.y;
    this.prevPlayerZ = this.player.z;
    this.prevPlayerYaw = this.player.yaw;
    for (const n of this.npcs) {
      n.mesh.userData.prevX = n.x;
      n.mesh.userData.prevY = n.y;
      n.mesh.userData.prevZ = n.z;
      n.mesh.userData.prevYaw = n.yaw;
    }
  }

  private presentPose(alpha: number): void {
    const t = Math.max(0, Math.min(1, alpha));
    const x = this.prevPlayerX + (this.player.x - this.prevPlayerX) * t;
    const y = this.prevPlayerY + (this.player.y - this.prevPlayerY) * t;
    const z = this.prevPlayerZ + (this.player.z - this.prevPlayerZ) * t;
    let yawDelta = this.player.yaw - this.prevPlayerYaw;
    while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
    while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
    this.player.mesh.position.set(x, y, z);
    this.player.mesh.rotation.y = this.prevPlayerYaw + yawDelta * t;
    this.renderX = x;
    this.renderY = y;
    this.renderZ = z;
    for (const n of this.npcs) {
      const px = (n.mesh.userData.prevX as number | undefined) ?? n.x;
      const py = (n.mesh.userData.prevY as number | undefined) ?? n.y;
      const pz = (n.mesh.userData.prevZ as number | undefined) ?? n.z;
      const pyaw = (n.mesh.userData.prevYaw as number | undefined) ?? n.yaw;
      let dyaw = n.yaw - pyaw;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const nx = px + (n.x - px) * t;
      const ny = py + (n.y - py) * t;
      const nz = pz + (n.z - pz) * t;
      if (n.state === 'down') n.mesh.position.set(nx, ny + 0.28, nz);
      else {
        n.mesh.position.set(nx, ny, nz);
        n.mesh.rotation.y = pyaw + dyaw * t;
      }
    }
  }

  private exposeDebug(): void {
    const api = {
      start: () => this.startNew(),
      continue: () => this.continueGame(),
      state: () => ({
        mode: this.mode,
        hp: this.player.hp,
        cash: this.player.cash,
        product: this.player.product,
        scrap: this.player.scrap,
        weapon: this.player.weapon,
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        grounded: this.player.grounded,
        cam: { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        camYaw: this.camYaw,
        camPitch: this.camPitch,
        lookY: this.camera.getWorldDirection(new THREE.Vector3()).y,
        settings: { ...this.settings },
        audio: { ...this.audio.mixState(), voice: voiceMixValue() },
        pointerLocked: this.input.pointerLocked,
        ceilings: this.world.ceilingState(),
        trapBulb: this.world.trapBulbState(),
        speechOccluded: this.ui.speechOccluded(),
        crouching: this.player.crouching,
        stamina: this.player.stamina,
        skating: this.player.skating,
        hasBoard: this.player.hasBoard,
        boardToon: !!this.player.boardMesh && this.player.boardMesh.children.every((child) => {
          const mesh = child as THREE.Mesh;
          const mat = mesh.material as THREE.MeshToonMaterial;
          return !!mat?.isMeshToonMaterial;
        }),
        ammo: this.save.ammo[this.player.weapon] ?? 0,
        prompt: this.promptText(),
        speech: {
          visible: this.ui.speechVisible(),
          occluded: this.ui.speechOccluded(),
          ...this.ui.speechText(),
          queue: this.speechQueue.map((item) => ({ who: item.who, line: item.line })),
          heard: [...this.speechHeard],
        },
        lean: this.leanAmt,
        drawCalls: this.look.sceneCalls,
        triangles: this.look.sceneTriangles,
        heat: this.save.heat,
        nightClock: this.nightClock,
        nightIndex: this.save.nightIndex ?? 1,
        nightLabel: formatNightTape(this.nightClock, this.save.nightIndex ?? 1),
        atDawn: !!this.save.atDawn,
        nightBags: this.save.nightBags ?? 0,
        nightFights: this.save.nightFights ?? 0,
        nightCashEarned: this.save.nightCashEarned ?? 0,
        nightBand: nightBand(nightProgress(this.nightClock)),
        fx: this.fx.snapshot(),
        items: { ...this.save.items },
        quest: this.save.quest,
        fadeNight: this.save.fadeNight,
        trainX: this.world.train?.position.x ?? null,
        rats: this.world.life.visibleRats(),
        ratSpots: this.world.life.rats
          .filter((r) => r.mesh.visible)
          .map((r) => ({ x: r.x, z: r.z })),
        xp: this.save.xp,
        level: this.save.level,
        perks: { ...this.save.perks },
        overlay: this.ui.overlayKind,
        onboarding: { ...this.save.onboarding },
        onboardingDismissed: !!this.save.onboardingDismissed,
        onboardingVisible: this.ui.onboardingVisible(),
        compassVisible: this.ui.compassVisible(),
        heading: this.camYaw,
        highLeft: this.highLeft,
        regenLeft: this.player.regenLeft,
        speedLeft: this.speedLeft,
        scratchUsed: this.save.scratchUsed,
        scratchCd: this.scratchCd,
        perkPoints: this.save.perkPoints,
        pendingDraft: [...(this.save.pendingDraft ?? [])],
        buyerCd: { ...(this.save.buyerCd ?? {}) },
        scrapGone: { ...(this.save.scrapGone ?? {}) },
        crewCount: this.npcs.filter((n) => n.recruited).length,
        perkChoices: this.lastPerkDraft.map((p) => p.id),
        npcs: this.npcs.map((n) => ({
          name: n.name,
          role: n.role,
          truth: n.truth,
          revealed: n.revealed,
          x: n.x,
          z: n.z,
          homeX: n.homeX,
          homeZ: n.homeZ,
          state: n.state,
          robbed: n.robbed,
          pickCd: n.pickCd,
          recruited: n.recruited,
          job: n.job,
          scrapTargetId: n.scrapTargetId,
        })),
      }),
      placement: () => {
        const snapshot = this.world.placementSnapshot(
          { x: this.player.x, z: this.player.z },
          this.npcs.map((n) => ({ name: n.name, role: n.role, homeX: n.homeX, homeZ: n.homeZ })),
        );
        return { snapshot, errors: validatePlacement(snapshot) };
      },
      teleportNpc: (name: string, x: number, z: number) => {
        const n = this.npcs.find((npc) => npc.name === name);
        if (!n) return false;
        n.x = x;
        n.z = z;
        n.targetX = x;
        n.targetZ = z;
        n.resolveMove(this.world.colliders, this.world.bounds);
        n.sync();
        return true;
      },
      teleport: (x: number, z: number) => {
        this.player.x = x;
        this.player.z = z;
        this.player.y = 0;
        this.player.vy = 0;
        this.camX = x - Math.sin(this.camYaw) * 4;
        this.camZ = z - Math.cos(this.camYaw) * 4;
        this.camY = 2.4;
        this.camBoom = 4;
      },
      look: (yaw: number) => {
        this.camYaw = yaw;
      },
      setPitch: (pitch: number) => {
        this.camPitch = Math.max(-0.38, Math.min(0.72, pitch));
      },
      nudgeLook: (dx: number, dy: number) => {
        this.input.mouseDX += dx;
        this.input.mouseDY += dy;
      },
      applySettings: (partial: Partial<GameSettings>) => {
        this.ui.onSettingsChange?.({ ...this.settings, ...partial });
      },
      ride: (vx: number, vz: number) => {
        this.player.setBoard(true, this.scene);
        this.toonBoard();
        this.player.skating = true;
        this.player.boardVx = vx;
        this.player.boardVz = vz;
      },
      stage: (name: string) => {
        const n = this.npcs.find((npc) => npc.name === name);
        if (!n) return;
        for (const npc of this.npcs) npc.mesh.visible = npc === n;
        n.x = 0;
        n.z = 0.4;
        n.yaw = 0;
        n.targetX = 0;
        n.targetZ = 0.4;
        n.sync();
        n.mesh.visible = true;
        this.player.x = 3.4;
        this.player.z = 0.4;
        this.player.y = 0;
        this.player.mesh.visible = false;
      },
      portrait: (name: string) => {
        if (name === 'player') {
          this.player.yaw = this.player.crouching ? Math.PI * 0.5 : Math.PI * 0.18;
          this.player.syncMesh();
          this.player.mesh.visible = true;
          const crouch = this.player.crouching;
          this.portrait = crouch
            ? {
                x: this.player.x + 0.2,
                y: this.player.y + 0.92,
                z: this.player.z + 2.25,
                lx: this.player.x,
                ly: this.player.y + 0.62,
                lz: this.player.z,
              }
            : {
                x: this.player.x + 1.35,
                y: this.player.y + 1.22,
                z: this.player.z + 1.55,
                lx: this.player.x,
                ly: this.player.y + 0.96,
                lz: this.player.z,
              };
          return;
        }
        const n = this.npcs.find((npc) => npc.name === name);
        if (!n) return;
        for (const npc of this.npcs) npc.mesh.visible = npc === n;
        n.yaw = 0;
        n.mesh.rotation.y = 0;
        n.mesh.visible = true;
        this.player.mesh.visible = false;
        this.portrait = { x: n.x + 0.08, y: 1.34, z: n.z + 1.55, lx: n.x, ly: 1.22, lz: n.z, npc: n };
      },
      clearPortrait: () => {
        this.portrait = null;
        this.player.mesh.visible = true;
        for (const npc of this.npcs) npc.sync();
      },
      frame: (x: number, y: number, z: number, lx: number, ly: number, lz: number) => {
        this.player.mesh.visible = false;
        this.portrait = { x, y, z, lx, ly, lz };
      },
      giveCash: (n: number) => {
        this.player.cash += n;
      },
      setPlayTime: (n: number) => {
        this.playTime = Math.max(0, n);
      },
      giveProduct: (n: number) => {
        this.player.product += n;
      },
      giveScrap: (n: number) => {
        this.player.scrap += n;
      },
      giveWeapon: (id: WeaponId) => this.giveWeapon(id),
      giveAmmo: (id: WeaponId, n: number) => {
        this.save.ammo[id] = (this.save.ammo[id] ?? 0) + n;
      },
      giveBoard: () => {
        this.player.setBoard(true, this.scene);
        this.toonBoard();
      },
      setLevel: (n: number) => {
        this.save.level = n;
      },
      shop: () => this.openGunShop(),
      bodega: () => this.openBodega(),
      trap: () => this.openTrap(),
      barber: () => this.openBarber(),
      useItem: (id: ItemId) => this.useItem(id),
      drawCalls: () => this.look.sceneCalls,
      hurtNpc: (name: string, dmg: number) => {
        const n = this.npcs.find((npc) => npc.name === name);
        if (!n) return false;
        const down = n.takeDamage(dmg);
        if (down) this.onNpcKilled(n);
        return down;
      },
      setHp: (n: number) => {
        this.player.hp = n;
      },
      setNightClock: (n: number) => {
        this.nightClock = clampNightClock(n);
        this.save.nightClock = this.nightClock;
      },
      persistNow: () => this.persist(),
      cops: () =>
        this.npcs
          .filter((n) => n.role === 'cop_patrol')
          .map((n) => ({ name: n.name, state: n.state, x: n.x, z: n.z })),
      addXp: (n: number) => this.addXp(n),
      interact: () => this.interact(),
      use: () => this.useProduct(),
      steal: (name?: string) => {
        const npc = name
          ? this.npcs.find((n) => n.name === name) ?? null
          : this.nearestNpc(INTERACT_RANGE);
        if (!npc) return false;
        this.player.x = npc.x + 0.9;
        this.player.z = npc.z + 0.2;
        this.stealFrom(npc);
        return true;
      },
      perkDraft: () => this.lastPerkDraft.map((p) => ({ id: p.id, lane: p.lane, name: p.name })),
      forceLevelUp: () => {
        this.save.perkPoints = Math.max(1, this.save.perkPoints);
        this.pendingLevel = true;
        this.openLevelUp();
      },
      crewScrap: () => {
        this.save.perks.gang = 1;
        const marks = this.npcs.filter((n) => n.role === 'wanderer' || n.role === 'buyer').slice(0, 2);
        for (const n of marks) {
          if (!n.recruited) this.recruitNpc(n, 'scrap', false);
          n.job = 'scrap';
          n.state = 'work';
        }
      },
      attack: () => this.attack(),
      nearest: () => this.nearestNpc(99),
      findDealerTruth: (truth: string) =>
        this.npcs.find((n) => n.role === 'dealer_face' && n.truth === truth) ?? null,
      forceTrapCop: () => {
        const bo = this.npcs.find((n) => n.name === 'Back Room Bo');
        if (!bo) return false;
        bo.truth = 'cop';
        bo.revealed = false;
        bo.role = 'trap_dealer';
        bo.voiceKey = 'trap';
        bo.state = 'wander';
        return true;
      },
      setNpcState: (name: string, state: NPC['state']) => {
        const n = this.npcs.find((npc) => npc.name === name);
        if (!n) return false;
        n.state = state;
        return true;
      },
      interactNpc: (name: string) => {
        const n = this.npcs.find((x) => x.name === name);
        if (!n) return;
        this.player.x = n.x + 1.2;
        this.player.z = n.z + 0.4;
        this.camYaw = Math.atan2(n.x - this.player.x, n.z - this.player.z);
        this.player.yaw = this.camYaw;
        this.talk(n);
      },
      pickScrap: () => {
        const it = this.world.interactables.find((i) => i.kind === 'scrap' && !i.taken);
        if (!it) return;
        this.player.x = it.x;
        this.player.z = it.z;
        this.useInteractable(it);
      },
      sellScrap: () => {
        this.player.x = -32;
        this.player.z = 26;
        const yard = this.world.interactables.find((i) => i.kind === 'scrapyard');
        if (yard) this.useInteractable(yard);
      },
      robStore: () => {
        this.player.x = 10;
        this.player.z = 5.2;
        this.robStore();
      },
      pickWeapon: (id: WeaponId) => {
        const it = this.world.interactables.find((i) => i.kind === 'weapon' && i.weapon === id);
        if (!it) return;
        this.player.x = it.x;
        this.player.z = it.z;
        this.useInteractable(it);
      },
      kill: () => this.die('Debug flatline.'),
      unlockGang: () => {
        this.save.perks.gang = 1;
        this.save.perks.stash = 1;
        this.save.perks.sprint = 1;
        this.world.setStashVisible(true);
      },
    };
    (window as unknown as { __COMEDOWN__: typeof api }).__COMEDOWN__ = api;
  }
}
