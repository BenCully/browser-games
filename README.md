# browser-games

A dump for browser games — each game lives in its own folder under `games/`.

## Games

| Game | Folder | Description |
|------|--------|-------------|
| **COMEDOWN** | [`games/comedown/`](games/comedown/) | Night on a run-down Chicago block. Stay up or go under. |

## Quick start

Play COMEDOWN from its folder during development:

```bash
cd games/comedown
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

Build the static hub and game for any host:

```bash
npm run build
npm run preview
```

That writes `dist/` with the hub at `/` and every game under `/games/<slug>/`. Asset paths are relative, so the same build works under any URL prefix.

## Deploy

Pushes to `main` run [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml). The workflow builds the hub and every game, syncs `dist/` to S3, and invalidates CloudFront. The live site is [https://games.bencully.com](https://games.bencully.com). You can also start the same workflow by hand with **workflow_dispatch**.

## Contributing

Drop new games in `games/<slug>/` and link them from the root `index.html` and this README.
