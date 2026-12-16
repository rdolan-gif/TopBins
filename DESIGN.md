# Football career roguelike: design doc (working title: TOP BINS)

A 3D, phone-first football career game. You play one attacker's whole career, from a 16-year-old academy kid to retirement, by taking his chances in matches: open play, corners, free kicks and penalties. Every shot is pure skill: you choose the direction, the power and where you strike the ball. Off the pitch you live the life (cars, houses, partners, agents, pets) and it all feeds back into your form, fame and which clubs want you. Each career is a run: when it ends, it's over, and what you achieved unlocks better starts for the next one.

Genre inspirations: mobile football career and set-piece games, with management-game humour for off-pitch life. Everything in the game is original: fictional clubs, players, kits, competitions and brands.

---

## 1. Pillars

1. **Every strike is skill.** Aim, timing and contact decide the result. Stats make it easier, never automatic.
2. **Success feels incredible.** Slow motion, net ripple, crowd roar, camera punch-ins and replays. Scoring in the top corner should feel like a jackpot.
3. **One more match.** Short moments (10–20 seconds each), clear goals, streaks and rewards.
4. **Your life shapes your career.** Off-pitch choices are light and funny, but they really move stats, status and the clubs that will sign you.
5. **Careers are stories.** Random events, injuries, transfers and permadeath make every run different and worth retelling.

---

## 2. Core loop

```
Calendar day → spend energy (train / rest / social / media / events)
            → MATCH DAY → play 2–4 attacks against a target → match result and rating
            → rewards (XP, money, fame, form) → transfer, contract and event cards
            → next day ... season end → awards, contract talks, ageing
            → retirement or career-ending event → career card → meta unlocks → new run
```

A full season is meant to be deep: it takes several sessions, with energy as the pacing mechanism. A full career is a long-term save (autosaved, one active career at a time).

---

## 3. Match moments (the heart of the game)

### Scenario types

| Type | What you do |
|---|---|
| **Penalty** | Beat the keeper. The keeper "reads" you more as you build a reputation. |
| **Direct free kick** | A wall, a keeper, and a distance and angle from 18 to 35 m. Curl it, dip it, knuckle it. |
| **Corner (taker)** | Deliver into the box; a teammate attacks it. Quality of delivery = chance of a goal or an assist. |
| **Corner / cross (attacker)** | Time your run and header or volley: aim plus timing. |
| **1-on-1** | Through on goal: finish low, chip, or round the keeper. |
| **Edge of the box** | Defenders closing in: curl it, blast it, or lay it off for an assist. |
| **Cutback / volley** | The ball arrives across you: timing window on first-time contact. |
| **Counter-attack pass** | Choose and weight a pass into a teammate's run (assist chance). |

Each match gives you 2–4 attacks, each a passage of play that ends in one of these (see *Matchday* below). Scenarios scale in difficulty with your league level and the opponent's strength.

### Controls (one-handed, portrait)

One scheme for every kick (pass, shot, free kick, corner, penalty), modelled on Mini Soccer Star:

1. **Pull back like a slingshot:** drag back from the player; the yellow arrow points the other way. Its length is the **power** (the percentage at the tip). The ball goes exactly where you aim; curve and contact can take it off that line. Pass into space or miss your teammate: that's on you. "↩ Aim again" goes back.
2. **Tap the ball:** a close-up of the ball appears; where you tap is where the foot meets it:
   - below centre gets under it and lifts it (too far under with full power balloons it);
   - above centre hits the top: low, can bounce, and with full power a fizzing ground pass;
   - left or right of centre puts curl on it (more off-centre, more spin, less pace);
   - dead centre with high power knuckles it.
3. **Sweet spot:** the engine works out the ideal contact point for that aim and power. Hit it (within a radius that your stats widen and pressure shrinks) for a **perfect contact** and a glowing golden ball trail; the further away you tap, the more it sprays.
4. **Too much power with too much loft** overhits it; power isn't free.
5. Headers and volleys keep a **timing** tap as the cross arrives.
6. **Look around while you decide:** a pull starts on or near the ball; one finger anywhere else orbits the camera with the ball as the anchor (across turns it, up and down tilts it), two fingers pinch to zoom (mouse wheel on desktop). The orbit resets for each decision; the zoom is kept for the match.
7. **Full-length trajectory preview** (idea from playtesting): a possible boost or unlockable trait (*Vision*, *Dead-Ball Wizard*).

