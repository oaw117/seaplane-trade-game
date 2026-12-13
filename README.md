# Seaplane trade game (working title)

> **Please don't play or look around yet!** This is a shy work in progress, made public only so it can be hosted. Thanks for understanding.

A trade and exploration game with seaplanes, flying boats and ships, set in a warm 1930s island sea.
Built with [Phaser](https://phaser.io) and TypeScript; runs in the browser, and will be wrapped for Android with Capacitor.

## Run it

```
npm install
npm run dev
```

Then open the address it prints (on your phone too, if it's on the same Wi-Fi).

## Build

`npm run build` puts a playable site in `dist/`. Pushing to `main` deploys it to GitHub Pages.

## How to play (prototype)

- You start docked at Port Alma with 100 lire and a full tank.
- Buy goods where they're cheap, tap another harbor to fly there, and sell where they're dear.
- Prices drop as you sell (you're meeting demand) and slowly recover over time.
- Flying burns fuel. The faint circle shows how far you can go.
- Two harbors are hidden. Fly out over open water to find them; harbor gossip gives hints.
- Drag to look around the map. Progress saves automatically.
