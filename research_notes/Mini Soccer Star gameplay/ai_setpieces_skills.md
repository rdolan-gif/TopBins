# Mini Soccer Star: on-pitch behaviour, set pieces and skill moves

**Method and reliability note (read first).** Only one primary page could be fetched in full: SourceForge's Android listing. Every other host returned DNS failures in this cloud session: apps.apple.com, play.google.com, youtube.com, appspy.com, uptodown, download.it, indietower, apkcombo, gamebrain, cityparkgames, app-liv.jp and pgweb.worktaps.com. Most findings below therefore come from **search-engine result summaries** of store listings and reviews, not from pages I read myself. Treat them as medium-to-low confidence. A follow-up pass with those hosts allowed, especially YouTube gameplay videos and the full App Store and Google Play descriptions, would close most of the gaps. The detailed AI behaviour this task asks about (off-ball runs, pressing logic, the tackle-versus-beat decision, the skill-move list) is **not documented in any text source I could reach**.

**Identity of the game.**
- The iOS app is "Mini Soccer Star 2024/2025/2026" (the year in the title changes each season; one search result showed a "2027" title), App Store id1636072966. Developer: **VIVA GAMES S.L.** — [App Store](https://apps.apple.com/app/id1636072966); [App Store (2026, US)](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966).
- The Android package is **com.touch2goal.soccer**. Google Play lists it as "Mini Soccer Star" or "Mini Soccer Star: Football Cup" under **Viva Games Studios**, rated about 4.7 with 10M+ downloads (search-summary data) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en).
- SourceForge names the author as **"Touch2Goal"** (Android v1.74, about 130 MB, updated 2026-01-23) — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/). Touch2Goal appears to be the original studio or package-name brand and Viva Games the publisher. This is an inference from the package name and is not confirmed.
- **Do not confuse it with these similarly named games:**
  - "Mini Soccer Star: 1v1 Football" / "Mini Soccer Star Multiplayer" (com.mini.soccer, a joystick-based 2-minute 1v1 game) — [Google Play](https://play.google.com/store/apps/details?id=com.mini.soccer&hl=en_US)
  - "Mini Soccer Star 2 Player Game" (id6502340512) — [App Store](https://apps.apple.com/app/id6502340512)
  - "Soccer Mini Stars: Football 24" — [App Store](https://apps.apple.com/us/app/-/id6596727889)
  - Mini Soccer Kick – Star Strike (Inlogic) — [Google Play](https://play.google.com/store/apps/details?id=com.InlogicSports.MiniSoccerKick)

  Search summaries mixed these up. For example, "joystick dribbling and tackling, 2-minute 1v1" belongs to com.mini.soccer, **not** to the Viva/Touch2Goal game. One search summary also claimed the developer was "1der Sports". That came from an unrelated futsal listing and is wrong.

## How do teammates move off the ball, and do they collect loose balls?

### Takeaway
No source describes teammate AI in detail. The only evidence is a few user reviews: few teammates appear on screen, and an AI teammate sometimes dribbles out of play after receiving a pass. The game is a turn-based "tap to pass to a teammate" game, not a free-roaming simulation.

### Cited Findings
- Controls work by tapping: "Tap the ball to send it toward a goal or a teammate," with an on-screen arrow that shows direction and power — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/).
- A Google Play reviewer complained that only a few teammates are on screen, even after recovering the ball from a keeper save, and only 2–3 during corner kicks (search summary of Play reviews) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_IN).
- A reviewer reported that the AI sometimes dribbles a passed-to teammate out of bounds, though "infrequent". It is unclear from the summary whether this review is about com.touch2goal.soccer or com.mini.soccer (search summary) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_IN).

### Inferences
- The teammate count shown varies by scenario (2–3 at corners), which suggests the match is a sequence of staged chances with a reduced number of players rather than an 11v11 simulation.
- Since the player picks the pass target by aiming and tapping, teammates are probably positioned by the scenario or a simple script rather than by visible "runs". This is unconfirmed.

### Gaps
- No source on overlaps, through-ball runs, showing for the ball, or whether teammates collect loose balls. Video footage is needed; YouTube was blocked.

## Who controls the dribbling, and when does play pause for a decision?

### Takeaway
Ball movement is player-aimed by dragging an arrow (direction plus power) and then tapping. One listing describes a time-stop: the game pauses when you make a move so you can set shot strength and spin. There is also a REWIND feature to undo mistakes.

### Cited Findings
- An arrow shows shot direction and power. "Press and drag up or down to change power… a shorter arrow means a softer kick." "The view zooms to the ball." — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/).
- "REWIND" lets you undo mistakes and try again — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/).
- Uptodown's description (search summary) mentions a time-stop mechanic: when you make a move, the game pauses so you can set shot strength and spin — [Uptodown](https://mini-soccer-star.en.uptodown.com/android).
- The App Store description (search summary) mentions drag-and-tap controls — [App Store](https://apps.apple.com/app/id1636072966).
- The store text advertises a "physics-based soccer simulation system" (search summary) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en).
- SourceForge stresses accuracy: shots and passes need careful input, and there is a learning curve — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/).

### Inferences
- Dribbling appears to be automatic, or done by the AI between decisions, with the game freezing at each decision point for the player to aim. The "time stops" wording supports a freeze-frame rather than slow motion. Whether the player can steer a dribble directly is unconfirmed.

### Gaps
- What triggers a freeze (receiving the ball, nearing a defender, entering the box) is unknown.
- Whether slow motion, as opposed to a full pause, is used is unknown.

## How do defenders behave, and how is a tackle versus beating a defender decided?