Dribbling is engine-controlled: after a reception the man on the ball carries it for a moment, and may beat a man with an automatic skill move (labels like ELASTICO!, ROULETTE!) or be **TACKLED**. You can't steer or skip it.

### Ball physics

A custom, deterministic simulation (not a general physics engine):
- gravity
- quadratic drag
- **Magnus force** from spin (curl, dip and topspin)
- a knuckle wobble for low-spin, high-speed shots
- bounce and roll on the pitch
- collisions with posts, crossbar, net, wall and keeper

The same inputs always produce the same flight, so players can learn and master it.

### Keeper and defenders

- The keeper picks a dive from the ball's predicted path, with a reaction delay, reach and a "read" chance. Better keepers react faster.
- The wall jumps on a timer.
- Defenders in open play are run by the match engine (marking, pressing, intercepting, tackling); a shot is blocked or rushed by whoever is actually near.

### Scoring and dopamine

- **Result tiers:** miss → saved → post → goal → **top bins** (corner targets) → **screamer** (long range plus top bins).
- **Set-piece cameras** (from Mini Soccer Star): high behind the ball looking up at the target, taker and ball low in the frame with a yellow ring round the ball. Penalties straight down the middle with the whole goal at the top; free kicks slightly off to the side with dotted guide lines from the ball towards the posts, the wall mid-frame; corners from behind the flag looking into the box, holding the box in shot as the delivery goes in. Training targets use the same high view.
- **Feedback on a goal:**
  - a slow-motion final 0.5 s, camera punch-in and net ripple
  - crowd roar, a commentator line and confetti for big moments
  - an instant replay from a second angle, skippable
- **Style points** for curl, distance, weak foot and placement feed the match rating and a **fame** bonus.
- **Streaks:** consecutive goals across moments or matches build a "hot streak" with a visible flame on the player and widened sweet spots.
- **Celebrations:** unlockable, chosen in the locker room (Celebrate tab), or "Surprise me" for a random one. Not part of the matchday screens.

### Matchday

- You get **2–4 attacks**, more against stronger opponents (later also by cup stage: a final is 4).
- The opponent's goals are fixed before kick-off, so the match has a clear **target**: e.g. *4 attacks, score 3 to win, 2 to draw*. With N attacks the opponent scores max(1, N − 2). Each attack that ends in a goal for your side counts, so the score reflects the target exactly.
- **An attack is one continuous piece of match play**, not a series of stitched decisions. A small-sided match engine (4 of ours v 3 of theirs plus the keeper, more later) simulates every player in real time until the move produces a shot or breaks down:
  - teammates make runs into space, check back, overlap; the man on the ball dribbles;
  - defenders keep goal-side, mark runners, press the ball, read passes and **intercept** them or **tackle** the carrier; the keeper sweeps and claims loose balls;
  - the match only pauses when your team has the ball and a decision is due. You pull back and tap; the ball leaves the foot into the live game, and whoever gets to it gets it. Teammates keep reading the ball in flight (adjusting to curl and pace, a second man attacking it too) and take anything below chest height they can reach (a pass behind the runner, too hot, into a defender or out of play ends the move);
  - aim at goal from a shooting position and the same gesture becomes a shot, with a keeper and defenders blocking from where they actually are.
