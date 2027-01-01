#!/usr/bin/env python3
"""Pre-generate COMEDOWN voice clips with Kokoro (Apache-2.0)."""

from __future__ import annotations

import json
import os
import re
import subprocess
from pathlib import Path

from kokoro_onnx import Kokoro
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
LINES_TS = ROOT / "src/data/lines.ts"
OUT = ROOT / "public/voices"
MODEL = Path(os.environ.get("KOKORO_MODEL", "/tmp/kokoro/kokoro-v1.0.onnx"))
VOICES = Path(os.environ.get("KOKORO_VOICES", "/tmp/kokoro/voices-v1.0.bin"))

# pool -> (kokoro voice, speed, runtime fx)
POOL_VOICE = {
    "dealer_greet": ("am_michael", 1.08, "dealer"),
    "dealer_sell": ("am_michael", 1.1, "dealer"),
    "dealer_broke": ("am_michael", 1.12, "dealer"),
    "cop_reveal": ("am_liam", 1.22, "undercover"),
    "cop_chase": ("am_onyx", 1.16, "cop"),
    "cop_arrest": ("am_onyx", 1.08, "cop"),
    "rival_greet": ("am_fenrir", 1.24, "rival"),
    "rival_fight": ("am_fenrir", 1.3, "rival"),
    "rival_lose": ("am_fenrir", 1.14, "rival"),
    "worker_greet": ("af_nicole", 1.12, "worker"),
    "worker_hookup": ("af_nicole", 1.06, "worker"),
    "worker_decline": ("af_nicole", 1.1, "worker"),
    "buyer_greet": ("am_puck", 1.38, "fiend"),
    "buyer_buy": ("am_puck", 1.34, "fiend"),
    "buyer_refuse": ("am_puck", 1.36, "fiend"),
    "civilian_bark": ("am_eric", 1.12, "civilian"),
    "steal_success": ("am_adam", 1.14, "player"),
    "steal_fail": ("af_sarah", 1.22, "civilian"),
    "scrap_pickup": ("am_adam", 1.1, "player"),
    "scrap_sell": ("am_eric", 1.08, "civilian"),
    "store_rob": ("am_adam", 1.18, "player"),
    "store_clerk": ("af_sky", 1.02, "clerk"),
    "gang_recruit": ("am_echo", 1.14, "gang"),
    "gang_bark": ("am_echo", 1.12, "gang"),
    "player_use": ("am_adam", 1.08, "player"),
    "player_hurt": ("am_adam", 1.22, "player"),
    "ambient_npc": ("af_sarah", 1.08, "civilian"),
    "bump_bark": ("am_eric", 1.32, "civilian"),
    "gun_clerk_greet": ("am_onyx", 1.06, "gun_clerk"),
    "gun_clerk_buy": ("am_onyx", 1.04, "gun_clerk"),
    "gun_clerk_broke": ("am_onyx", 1.08, "gun_clerk"),
    "gun_clerk_locked": ("am_onyx", 1.02, "gun_clerk"),
    "npc_down": ("am_eric", 1.18, "civilian"),
    "witness_flee": ("af_sarah", 1.2, "civilian"),
    "skate_bail": ("am_adam", 1.16, "player"),
}

TYPE_VOICE = {
    "dealer": ("am_michael", 1.08, "dealer"),
    "undercover": ("am_liam", 1.2, "undercover"),
    "rival": ("am_fenrir", 1.24, "rival"),
    "hookup": ("af_nicole", 1.1, "worker"),
    "buyer": ("am_puck", 1.34, "fiend"),
    "clerk": ("af_sky", 1.02, "clerk"),
    "gun": ("bm_lewis", 1.02, "gun_clerk"),
    "cop": ("am_onyx", 1.12, "cop"),
    "crew": ("am_echo", 1.12, "gang"),
    "bodega": ("am_puck", 1.08, "bodega"),
    "trap": ("am_fenrir", 0.98, "trap"),
    "barber": ("af_nicole", 1.06, "barber"),
    "civilian": ("am_eric", 1.1, "civilian"),
    "player": ("am_adam", 1.08, "player"),
}


