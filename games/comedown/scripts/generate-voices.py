#!/usr/bin/env python3
"""Pre-generate COMEDOWN voice clips with Kokoro (Apache-2.0)."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

from kokoro_onnx import Kokoro
import soundfile as sf

ROOT = Path(__file__).resolve().parents[1]
LINES_TS = ROOT / "src/data/lines.ts"
OUT = ROOT / "public/voices"
MODEL = Path("/tmp/kokoro/kokoro-v1.0.onnx")
VOICES = Path("/tmp/kokoro/voices-v1.0.bin")

# pool -> (kokoro voice, speed, runtime fx)
POOL_VOICE = {
    "dealer_greet": ("am_michael", 0.92, "dealer"),
    "dealer_sell": ("am_michael", 0.94, "dealer"),
    "dealer_broke": ("am_michael", 0.96, "dealer"),
    "cop_reveal": ("am_liam", 1.14, "undercover"),
    "cop_chase": ("am_onyx", 1.02, "cop"),
    "cop_arrest": ("am_onyx", 0.94, "cop"),
    "rival_greet": ("am_fenrir", 1.16, "rival"),
    "rival_fight": ("am_fenrir", 1.22, "rival"),
    "rival_lose": ("am_fenrir", 1.05, "rival"),
    "worker_greet": ("af_nicole", 1.04, "worker"),
    "worker_hookup": ("af_nicole", 0.98, "worker"),
    "worker_decline": ("af_nicole", 1.0, "worker"),
    "buyer_greet": ("am_puck", 1.32, "fiend"),
    "buyer_buy": ("am_puck", 1.28, "fiend"),
    "buyer_refuse": ("am_puck", 1.3, "fiend"),
    "civilian_bark": ("am_eric", 1.02, "civilian"),
    "steal_success": ("am_adam", 1.05, "player"),
    "steal_fail": ("af_sarah", 1.12, "civilian"),
    "scrap_pickup": ("am_adam", 1.0, "player"),
    "scrap_sell": ("am_eric", 0.98, "civilian"),
    "store_rob": ("am_adam", 1.08, "player"),
    "store_clerk": ("af_sky", 0.86, "clerk"),
    "gang_recruit": ("am_echo", 1.06, "gang"),
    "gang_bark": ("am_echo", 1.04, "gang"),
    "player_use": ("am_adam", 0.96, "player"),
    "player_hurt": ("am_adam", 1.08, "player"),
    "ambient_npc": ("af_sarah", 1.0, "civilian"),
}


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
    pools = parse_lines(LINES_TS.read_text())
    OUT.mkdir(parents=True, exist_ok=True)
    kokoro = Kokoro(str(MODEL), str(VOICES))
    manifest: dict[str, dict] = {}
    idx = 0
    for pool, lines in pools.items():
        voice, speed, fx = POOL_VOICE[pool]
        for i, text in enumerate(lines):
            idx += 1
            stem = f"{pool}_{i:02d}"
            wav = OUT / f"{stem}.wav"
            ogg = OUT / f"{stem}.ogg"
            samples, sr = kokoro.create(text, voice=voice, speed=speed, lang="en-us")
            sf.write(wav, samples, sr)
            subprocess.check_call(
                [
                    "ffmpeg",
                    "-y",
                    "-i",
                    str(wav),
                    "-c:a",
                    "libvorbis",
                    "-q:a",
                    "3",
                    str(ogg),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            wav.unlink()
            manifest[text] = {"file": f"voices/{stem}.ogg", "fx": fx, "pool": pool}
            print(f"{idx:03d} {stem} {ogg.stat().st_size}b")
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2))
    print("clips", len(manifest))


if __name__ == "__main__":
    main()
