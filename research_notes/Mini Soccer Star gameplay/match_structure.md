# Mini Soccer Star: structure and flow of a single match

Research date: 2026-12-16. Method: web search plus page fetches. Important limitation: in this session the network blocked direct fetches of apps.apple.com, play.google.com, apkpure, apkcombo, apkmirror, appspy, uptodown, gamedva and cityparkgames. Only sourceforge.net pages could be fetched in full. Everything else below comes from search-engine summaries of those pages, which are paraphrases and may be imprecise. No YouTube transcripts, Reddit threads or professional reviews describing match flow were found. Most of the key questions have little or no sourced support. The Gaps sections are deliberately extensive and should be treated as signal.

## Identity of the game (developer / publisher / versions)

### Takeaway
"Mini Soccer Star" is one annually renamed app (2023, 2024, 2025, 2026, and now "2027" on the US App Store). Touch2Goal is the studio (Android package `com.touch2goal.soccer`), and Viva Games / Viva Studios publishes it.

### Cited Findings
- App Store app id 1636072966 appears under the titles "Mini Soccer Star 2024", "2025" and "2026" in different regional stores. Provider: VIVA GAMES S.L.; copyright © Viva Studios; support contact @vivastudios.com; about 239.5 MB; free with IAP. — [App Store (DE)](https://apps.apple.com/DE/app/id1636072966); [App Store](https://apps.apple.com/app/id1636072966)
- The US App Store currently titles it "Mini Soccer Star 2027" (same id 1636072966). — [App Store US](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966)
- Google Play package `com.touch2goal.soccer`; per search summary, the developer is listed as "Viva Games Studios", rated 4.7 from about 499K reviews. It is also listed under the title "Mini Soccer Star: Football Cup". — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en); [Google Play (TR)](https://play.google.com/store/apps/details/Mini_Soccer_Star_Football_Cup?amp=&amp=&gl=TR&hl=en_US&id=com.touch2goal.soccer)
- SourceForge lists the developer as Touch2Goal, with Android v1.74 updated 2026-01-23. The iPhone listing was updated 2026-01-19 and is marketed as "Mini Soccer Star 2023 / 2023 Cup & League Soccer Game". — [SourceForge Android](https://sourceforge.net/app/mini-soccer-star/android/); [SourceForge iPhone](https://sourceforge.net/app/mini-soccer-star/iphone/)
- APKMirror files the Android app under "viva-games-studios / mini-soccer-star-2024-mls" (versions 1.27, 1.54, up to "What's new in 1.96"), which suggests an MLS-branded 2024 edition. Version numbers across mirror sites range from 1.27 to 2.11. — [APKMirror](https://www.apkmirror.com/apk/viva-games-studios/mini-soccer-star-2024-mls) (search summary only)
- Do not confuse it with "Mini Soccer Star 2 Player Game" (id 6502340512), "Soccer Mini Stars: Football 24" (Inlogic Software, id 6596727889), "Mini Soccer Star Multiplayer" (`com.mini.soccer`, a 1v1 two-minute game with a clock and a post-match possession/shots/tackles screen) or Miniclip's "Soccer Stars". — [App Store](https://apps.apple.com/app/id6502340512); [App Store](https://apps.apple.com/us/app/-/id6596727889); [Google Play](https://play.google.com/store/apps/details?id=com.mini.soccer&hl=en_US)

### Inferences
- Touch2Goal appears to be the original studio name or brand. Viva Games (Spain) is the current App Store seller, and on Play the developer field reads Viva Games Studios.
- Details about the 2-minute clock and possession stats belong to the separate Multiplayer app. They must NOT be attributed to the career game.

### Gaps
- The exact current Play developer name and version could not be confirmed, because direct fetch was blocked.

## How many chances per match, and does it vary?

### Takeaway
A third-party source says matches are built from scripted attacking situations: you get control only when your team creates a chance. No source gives a number of chances per match or says how the number varies.

### Cited Findings
- "Matches progress through scripted situations, and players only take control when their team creates a promising attacking opportunity." The same page says one missed chance can cost the match, and that the developer hasn't published how chances are selected. This is a mod-APK site, so it has low reliability. — [ModPlays](https://modplays.com/games/sports/mini-soccer-star) (search summary)
- A Google Play reviewer complained that the AI takes scoring chances that should have gone to them. Another had "several chances" plus 2 goals and 2 assists, did not get Man of the Match, and called the game "goal oriented". — [Google Play reviews](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_AU) (search summary)
- One review says the game is "challenging at times when you play against the top teams". — [GameBrain](https://gamebrain.co/game/mini-soccer-star-football-cup) (search summary)

### Inferences
- The phrase "several chances" in a user review, plus the scripted-moment structure, suggests a handful (single digits) of player-controlled moments per match. This is unconfirmed.
- Teammates who are not the player apparently also score (see "AI takes chances"). So the match result is not purely the sum of the player's own conversions.

### Gaps
- Exact chance count, and whether it scales with opponent strength, league tier or match importance: no source found.

## Objectives, scoring, opponent goals, match clock

### Takeaway
No source describes how match objectives appear on screen (hexagons, "score X of Y" and so on), how the opponent's goals are decided, or whether a clock is visible in the career game.

### Cited Findings
- The store description frames the career as moving from the bottom of a league toward the World Cup, with the aim to "strike and score to win cups". — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en); [App Store US](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966) (search summaries)
- The rewind feature: SourceForge quotes "A handy REWIND feature lets you undo mistakes and try again". A mod site describes a round green rewind button that becomes available after a shot is taken or deflected and returns play to the moment of the shot. Another site says retries can be limited by the gem economy. — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/); [GameDVA](https://gamedva.com/mini-soccer-star) (search summary)

### Inferences
- Rewind fits a chance-based structure: a missed chance can be replayed, probably for gems or ads. This supports the idea that each chance is a discrete, self-contained moment.

### Gaps
- On-screen objective format, whether the opponent's score is scripted, simulated or tied to misses, and whether there is a match clock: not found.

## Scenario types inside a match and how chances start

### Takeaway
User reviews confirm that penalties, free kicks and corners happen as player-controlled moments, along with open-play passing and shooting. Controls use an aim arrow plus a tap on the ball, with the camera zooming in. No source describes what starts a chance (throw-in, regain and so on).

### Cited Findings
- Controls: an on-screen arrow sets direction and power (drag to aim, drag up or down to change power). The view zooms to the ball, and tapping it sends the ball toward the goal or a teammate. A tutorial covers aim, power, passing and shooting. — [SourceForge Android](https://sourceforge.net/app/mini-soccer-star/android/); [SourceForge iPhone](https://sourceforge.net/app/mini-soccer-star/iphone/)
- "Shots and passes require careful input"; the game has a learning curve. — [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/)
- App Store reviews mention:
  - teammates standing still after a missed or saved penalty or free kick, with no attempt to contest the rebound;
  - "free kick system makes no sense";
  - only 2 to 3 teammates in the box at corners;
  - a request for selectable free-kick styles (trivela, knuckle, curve, under the wall), with "knuckle simply not in the game";
  - a request for a practice or endless mode by chance type for when energy runs out.

  — [App Store reviews](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966?see-all=reviews&platform=undefined) (search summary)
- Aggregated user comments: "Free-kicks are practically impossible"; a buffed goalkeeper makes it hard to pass into the box; "Training is too hard". — [game-solver](https://game-solver.com/?p=782042) (aggregator, low reliability)
- Third-party summaries describe physics-based shots that "curve, deflect, and dip", and saves that depend on timing and positioning. — search summary of mod/APK sites, low reliability ([bestforandroid](https://bestforandroid.com/apk/mini-soccer-star-mod-apk-download/))

### Inferences
- The complaints about teammates "standing and watching" after a saved set piece suggest the ball stays live and visible after a chance ends, but the player has no control. The chance then cuts away.
- Corners with only 2 to 3 attackers suggest that each scenario is staged with a reduced player count.

### Gaps
- Crosses, headers and volleys, through balls, one-on-ones and counter-attacks: none confirmed in sources.
- Typical number of passes before a shot: not found.

## How a chance ends and what happens on failure

### Takeaway
Confirmed outcomes are goal, keeper save, miss and ball out of play. After a failure the player can apparently rewind (limited by gems or other costs); otherwise the match moves on.

### Cited Findings
- Reviews mention a missed or saved penalty or free kick with play left dead for the player, and complaints about out-of-bounds ball behaviour. — [App Store reviews](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966?see-all=reviews&platform=undefined) (search summary)
- A rewind button appears after a shot is taken or deflected. — [GameDVA](https://gamedva.com/mini-soccer-star) (search summary); [SourceForge](https://sourceforge.net/app/mini-soccer-star/android/)
- A buffed goalkeeper intercepts passes into the box. — [game-solver](https://game-solver.com/?p=782042)
- The goalkeeper is inconsistent, going "from Onana to Prime Buffon". — [App Store reviews](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966?see-all=reviews&platform=undefined) (search summary)

### Gaps
- Defender tackles or interceptions as a fail state are not confirmed by any source.

## Between chances, goal moment, replays

### Takeaway
A "save your big goals" feature is confirmed. No source describes the celebrations, the replay camera, board effects or what is shown between chances.

### Cited Findings
- The store listing includes a feature to save your big goals at any time and replay them. — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en); [App Store US](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966) (search summaries)

### Gaps
- Between-chance score or commentary screens, celebration animations, replay angles and slow motion, and the tap to continue: not found.

## Post-match

### Takeaway
Man of the Match exists, and per a reviewer it is heavily goal-weighted. Ratings reportedly respond to accurate passes. There is no sourced detail on the rewards screen.

### Cited Findings
- A player with 2 goals and 2 assists did not get Man of the Match. — [Google Play reviews](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en_AU) (search summary)
- Accurate passes improve ratings (no scale given). — [City Park Games](https://www.cityparkgames.com/games/mini-soccer-star-football-cup) (search summary, low reliability)
- The economy includes coins and gems (mod sites advertise "Unlimited Coins/Gems"), and energy limits consecutive matches. — [ModPlays](https://modplays.com/games/sports/mini-soccer-star); [SourceForge](https://sourceforge.net/app/mini-soccer-star/iphone/)
- Ads are frequent, which is the most common complaint. — [App Store reviews](https://apps.apple.com/us/app/mini-soccer-star-2026/id1636072966?see-all=reviews&platform=undefined) (search summary)

### Gaps
- The rating scale, the exact coin/XP rewards and the post-match stats shown: not found.

## Other match types and modes

### Takeaway
Confirmed modes: career (league plus cups, progressing toward the World Cup), goalkeeper mode (stop all the AI's shots), training challenges, and offline play.

### Cited Findings
- Goalkeeper mode: "try to stop all the AI's shots". There are also training challenges and saving favourite goals. — [App Store US](https://apps.apple.com/us/app/mini-soccer-star-2027/id1636072966); [App Store GB](https://apps.apple.com/gb/app/mini-soccer-star-2025/id1636072966) (search summaries)
- Progression follows cup and league formats; you pick a club and name before matches. — [SourceForge iPhone](https://sourceforge.net/app/mini-soccer-star/iphone/)
- Career goes from the bottom of a league up to the World Cup (which implies international play). — [Google Play](https://play.google.com/store/apps/details?id=com.touch2goal.soccer&hl=en) (search summary)

### Gaps
- Events, "big games" and the structure of the international/national-team mode: not found.
- Time per match: not found. The "~2 minutes" figure belongs to the separate Multiplayer app.