- Every attack starts **in the opposition half** (never a goal kick or a build-up from the back): **winning the ball back**, a **press**, a **counter-attack**, a **throw-in**, a **short corner**, or a **set piece** (direct free kick, wide free kick crossed in, corner, rarely a penalty).
- **Tightening pass (from playtesting):**
  - **Freeze-frame on decisions:** while you pick a pass the match holds still: everyone frozen mid-stride, nobody running on the spot.
  - **Shooting positions:** the game decides from where the ball is (inside 25 m within ~55° of goal, or closer in at a wider angle), not from where you happen to aim. In a shooting position it's a shot, aimed within a **cone** drawn on the pitch that reaches ~3.4 m outside each post (room to aim wide and curl it in); the arrow can't leave the cone. Anywhere else it's a pass, so a pass is never quietly turned into a shot that falls "SHORT".
  - **Camera anchored on the ball:** behind it and looking up the pitch while you pass and while the ball moves; in a shooting position the free-kick view, goal and cone in front of you.
  - **Smarter teammates:** they read a pass up to 4 s ahead and run onto it (a second man too), gather a soft ball from a stride away, always chase a ball into space, and our nearest man goes for any ball dying on the grass. Open-play passes top out at 25 m/s (a firm pass, not a shot).
  - **Readable pace:** a believable stride (about two strides a second flat out), and the man on the ball jogs with it.
  - **Runs with a purpose:** when the ball changes hands each teammate takes a role: the man nearest goal runs **in behind** (on the shoulder of the last defender, then beyond him, in a channel), the widest **holds the width** (or **overlaps** round the outside of the man on the ball when play is central), the nearest **shows short** for it at an angle. Each picks his spot for space and an open lane from the ball. On a loose ball our nearest man races for it (their nearest too) and everyone else gets into a position to take it from him.
  - **A chance only ends** on an interception (the keeper claiming it counts), a tackle, the ball going out of play, or the shot. No timeouts.
  - **Skill moves you can see:** as a defender closes in (about 1.8 m out) the challenge is decided: either he wins it when he arrives, or the man on the ball does him with a skill move that plays out before contact, each with its own animation and the ball moving with it: body feint (drop the shoulder, go the other way), step-over (leg circles the ball), drag-back (sole on it, rolled back, turn away), roulette (a full spin), elastico (out with the outside, snapped back), nutmeg (through his legs). The name only comes up with the move. Your decision waits until the move is done.
  - **Mini Soccer Star pacing** (from the research report, `reports/Mini Soccer Star gameplay.md`): between your decisions the man on the ball jogs on for about 2.6 s (MSS: 2.4–3.5 s), so the runs develop before you choose; the pre-match screen states the target MSS-style: "3 shooting chances · Win 2 · Draw 1".
  - **Match boosters** (MSS's pre-match booster pop-up), bought with your wages, ticked on the pre-match screen, used up at kick-off. A new career starts with 2 Aiming Lines, a Rewind and a Bullet Time.
    - **Aiming Line** (£40): while you pull back, dots trace the whole path of the ball (a clean centred strike at that aim and power).
    - **Rewind** (£120): once a match, a chance that's just failed can be taken again from your last decision (everyone back where they were; a set piece is retaken).
    - **Extra Chance** (£150): one more shooting chance this match, same targets.
    - **Bullet Time** (£60): open play runs at half speed this match.
  - **No match clock:** the opposition's goals are part of the story, placed before your chances (they strike first, then answer back). Between chances you see the score, what's happened ("Coach & Horses have equalised.") and what you need ("1 more to win · 2 chances left").
- **You control the whole team's passes**, like Score! Hero; your own player wears a **★ above his head**.
- **Goal moment:** the ad boards flash GOAL!!, the goal frame glows gold, teammates run to the scorer, the objective panel ticks a pip (big, then shrinking to the bottom), and a slow replay cycles camera angles until you tap Continue.
- Some set pieces are taken by a teammate ("Taken by #8 Ben Varga").
- **Rating:** your own goals and assists count most, completed passes add a little, being part of a teammate's goal adds a touch.
- The pre-match screen shows the target; progress pips (one per attack, the winning one ringed) show it during the match.

### Match result

The clock runs between your moments with a ticker of goals. You get a **match rating (1–10)**, weighted to your own moments, and it drives: - selection (start, bench or dropped)
- manager trust
- form
- transfer interest

---

## 4. Player stats and progression

- **Core stats (0–99):**
  - Shooting: power
  - Finishing: accuracy and sweet-spot size
  - Curve: spin
  - Heading
  - Pace: open-play windows
  - Composure: pressure penalty
  - Weak Foot
  - Stamina
- **Hidden:** fitness, morale, injury proneness, ageing curve.
- **Built so far:** four stats (shooting, passing, power, composure) that grow from matches and training and nudge the controls (sweet-spot size, power, time on the ball). Energy, morale and fame are live meters (below).
- **The week between matches** (built):
  - After each match you get **two sessions** before the next one: a **training drill** or **rest**. You can skip them and go straight to the match.
  - **Energy (0–100):** a match costs 25, a drill 20; rest gives 35 back and you recover 15 a week anyway. Under 60 your **sweet spot shrinks** on matchday (down to 70% when exhausted), so training every session wears you out.
  - **Morale (0–100)** nudges the sweet spot ±8%. **Fame (0–100)** comes from cards and will matter for transfers.
  - **Drills** (Train tab), modelled on Mini Soccer Star's: **three attempts**, each set up a little differently and harder, at the **training ground** (chain-link fence, trees, a road with parked cars, a bench, red mannequins) instead of the stadium. Three hexagons at the top tick green for each success, and the drill is rated **0–3 stars** (best kept).
    - Finishing (shooting): a one-on-one, then two from the edge of the box.
    - Passing (passing): through a gate of cones into a **rebounder board** (it really bounces off it), with dotted guide lines through the cones; the gate tightens and the angle widens each time. Over the top or round the cones doesn't count.
    - Free kicks (power) and Penalties (composure): the wall and keeper get trickier each attempt.
    - The result grows the drill's stat (more for more stars and perfect contacts, more when you're young; a good drill is worth less than a good match). Free practice of any situation is still there, with no stat gains.
  - **Wages** are paid every match week (£20 petrol money at the pub, then your contract wage).
