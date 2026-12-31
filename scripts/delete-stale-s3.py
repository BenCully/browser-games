#!/usr/bin/env python3
"""Delete S3 objects that are no longer present in the local dist tree."""

from __future__ import annotations

import json
import os
import subprocess
import sys


def main() -> int:
    if len(sys.argv) != 2:
        print("usage: delete-stale-s3.py <bucket>", file=sys.stderr)
        return 2
    bucket = sys.argv[1]
    keys: list[str] = []
    for raw in sys.stdin:
        parts = raw.split(None, 3)
        if len(parts) < 4:
            continue
        key = parts[3].rstrip("\n")
        if key and not os.path.exists(os.path.join("dist", key)):
            keys.append(key)
    print(f"stale objects: {len(keys)}", flush=True)
    for i in range(0, len(keys), 1000):
        batch = keys[i : i + 1000]
        payload = json.dumps({"Objects": [{"Key": key} for key in batch], "Quiet": True})
        proc = subprocess.run(
            ["aws", "s3api", "delete-objects", "--bucket", bucket, "--delete", payload],
            capture_output=True,
            text=True,
        )
        out = (proc.stdout or "") + (proc.stderr or "")
        if proc.returncode != 0:
            denied = any(token in out for token in ("AccessDenied", "not authorized", "DeleteObject"))
            if denied:
                print("::warning::S3 delete skipped because the deploy role cannot delete objects")
                return 0
            sys.stderr.write(out)
            return proc.returncode
        if out.strip():
            print(out, end="" if out.endswith("\n") else "\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
