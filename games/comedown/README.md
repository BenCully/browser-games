# COMEDOWN

Night falls on a fictional, run-down Chicago block. Your HP is the high — and it keeps leaving. Find a corner, scrape cash, and try not to flatline.

Loosely inspired by the 1991 film *Rush*, played as dark satirical comedy. Original low-poly art, generated audio, and recorded voice lines. The street is graded like a bodycam tape: cel shading, outlines, dither, and a REC overlay. Settings can drop the effects and turn profanity off.

## Run

```bash
cd games/comedown
npm install
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

Production build:

```bash
npm run build
npm run preview
```

## Controls

| Input | Action |
|-------|--------|
| WASD | Move |
| Mouse | Look (drag to look; click the canvas to lock pointer) |
| Shift | Sprint |
| Space | Jump |
| Alt (Option), Cmd, C, or Ctrl | Crouch / step off the skateboard |
| Q / E | Lean left / right |
| F | Interact / talk / loot / stash |
| Click | Attack |
| G | Pickpocket nearby civilians |
| X | Use product (restores HP) |
| R | Recruit / cycle crew orders |
| B | Ride or step off the skateboard |
| I / Tab | Inventory, or close shop / stash / encounter overlays |
| M | Mute / unmute |
| Esc | Pause, or back out of menus and overlays |

Mobile: left stick moves, drag the right side to look, and on-screen buttons cover interact, attack, jump, sprint, crouch, lean, skate, use, inventory, and pause. Landscape is the better fit.

Settings on the title screen and pause menu control graphics (Full / Low / Off), **PROFANITY ON/OFF**, master / SFX / voice volume, mute, mouse look, and touch look. Off swaps in cleaner recorded lines. Volume, mute, and sensitivity persist separately from the night save.

## How to survive

- HP drains while you come down. Buy product from a real dealer and press **X**. The bag restores HP and pauses the drain for 30 seconds. Hot Chips are only a small snack. Sprint with Shift; crouch to stay quieter and lift pockets more easily.
- Corner faces are a gamble: dealer, undercover cop, rival, or someone just trying to hook up. Watch the subtle tells.
- Earn cash by selling product, pickpocketing, robbing the corner store, grabbing street cash, and selling scrap at the yard. Each buyer takes one bag, then needs about 40 seconds before the next sale. A successful lift empties that person's pockets; a miss still locks **G** on them for a few seconds. Crew on scrap only pay out after they reach a pile, and world piles come back after a couple of minutes. Crew caps at 6.
- You start with fists. Bats, pipes, knives, and a Saturday Special are hidden around the block — or take one off someone you beat. Clip Joint, south of the block, sells a pistol, shotgun, and SMG plus ammo. Guns need rounds.
- Owl Mart on the west edge sells chips, soda, smokes, and scratchers (three scratchers a night). Use them from pockets (I). The back room on the east side sells a heavier bag cheaper, with the same undercover risk, and may ask you to drop a sealed bag at Owl Mart. Fade Or Die, southeast, sells a $25 fade that sweetens prices for the night.
- Weeds, rats, and alley junk dress the block. Rats scatter if you get close or sprint. Dumpsters block you. Litter does not.
- Skateboards sit by the court and the alley. Press B to ride. Crouch to step off. Crash at speed and you bail.
- People you drop stay down for a while, drop cash, raise heat, and the block reacts. They come back so the street does not empty.
- Cops patrol. Heat rises when you steal or swing on the wrong people. Get caught and they take cash and product.
- XP comes from deals, fights, scrapping, and staying alive. Level up to unlock weapon perks, a stash, armor, sprint, cop tells, and a crew.
- Each night runs from **11:00 PM to 6:00 AM** (about 13 real minutes). Heat, cops, and street events escalate toward dawn. Survive to 6 AM for a Dawn summary, then Continue into the next night with your progress.

Progress autosaves to `localStorage`, including the night clock.

## Stack

Three.js + TypeScript + Vite. No install beyond Node for local dev.

Voice clips in `public/voices/` were generated offline with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 (Apache-2.0) through `kokoro-onnx`. Runtime playback adds street slap, cop radio crackle, and a slight fiend pitch wobble. If a clip is missing, the game falls back to the Web Speech API. Regenerate clips with `scripts/generate-voices.py`; set `KOKORO_MODEL` and `KOKORO_VOICES` if the model files are not in `/tmp/kokoro`.