- **Event cards** (built): after about half the matches something happens: a kebab at 1am, the landlord's beer-mat deal, a viral crossbar challenge, a dodgy boot deal with "Nike-ey", reality TV, Big Kev's Tyres billboard, mum's roast... Two or three choices with their effects shown (money, energy, morale, fame, a stat point), some of them gambles that can go the other way. Pub-only and pro-only cards; no repeats within six cards.
- **Traits (roguelike build choices):** at certain levels you pick 1 of 3 random traits. For example:
  - Rocket Left Foot
  - Knuckleball Specialist
  - Big Game Player
  - Clinical (one auto-perfect sweet spot per match)
  - Aerial Threat
  - Dead-Ball Wizard
  - Late Bloomer
  - Glass Ankles (a negative trait with an upside)
  - Fan Favourite
  
  Some traits combine into **synergies**.
- **Skill shots, unlocked:** chip, trivela, rabona, Panenka, scissor kick, bicycle kick.

---

## 5. Career structure

- **Start:** age 16 at an academy (the club depends on your background).
- **Calendar:** league fixtures, a domestic cup, a continental cup (if qualified), international breaks and pre-season.
- **Energy:** each day has energy for training, rest, social and media actions. You need rest to avoid fatigue and injury.
- **Contracts and transfers:** an agent brings offers, and clubs' interest depends on your rating, fame, form, status and lifestyle reputation. You can do loan moves, demand a transfer and negotiate wages.
- **National team:** call-ups based on form and fame; a world tournament every 4 in-game years.
- **Ageing:** peak at 26–30, then decline; you can choose to retire, or be forced to.
- **Career-ending events (permadeath):**
  - a serious injury (with risky comeback choices)
  - released with no offers
  - a scandal
  - retirement

---

## 6. Off-pitch life (light, funny and mechanical)

| System | Examples | Effects |
|---|---|---|
| **Money** | Wages, bonuses, sponsorships, boot deals | Buys everything below |
| **Cars** | From a hatchback to a hypercar | Status. Some (the gaudy ones) raise fame but annoy the manager. |
| **Houses** | Flat-share → semi → mansion → island villa | Rest quality (energy recovery), status |
| **Partners** | Dating events, relationship meter | Morale; high-profile partners raise fame and tabloid risk |
| **Social events** | Charity gala, nightclub, golf day, game launch | Fame, morale, risk events |
| **Agent** | Hire or fire them; from shark to loyal | Quality of transfer offers, wage cut, scandals |
| **Pets** | Dog, cat, parrot, tortoise, etc. | Perks: one free set-piece retry a match, an extra training session a week, a morale boost |
| **Media** | Interviews, social posts | Fame versus manager trust trade-offs |

**Status (fame and reputation)** opens doors: big clubs need a minimum status, and some sponsors need a clean reputation. Lifestyle meters feed back into fitness and morale.

**Event cards** appear between matches, with clear choices and some hidden consequences. They're written to be funny. For example:
- a dodgy boot deal
- a teammate feud
- a kebab before a derby
- a reality TV invite
- a viral free-kick challenge

---


### Built so far: the shop (hub Shop tab)

Bought outright (houses and cars trade in the old one at half price; pets are rehomed for half), with a weekly cost taken from your wages.

