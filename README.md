# Top Bins (working title)

A 3D, phone-first football career roguelike. Take your chances (free kicks, penalties, corners, open play) with skill-based aim, contact and power, and live your whole career on and off the pitch.

See [DESIGN.md](DESIGN.md) for the full design and build plan.

## Status: Milestone 4 started, career seasons

- Matches: parody clubs (Manchester Hasbeens, Liverpoor, Wrexhollywood...) in their famous colours with simple crests. You get 2–4 attacks with a target (e.g. score 3 of 4 to win, 2 to draw); the opponent's goals are fixed, so the score shows how you did. An attack is one continuous piece of small-sided match play (4 v 3 plus the keeper) run by a real-time engine: teammates run into space, defenders mark, press, intercept and tackle, and play pauses only when you're on the ball (your player has a ★). It starts in their half (ball won back, press, counter, throw-in, short corner) and runs until you shoot or lose it. Set pieces (free kicks, corners, the odd penalty) are single kicks, sometimes taken by a teammate. A ticker runs the clock between moments, and full time gives the score and your match rating (with player of the match).
- Career hub: your player stands centre stage in your club's kit, with your next match (form, both league positions) and a Play button. Tabs: Home, Season (table, fixtures and results, your stats and past seasons), Train (practise any scenario at your level) and Locker.
- Career (autosaved on the device): the title screen leads to *New career*, where you pick a pub in a real UK town. You start at 16: ten games in that town's Sunday league (the first is a tutorial with tips from the gaffer), then three local League Two clubs offer you an academy contract and you pick one. Between matches you get two sessions: a training drill (Finishing, Passing, Free kicks, Penalties: five kicks that raise a stat) or rest. Matches and drills use energy, and tired legs shrink your sweet spot. Wages come in weekly, and event cards (kebabs, dodgy boot deals, viral challenges) change your money, energy, morale and fame. Every summer there's a transfer window: your contract runs down, your club offers a new deal (or releases you), and other clubs bid; good seasons and fame bring bigger clubs from the division above. Careers end in a summer (retiring from 32, forced at 38, a late release, or an injury from 30) with a shareable career card. Its legacy points buy starting backgrounds and perks for the next career, and every career goes into the Hall of Fame. The hub's Shop tab sells houses (energy recovery), cars (fame, but the manager's trust) and pets (small perks: the dog retries a missed set piece once a match). Each division plays at its own kind of ground: a council park with a dog on the pitch in the pub league, up to the full bowl with a big screen in the top flight. The world is the English pyramid: all 92 Premier League and EFL clubs as parodies, in four divisions. Each season you play everyone in your division once; the other results are simulated and the table updates after every match. Three go up and three go down in every division each summer, and you age a year. Four stats (shooting, passing, power, composure) grow from how you play and widen your sweet spot, add power and buy time on the ball.
- Controls are the same for every kick: pull back like a slingshot to aim (arrow length = power), then tap the close-up ball where the foot should meet it (under lifts, top keeps it low, sides curl, centre knuckles). Hit the sweet spot for a perfect contact and a golden trail. Headers and volleys use a timing tap. Goals flash the boards, light the frame, bring teammates over, and loop a replay; plus your celebration (knee slide, aeroplane, badge kiss, the shush), picked in the locker room.
- Moments: free kick, penalty, edge of the box (defenders closing), one-on-one (keeper rushing out), corner (deliver for a teammate), header and volley (time your contact), through ball (weight it for a runner). Tap the title to pick a moment and a league level (1–5).
- Drag to aim (only the first few metres of the path are previewed), tap the ball widget to choose the contact point (curl, dip, lift, knuckle), hit **STRIKE**, then tap to stop the power meter in the sweet-spot band.
- Deterministic ball sim (`src/sim/`): gravity, quadratic drag, Magnus force, knuckle wobble, bounce/roll, posts, crossbar, net, a jumping wall and a diving keeper. No React or Three.js in there.
- Result tiers: miss, saved, post, goal, top bins, screamer (top bins from 26 m+), with slow motion, a swoop camera, net ripple, synth crowd roar, confetti and a replay from behind the goal.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm test           # vitest: physics determinism and behaviour
npm run build      # GitHub Pages build (base /TopBins/)
npm run build:single  # one self-contained HTML file in dist-single/
```

Phone-sized smoke run with the preinstalled Playwright (dev server running):

```sh
NODE_PATH=$(npm root -g) SEED=777 ACT=topbins node scripts/smoke.mjs http://127.0.0.1:5173/ shots
```

Pushing to `main` deploys to GitHub Pages via `.github/workflows/pages.yml` (Settings → Pages → Source must be "GitHub Actions").