def voice_for(pool: str) -> tuple[str, float, str]:
    if pool in POOL_VOICE:
        return POOL_VOICE[pool]
    prefix = pool.split("_", 1)[0]
    if prefix not in TYPE_VOICE:
        raise KeyError(pool)
    return TYPE_VOICE[prefix]


def parse_lines(src: str) -> dict[str, list[str]]:
    pools: dict[str, list[str]] = {}
    current = None
    for raw in src.splitlines():
        m = re.match(r"\s*([a-z_]+):\s*\[", raw)
        if m:
            current = m.group(1)
            pools[current] = []
            continue
        if current and raw.strip().startswith("]"):
            current = None
            continue
        if current:
            q = re.search(r'"((?:\\.|[^"\\])*)"', raw)
            if q:
                pools[current].append(bytes(q.group(1), "utf-8").decode("unicode_escape"))
    return pools


def main() -> None:
    src = LINES_TS.read_text()
    dirty_src = src.split("export const CLEAN_LINES", 1)[0]
    pools = parse_lines(dirty_src)
    clean_src = src.split("export const CLEAN_LINES", 1)
    if len(clean_src) == 2:
        clean = parse_lines(clean_src[1].split("export function", 1)[0])
        for key, lines in clean.items():
            pools[f"clean_{key}"] = lines
    seen: dict[str, str] = {}
    for pool, lines in pools.items():
        for i, text in enumerate(lines):
            stem = f"{pool}_{i:02d}"
            if text in seen:
                raise SystemExit(f"duplicate line text in {seen[text]} and {stem}: {text}")
            seen[text] = stem
    OUT.mkdir(parents=True, exist_ok=True)
    manifest_path = OUT / "manifest.json"
    manifest: dict[str, dict] = {}
    if manifest_path.exists():
        manifest = json.loads(manifest_path.read_text())
    kokoro = Kokoro(str(MODEL), str(VOICES))
    idx = 0
    for pool, lines in pools.items():
        voice_key = pool[6:] if pool.startswith("clean_") else pool
        voice, speed, fx = voice_for(voice_key)
        for i, text in enumerate(lines):
            stem = f"{pool}_{i:02d}"
            mp3 = OUT / f"{stem}.mp3"
            expected = f"voices/{stem}.mp3"
            cached = manifest.get(stem) or manifest.get(text) or {}
            if cached.get("file") == expected and mp3.exists():
                manifest[stem] = {"file": expected, "fx": fx, "pool": pool}
                continue
            idx += 1
            wav = OUT / f"{stem}.wav"
            samples, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
            sf.write(wav, samples, sr)
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(wav),
                    "-af",
                    "loudnorm=I=-12:TP=-1.2:LRA=7",
                    "-ar",
                    "44100",
                    "-ac",
                    "1",
                    "-c:a",
                    "libmp3lame",
                    "-b:a",
                    "48k",
                    str(mp3),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            wav.unlink()
            manifest[stem] = {"file": f"voices/{stem}.mp3", "fx": fx, "pool": pool}
            print(f"{idx:03d} {stem} {mp3.stat().st_size}b")
    keep_ids = set(seen.values())
    keep_files = {f"{stem}.mp3" for stem in keep_ids}
    manifest = {clip_id: rec for clip_id, rec in manifest.items() if clip_id in keep_ids}
    for mp3 in OUT.glob("*.mp3"):
        if mp3.name not in keep_files:
            mp3.unlink()
            print(f"removed orphan {mp3.name}")
    (OUT / "manifest.json").write_text(json.dumps(manifest, separators=(",", ":")))
    print("clips", len(manifest))


if __name__ == "__main__":
    main()