| | Options | What it does for you |
|---|---|---|
| **House** (one) | Mum's spare room (free) → flat-share (£60/wk) → semi (£15k) → gated mansion (£250k) → island villa (£2m) | Energy back each week (flat-share −5, semi +5, mansion +10, villa +15) and from a rest (mansion and villa +10). The villa's helicopter commute costs a session a week. |
| **Car** (one) | The bus → used hatchback (£3k) → sensible estate (£12k) → blacked-out SUV (£45k) → gold-wrapped supercar (£280k) | Hatchback +3 energy a week; estate builds **manager trust**; SUV and supercar build fame every week but cost trust. |
| **Pets** (any) | Dog (£600), cat (£300), parrot (£900), tortoise (£150) | Dog: once a match, retry a missed set piece. Cat: morale back after a defeat. Parrot: +fame a week. Tortoise: 40% gentler decline after 30. |

**Manager trust** (0–100, shown on the week panel once you're a pro): good games (7.5+) earn it, poor ones (under 5.5) and flash cars cost it, and some cards move it. **Under 30 and there's no new deal** when your contract is up. (It will also decide selection once that exists.) Results move morale too: +2 for a win, −3 for a defeat (+1 with a cat).

**Lifestyle cards** only come up once you own the thing: parking the supercar in the gaffer's space, the parrot swearing on Instagram Live, the dog eating your boots, a party at the mansion, the flatmate's band (Offside Trap), mum turning your lucky socks pink.

## 7. Roguelike meta

- **One run = one career.** Permadeath; autosave only (no save-scumming).
- **How it ends** (built), always in the summer window:
  - **Retiring:** from 32 you can *hang up your boots*; at 38 you have to.
  - **Injury:** from 30, a small and growing chance each summer (2.5% a year past 29) that the knee won't take another season.
  - **Released late:** released at 34+ and nobody bids: that's it.
- **The career card** (built): how it ended and at what age, pro seasons, apps, goals, assists, average rating, peak overall, highest division, the clubs in order (the pub first), honours (titles and promotions) and the best season. **Share card** makes an image (the phone's share sheet, or a download).
- **Legacy points** (built) from the career: goals, half the assists, 10 per promotion, 25 per title, 8 per top-flight season, 2 per pro season and a bonus for peak overall above 50.
- **Unlocks** (built), bought with legacy points and kept on the device:
  - **Starting backgrounds**, picked on the pub screen for the next career: Street footballer (40: +6 shooting, +4 power, −3 composure), Academy graduate (40: +5 passing, +5 composure), Wonderkid (150: +8 everything, 15 fame), Next generation (free once there's a career in the Hall of Fame: +3 everything, 10 fame).
  - **Perks** for every career from then on: Lucky boots (80: a slightly bigger sweet spot), Iron legs (60: drills cost 15 energy), A proper agent (70: one more bid every summer), Pub legend (50: start with 15 fame).
- **Hall of Fame** (built): every finished career's card, from the title screen.
- Later: starting traits, pets and cosmetics as unlocks; harder starts with legacy multipliers; naming the next-generation player after the last.

---

## 8. World

- **Title screen:** the way into the game: *Continue* (your career, with club, season and age), *New career* (asks before replacing one) and *Practice*. The hub's ☰ button goes back to it.
- **Prologue: the pub league.** A new career starts by **picking your pub**. Each pub is in a real UK town (Red Lion, Stroud; Gardeners Arms, Norwich; Royal Oak, Preston...), and the picker shows which League Two clubs' scouts are nearby. You're 16, in the *<Town> Sunday League*: 10 games against 10 other pubs. Then the scouts come: three **local** League Two clubs (three of the four nearest your pub, with the distance shown) offer academy contracts (a weekly wage, 2 or 3 years, and how the club's likely to do; a better pub season means bigger offers). You pick one, and season 1 starts in League Two. Wages are stored for when money arrives.
- **Your first match is the tutorial.** Three attacks against gentle opposition (two open-play moves you start on the ball, then your own free kick; score two to win). The gaffer talks you through each thing the first time it comes up: you're the ★, pull back to pass, tap the ball (the sweet spot is drawn on the ball as a glowing ring, only in the tutorial), the game plays on, turn and zoom the camera, shooting when you're in range, where to strike the ball for lift, dip and curl, and free kicks. It counts as game 1 of the pub league.
- **Contracts and the summer transfer window** (built): your contract loses a year every summer. After the season review comes the **transfer window**:
  - **Contract running:** you can stay, or sign for a club that bids (they buy you out).
  - **Contract up:** your club offers a new deal (about 10% better), unless you had a poor season (average rating under 5.8 and little else going for you), in which case you're **released**. Nobody is left without a club: someone in the division below takes a punt.
  - **Who bids** depends on a market score from your stats, this season's average rating, fame and age (young players are worth more; 31+ less). An average season brings clubs from your division and the one below. Stepping **up a division** needs an average rating of 7.2+ or 35+ fame; two divisions needs a standout score and 50+ fame. The **giants of the top flight** (the strongest clubs) only bid for a name: 50+ fame. The window tells you what it would take.
  - **Wages** scale with the division (roughly £450 a week in League Two, £1,400 in League One, £5,000 in the Championship, £25,000 in the top flight) and the club's size, and with how much they rate you.
  - **Fame** now grows from matches too: goals, assists and 8+ ratings, worth more the higher you play.
  - The summer resets your energy; signing a deal lifts morale.
- **The English pyramid first:** the four professional divisions, all 92 clubs: the top flight (20 clubs), the Championship, League One and League Two (24 each). After the pub-league prologue you sign for a League Two club. European leagues (and the pub-team parodies like *Real Ale Madrid*) come once the game is established.
- **Seasons:** everyone plays everyone once (19 or 23 matchdays; home-and-away is a switch in the code if seasons should be longer). Three up and three down between each pair of divisions; the other divisions' seasons are simulated each summer so clubs move around the pyramid. Play-offs come later. Club strength is relative to the division a club started in, so promoted sides struggle and relegated ones are strong.
- **Parody clubs:** real clubs with a comic twist on the name (Manchester Hasbeens, Liverpoor, Arsenull, Wrexhollywood), in their recognisable colours and patterns, with a generic crest silhouette (shield, round, pointed, oval, diamond, ornate) and initials. No copied crest artwork, logos or sponsor marks. Names stay clean (no crude puns). The list is in `src/sim/clubs.ts`, four divisions, League Two to the top flight.
- *Legal note:* parody names are common in football games, but before a store release or monetisation, have the list checked; if needed, swap to fully invented names (the data format allows it).
- **Fictional competitions:** a domestic cup, a continental cup, a world tournament.
- **Generated players and managers:** names from per-country name lists, with generated faces and appearance.

---

## 9. Art direction

- **Grounds by division** (built), like the locker rooms, with comedy:
  - **Pub league: a council park.** No stands: a bald goalmouth and penalty spot, puddles, a NO BALL GAMES sign behind the goal, swings, a bench, a car park and an ice-cream van (whose chimes strike up during the odd run-up). Six spectators, Big Dave in a deckchair with a pint, a pensioner on a mobility scooter doing laps of the touchline, and every so often a dog gets on the pitch and does a lap of glory (with a bark).
  - **League Two:** one small covered stand and a bit of open terracing, wonky floodlights (one leans), boards for local businesses (Big Kev's Tyres, Dave's Kebabs, Sandra's Nails, Gary's Vans, The Red Lion), a tea hut (PIES £3.50, BOVRIL £2), a portakabin for the club offices, a chalkboard scoreboard (SCORE? ASK DAVE) and the superfan who bangs a drum every game.
  - **League One:** two proper stands and a terrace, a half-full crowd, and a giant yellow mascot by the goal doing keepy-ups badly.
  - **Championship:** four stands, mostly full, and a big screen: WILL YOU MARRY ME, KAREN? / SHE SAID... MAYBE / ATTENDANCE: 14,207 (AND A DOG).
  - **Top flight:** the full bowl, flags on the roof, and the big screen: VAR CHECK: VIBES / CORPORATE GUESTS: THE MATCH IS ON. Screens show GOAL!!! after a goal.
  - Matches are at your division's grounds, the hub shows your club's, practice uses its level's, drills the training ground and the menus the big stadium.
- **The ball** is styled after the Mitre Ultimax look (white, three bold swept navy fins with yellow and red accent stripes, faint panel seams), with no maker's marks.

**Stylised semi-realistic characters:** a cross between chunky blocky avatars and semi-realistic sports-game players.
- **Proportions:** slightly enlarged head and hands, solid blocky torso and limbs with bevelled edges, but realistic poses and animation.
- **Faces:** simple geometry with painted textures (eyes, brows, beard, skin tone) and plenty of variation; hair as stylised chunky meshes.
- **Kits:** generated textures (stripes, hoops, sashes, sleeves, numbers).
- **Stadiums:** three tiers, from park to lower-league ground to big stadium, with cheap crowds (instanced billboards or cards with animated cheering).
- **Locker rooms by club tier:** the customisation screen is your club's changing room, and it looks the part. A League Two portakabin with pegs and a kettle, a lower-league room with chipped benches and a physio table, up to a top-flight dressing room with lit name-plated lockers, a tactics screen and an ice bath. Moving clubs changes the room.
- **Look:** bright, punchy colours with soft lighting and slight toon shading. It must run smoothly on mid-range phones.
- **Screens:** UI and off-pitch screens are 2D, in a bold, comic, sticker style. They can reuse the PackDraft design language.

---

## 10. Tech

- **Stack:** Vite + React + TypeScript; **Three.js via React Three Fiber** (plus drei) for 3D; Zustand for game state; plain TS modules for simulation (physics, match sim, career sim) with no React dependency.
- **Target:** phone browser in portrait first, holding 60 fps on mid-range phones. Low poly counts, baked or simple lighting, instanced crowds and a capped device pixel ratio. Deploy to GitHub Pages.
- **Characters, phase 1:** built procedurally in code, in three layers like a real character artist would, so there's no asset pipeline yet:
  1. **Skeleton:** a 22-joint footballer rig placed from human proportions (spine, neck, collarbones, wrists, ankles, toes).
  2. **Body:** muscles attached to the bones and wrapped in one smooth skin (a matte vinyl-toy look). Body types are parameters: a skinny 16-year-old for the player's start, broader adults for opponents.
  3. **Kit:** real garments made over the body (shirt, shorts, socks, boots, keeper gloves), coloured and patterned per club. Hidden skin under the kit isn't drawn.
  Faces are painted decals that follow the head; hair and beards are separate pieces on the head bone. Joints are driven by code-defined animations (run-up, strike, celebrate, keeper dive). The `#lineup` page shows each layer.
- **Characters, phase 2:** Blender-made rigged glTF models and animation clips, for polish once the gameplay is proven.
- **Saves:** localStorage/IndexedDB with versioned saves; one active career plus meta progress.
- **Testing:**
  - unit tests for ball physics determinism and for the match and career sims
  - Playwright phone-sized smoke runs

---

## 11. Build plan (milestones)

1. **Free-kick prototype:**
   - one stadium, ball physics (Magnus, drag, bounce), goal and net
   - the aim, contact and power controls
   - a keeper with a dive, and a wall
   - goal detection, the slow-motion goal moment and a replay
   - *Must feel great before anything else is built.*
2. **All scenario types:** penalty, corner (taking and heading), 1-on-1, edge of the box, cutback volley, pass-to-assist. Difficulty scaling.
3. **Player and match:** procedural characters with animations, kits, the match flow (2–4 attacks with a win/draw target: continuous small-sided match play you control with pull-back passes and shots, plus set pieces), match rating, celebrations.
4. **Career loop:** *(started: season skeleton done: autosaved career, seasons in the real English divisions (parody names), simulated results and a live table, three up / three down across the whole pyramid, birthdays, four stats (shooting, passing, power, composure) that grow from matches and nudge the controls)*. Since then: the week between matches (energy, rest, training drills, wages) and event cards. Then contracts, renewals and the summer transfer window. Then the career end, the career card, legacy unlocks and the Hall of Fame. Still to do: traits, selection, mid-season transfer interest.
5. **World:** leagues, generated clubs and players, table and fixtures, cups, the national team.
6. **Off-pitch life:** money, shop (cars, houses, pets), partners, social events, agent, media, event cards.
7. **Roguelike meta:** career end, career card, legacy unlocks, Hall of Fame, next-generation starts.
8. **Polish:** audio (crowd, commentary lines), juice pass, Blender models, performance pass, onboarding.

---

## 12. Open questions

- **Final name.** Shortlist: *Top Bins*, *Screamer*, *Wonderkid*, *Boot Money*, *Curler*, *Hot Streak*.
- **Monetisation:** none for now (a free web game). Revisit later.
- **Which foot:** the player picks a strong foot at the start.