### Takeaway
There is no documentation. The only evidence is one user complaint that opposing teams kick the ball out.

### Cited Findings
- A user complaint (search summary) says they dislike how opposing teams kick the ball out — [App Store reviews via search](https://apps.apple.com/la/app/id1636072966?l=en-gb).

### Inferences
- In a tap-and-aim system, interceptions are probably resolved by whether the pass or shot line passes a defender. This is speculative.

### Gaps
- Pressing, marking, tackling logic, and any stat-based success roll are all undocumented.

## Skill moves: which exist, how are they triggered, and does a "skill" upgrade affect them?

### Takeaway
I found no evidence of named skill moves (step-over, roulette, rainbow flick, elastico, nutmeg) in Mini Soccer Star. Searches for them returned only real-football tutorials. Shot types for free kicks are reported (trivela, knuckle, curve, under-wall), but only in a user review.

### Cited Findings
- A user review on the App Store "2027" listing (search summary) mentions choosing **trivela, knuckle, curve, or under-wall** kicks for free kicks — [App Store](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966).
- SourceForge found "no skill tree or stat system" on its page, but this conflicts with other evidence of levels and training. A reviewer says "the ball still feels slow even at level 20", which implies a level or upgrade system (search summary) — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/); [App Store reviews](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966?l=ar&see-all=reviews).
- The store listing mentions training challenges, customisation and leaderboards (search summary) — [App Store](https://apps.apple.com/app/id1636072966).

### Inferences
- Skill in this game seems to show up as shot types and spin (curve, knuckle, trivela) plus stat levels such as power and speed, rather than as dribbling tricks.

### Gaps
- Whether any dribbling skill moves exist, and their animation, unlock method or trigger, is unknown.

## Goalkeepers: how saves are decided, difficulty by league, and one-on-ones

### Takeaway
Keepers are AI. A playable goalkeeper mode exists. An update note reportedly reduced goalkeeper effectiveness (Feb 2025). Users report occasional keeper blunders.

### Cited Findings
- The store lists a **goalkeeper mode** ("even play goalkeeper"). A third-party APK site describes it as reversing the role, so you stop AI shots (search summary) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en); [App Store](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966).
- The update notes reportedly say goalkeeper effectiveness was reduced in a February 2025 version (search summary) — [App Store](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966).
- A user review says the opposing goalkeeper sometimes makes "horrible mistakes" (search summary) — [App Store](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966).
- A TikTok creator's video highlights "best goalkeeper" moments — [TikTok](https://www.tiktok.com/@grimy_editz/video/7508779884961959214).

### Inferences
- The fact that keeper strength was patched suggests saves are partly scripted or tuned, not purely physical. This is unconfirmed.

### Gaps
- Difficulty by league, rounding the keeper, and chip shots are all undocumented.

## Set pieces: free kicks, corners, penalties and throw-ins

### Takeaway
Free kicks with selectable kick types and penalties both exist. Corners exist, with only 2–3 teammates visible according to a reviewer. There are no details on the wall, distances, headers or throw-ins.

### Cited Findings
- The free kick types are trivela, knuckle, curve and under-wall, according to a user review (search summary). An "under-wall" option implies a wall that jumps — [App Store](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966).
- At corner kicks only 2–3 teammates are shown, according to a reviewer (search summary) — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_IN).
- Penalties: TikTok compilation pages exist ("How to Get Better at Penalty Kicks in Mini Soccer Star"), recommending practice mode — [TikTok](https://www.tiktok.com/discover/how-to-get-better-at-penalty-kicks-in-mini-soccer-star).

### Gaps
- Wall size and distance, whether you can attack corners with headers, how penalty shoot-outs work, and throw-ins are all unknown.

## How many players are on the pitch in each scenario?

### Takeaway
The game appears to use reduced-player scenarios, with few teammates shown and 2–3 at corners. Exact counts such as 3v3 or 4v4 are not confirmed.

### Cited Findings
- Only a few teammates appear on screen, and 2–3 at corners — [Google Play reviews (search summary)](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_IN).

### Gaps
- Exact numbers per scenario are unknown.

## Animation quality and celebrations

### Takeaway
The visual style is blocky, Roblox- or Minecraft-like low-poly. Reviewers praise the animation. Celebrations exist, with at least a trophy celebration, but the types and unlocks are undocumented.

### Cited Findings
- "Blocky, Roblox-style visuals". Customisation covers hair, jersey colour, footwear, ball pattern and colour. Players pick one of four male avatars and a nationality — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/). The male-only claim is disputed by another search summary and is unverified.
- A YouTube description calls it a football game with "Minecraft-like graphics" (search snippet) — [YouTube](https://www.youtube.com/watch?v=PsmzSLyuBNk).
- Reviewers praise the animation (search summary of the Uptodown page) — [Uptodown](https://mini-soccer-star.en.uptodown.com/android).
- A user complains that after a trophy win "they just celebrate infinitely" (search summary) — [App Store](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966).
- There is an energy system that limits consecutive matches — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/).

### Gaps
- Goal celebration types and unlocks are unknown.
- Gameplay videos that would answer the questions above, which could not be fetched:
  - [YouTube: Football Cup walkthrough part 6](https://www.youtube.com/watch?v=Ol9zPmLG6tQ)
  - [YouTube: career mode](https://www.youtube.com/watch?v=787rMiOOF_A)
  - [YouTube: gameplay](https://www.youtube.com/watch?v=XvFAmJBDVNE)
  - [YouTube: gameplay](https://www.youtube.com/watch?v=f6LBxRdPq2c)
  - [YouTube: became professional](https://www.youtube.com/watch?v=rXlzCYBmpfs)
