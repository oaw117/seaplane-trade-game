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

- You start at Port Halcyon on Crescent Island with $100 and a small fuel tank. Coral Bay is the other starting city.
- The sea is hidden under fog and clears as you fly over it. Towns are charted when you fly close to them.
- Landing at a town takes you to a side view of its docks. Tap a building to visit it: the fuel dock, repair shed, market, tavern (gossip about prices and places), harbor master's office (missing-ship notices) and, in the two big cities, the hangar. Drag sideways to look along the docks.
- Flying wears your plane down, and a worn plane burns more fuel. Get it patched up at the repair shed.
- Buy goods where they're cheap, tap another town to fly there, and sell where they're dear. Prices drop as you sell and slowly recover.
- The flying view is close in, so you navigate: tap a spot on the water and the plane flies there and stops; tap a town to land. Run dry and a fishing boat tows you home for a fee. Open the Chart to see the whole sea, your range and the storms.
- Volcanoes stream ash plumes downwind, and the wind shifts from day to day (shown at the bottom of the screen). A tailwind makes you faster and saves fuel; a headwind does the opposite. Flying through ash wrecks your engine.
- Grey storms drift across the sea. Flying through one slows you down and batters the plane.
- Buy new aircraft (Old Gull, Pelican, Sky Clipper), each with its own top-down map icon, and upgrade your fuel tank and cargo hold. Each hangar sells different things: Port Halcyon fits fuel tanks, Coral Bay sells cargo holds and the Pelican, and far-off Lantern Atoll has the biggest tank and the Sky Clipper. Tavern gossip tells you where to look. Bigger tanks open up Turtle Cay and Lantern Atoll, and eventually remote Far Reef.
- Read the notice boards for missing ships. Hints only give landmarks, compass headings and the direction the ship was going (north is up). Fly close to the right spot to find it and collect the reward.
- The harbor master posts delivery jobs (mail, passengers, medicine, machinery) with deadlines. Flying passes the days. Deliver on time to build your standing with each town, which brings better prices and bigger jobs.
- Each town needs a particular good and pays extra for it. Bring enough and the town grows (village, town, busy port, island capital), bringing more jobs and standing.
- Hire crew at the tavern (a mechanic, a navigator, a quartermaster), each with a perk and a daily wage, and hire pilots to fly trade routes that send you profit.
- Buy coastal steamers at the Port Halcyon and Coral Bay shipyards (harbor master's office). They haul 20 crates on a fixed route and you can watch them steam along on the map.
- Things happen over open water: floating cargo, distress flares, sky pirates, tailwinds and bird strikes.
- Production shares: do the Port Halcyon harbor master's first job (3 fish from Coral Bay) to earn a share in the rum distillery. Other towns sell shares in their local goods. Each share sets aside a small trickle of crates for you to collect from the market, a top-up rather than a replacement for buying.
- The Chart (also openable from the docks) shows what you know of each town's prices, how old that news is, and roughly what your hold would fetch there. Buy the tavern a crate of rum for price news from every town.
- The market shows what you paid for the goods in your hold, so you can see whether a sale is a good deal.
- The Survey Office pays a bounty for every new town and landmark you chart, and the survey board gives clues to what's still out there.
- Lighthouses, volcanoes and reefs are charted as the fog clears, and the hints use them as reference points.
- Drag to look around (mouse wheel zooms on PC). Progress saves automatically.

All place names are invented placeholders.
