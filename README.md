# browser-games

A dump for browser games — each game lives in its own folder under `games/`.

## Games

| Game | Folder | Description |
|------|--------|-------------|
| **COMEDOWN** | [`games/comedown/`](games/comedown/) | Night on a run-down Chicago block. Stay up or go under. |

## Quick start

Open the hub page (`index.html`) in a browser, then launch a game from its folder:

```bash
cd games/comedown
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`). The hub link to `games/comedown/` works after that game has been built and is being served; for local play, use the Vite URL.

## Contributing

Drop new games in `games/<slug>/` and link them from the root `index.html` and this README.
