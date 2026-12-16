# Mini Soccer Star match mechanics: first-hand footage analysis

**Materials and how timestamps are given**

- The screen recording on branch `Reference` was uploaded four times under the same file name: `ScreenRecording_12-15-2026 20-41-16_1-compressed.mov`. Each version is a different segment of one league match. All are portrait 1032x2236 at 25 fps.
  - **v1** = commit `2ce8e79` (15.45 s): home screen, pre-match, walk-out and kick-off.
  - **v2** = commit `e95c7da` (12.38 s): a throw-in and the first passes.
  - **v3** = commit `464a3a1` (17.37 s): a passing move ending in the shot.
  - **v4** = commit `fb9fa0b` (10.73 s): the goal, celebration and continue screen.
- The segments run in the order v1 → v2 → v3 → v4:
  - v1 ends on the throw-in set-up that v2 opens on.
  - v4 0.0–0.87 s repeats v3 16.5–17.37 s (the shot), so v3 and v4 overlap by about 0.9 s.
  - Whether frames are missing between v2 and v3 is unknown.
- Timestamps are written as `vN @ seconds` and come from ffmpeg frame extraction at 2 fps (contact sheets) and 8 fps (zooms).
- All sources are first-hand: the git commits above and the user screenshots. Each citation below links to the commit (`git show <commit>:"ScreenRecording_12-15-2026 20-41-16_1-compressed.mov"`) or to the screenshot file path.
- Two things block parts of the footage:
  - An iOS ChatGPT notification banner covers the top of the screen from v2 @ 8.5 s to v3 @ 1.7 s.
  - The user opened iOS Control Center from v4 @ 3.5 s to 4.95 s. Its header reads "Mini Soccer Star — Game Overlay".

[v1]: git:2ce8e79
[v2]: git:e95c7da
[v3]: git:464a3a1
[v4]: git:fb9fa0b
[drillA]: /root/.claude/uploads/f499247e-066a-5bd4-81d1-16250272ef9c/43b4a688-image.png
[drillB]: /root/.claude/uploads/f499247e-066a-5bd4-81d1-16250272ef9c/5e2aab92-image.png
[pen]: /root/.claude/projects/-home-user-topbins/f499247e-066a-5bd4-81d1-16250272ef9c/tool-results/image-5fdd46e4b80cf80f1f168244d0409fef29f99eca5cda7360215cae74def3c301.png
[fk]: /root/.claude/projects/-home-user-topbins/f499247e-066a-5bd4-81d1-16250272ef9c/tool-results/image-e66b25b1a09752f9dce4a5d6f19f77b201856736e6b05dacd36c3c75a48ec339.png
[corner]: /root/.claude/projects/-home-user-topbins/f499247e-066a-5bd4-81d1-16250272ef9c/tool-results/image-63e1c30cbe4e6fde19c6f78b1e786a82a6b4dee8009bbdc246fa7320d78be383.png

## 1. Match flow: pre-match, walk-out, how a chance starts and ends, the goal sequence, objectives HUD

### Takeaway
- A league match is shown as a short list of "shooting chances". This match had 3. The objective is to score 2 to win or 1 to draw.
- Before the match there is a fixture screen, a booster pop-up, a Kick-off button that costs energy, a tunnel walk-out and a kick-off vignette. The game then cuts straight to a throw-in at 10'.
- The chance is a chain of tap-to-aim decisions separated by a few seconds of automatic play. The footage shows 5 decisions: throw-in, pass, long pass, pass, shot.
- A goal triggers:
  - "GOAL!!" LED boards and a glowing goal frame.
  - A large objectives panel (3 hexagons, WIN x/2, DRAW x/1) that shrinks to a bottom bar and ticks off the first hexagon.
  - A celebration in close-ups, then a continue bar with share, save and next (">") buttons.

### Cited Findings
**Home screen** — [v1 @ 0–1.5 s][v1]
- Header: "2019 SEASON 2, WEEK 32".
- Panels: "NEW BATTLE PASS COMING SOON" and "DAILY MATCHES".
- The player avatar (yellow "MINI SOCCER STAR" kit) with Rating 8.8, Goals 35, Assists 23.
- Buttons: Daily Tasks, Starter Pack, Piggy Bank, Objectives, PUMA Kits, Customize, Career, and a big "NEXT MATCH" with a crown progress bar reading "0/5".
- Top bar: level badge "3" with "389/400", gems 30, coins 209, energy "10/10", settings gear.
- Bottom tabs: shop, trophies, Home, calendar, a fifth icon.

**Fixture screen** — [v1 @ 2.0–3.0 s][v1]
- Header "USA-L1 ROUND 32/46".
- "CHARLOTE IND" (1st, 3 stars) vs "ORLANDOU CITY" (13th, 4 stars), with the two player models side by side.
- Stats panel: "Shooting Chances 3", "Win 2", "Draw 1", each with an info "i".
- Buttons "Table" and "Fixtures", three "+" slots, "Back" and "Kick-off" (lightning icon, with a flame-like progress bar under it).

**BOOSTERS pop-up** — [v1 @ 3.5–6.5 s][v1]
- It opens over the fixture screen and is closed with no booster used.
- Contents (owned count / coin price):

  | Booster | Owned | Coins |
  |---|---|---|
  | Aiming Line | 7 | 50 |
  | Rewind | 1 | 200 |
  | Chance Seeker | 0 | 200 |
  | Coin Kick | 0 | 50 |
  | Diving King | 0 | 200 |
  | Bullet Time | 0 | 150 |

- Each row has a "Use" button.

**Kick-off** — [v1 @ 9.0–9.5 s][v1]
- Pressing Kick-off shows "-1" on the energy icon, and the energy counter drops from 10/10 to 9/10.

**Walk-out** — [v1 @ 9.84–12.88 s][v1]
- The screen fades to dark. A low camera follows behind two lines of players (yellow left, red right) walking out of the tunnel along a white line, with the stadium, a giant screen and the crowd ahead.
- It lasts about 3 s. There is no HUD.

**Kick-off vignette** — [v1 @ 12.9–14.9 s][v1]
- A close, slightly elevated shot of two yellow players at the centre line, #9 and a bearded player with his foot resting on the ball.
- It lasts about 2 s, with only idle animation.

**First chance** — [v1 @ 15.0 s][v1]; [v2 @ 0.0 s][v2]
- The view cuts to a wide elevated view in the opponent's half with the goal top-left.
- #13 stands on the touchline holding the ball for a throw-in.
- Score HUD (top-left) reads "0:0" with "10'" beneath it.

**Clock** — [v2 @ 0 s][v2] to [v4 @ 10.6 s][v4]
- The minute stays at "10'" for the whole chance, including after the goal.

**Decisions in the chance**

| # | Decision | Aiming | Close-up | Result |
|---|---|---|---|---|
| 1 | Throw-in by #13 | — | — | Ball thrown at about [v2 @ 4.3 s][v2], received with "Nice!" at 4.875 s |
| 2 | Pass by #6 | [v2 @ 9.1–9.75 s][v2] | [v2 @ 9.85–11.1 s][v2] | Pass to #21 |
| 3 | Long lofted pass by #21 | [v3 @ 0.4 s][v3] | [v3 @ 0.65–1.98 s][v3] | Received with "Slick!" at 3.775 s |
| 4 | Pass by #15 | [v3 @ 7.65 s][v3] | [v3 @ 7.95–9.34 s][v3] | Received by #13 with "Good!" at 10.775 s |
| 5 | Shot by #13 | [v3 @ 13.9 s][v3] | [v3 @ 14.34–15.9 s][v3] | Goal |

**Goal sequence** — [v4 @ 0.75–2.1 s][v4]
- 0.75 s: the ball hits the net. The perimeter LED boards switch to red/white "GOAL!!" graphics with a ball icon, a yellow "Goal!!" sticker text appears, and the goal frame glows yellow-green.
- 0.875–1.125 s: a large blue panel slides up from the bottom with three gold hexagons joined by a line, "WIN 0/2" and "DRAW 0/1".
- About 1.25 s: the panel shrinks into a thin bottom bar.
- About 1.375 s: the score HUD changes to "0:1".
- 1.75–2.1 s: the first hexagon becomes a green check (it pops large, then settles), and the panel reads "WIN 1/2" and "DRAW 1/1 ✓" (the draw text turns green).

**Celebration** — [v4 @ 2.0–8.0 s][v4]
- 2.0–2.75 s: teammates run to the scorer #13 while knocked-down players lie on the ground.
- 2.875 s: cut to a medium-close shot of #13 running toward the camera, then jumping with arms out ("GOAL!!" boards behind him).
- 5.0–6.9 s: an over-bright (bloom/flash) slow shot of him leaping and spinning in the air, showing the "13" on his back.
- 7.0–8.0 s: a close-up of him landing in a crouch and spreading his arms, with teammates arriving behind.

**After the celebration** — [v4 @ 8.15–10.7 s][v4]
- A low, pitch-level camera faces the stands while red #17 and yellow #21 walk and jog around.
- From about 8.3 s the bottom bar adds a share button, a save/download button and a large yellow ">" (next) button. The recording ends before ">" is pressed.

### Inferences
- **Inference:** "Shooting Chances 3" matches the three hexagons. Each hexagon is likely one chance, and a green check marks a chance that ended in a goal.
- **Inference:** the score HUD shows the opponent (red shirt icon) first and the user's yellow team second ("0:1"), although the user's club is listed first on the fixture screen. The HUD may be ordered home/away.
- **Inference:** the match clock does not run during a chance. It appears to jump to a game minute per chance (10' here).
- **Inference:** the low pitch-level shot after the celebration (v4 @ 8.15 s+) may be ambient play-on footage or the start of a replay. It does not repeat the goal while the footage lasts.

### Gaps
- Not shown:
  - Chances 2 and 3.
  - A failed chance (save, miss, interception).
  - What follows ">" and the full-time screen with rewards.
  - Whether a replay of the goal plays.
- A possible gap between v2 and v3 (#21's reception and the start of his aim) cannot be measured.
- No audio analysis was done.

## 2. Controls: aim arrow and percentage, the close-up tap, aiming guide, pass vs shot

### Takeaway
- Each decision has two steps.
  - Aim: a yellow ring appears under the carrier. The player drags, and a thick yellow 3D arrow appears from the ball with a percentage label (25–100% seen) that grows longer with %. The arrow points the way the ball will go.
  - Tap: a cut to a ground-level close-up behind a large ball, looking toward the target, and the player taps the ball. The touch point shows as a pale circle and an expanding ring.
- Neither the ball nor the arrow carries a sweet-spot marker or power meter.
- A dotted yellow-green V "cone" guide appears at the throw-in and in the drill and free-kick screenshots. It does not appear for open-play passes or the shot.

### Cited Findings
**Ready ring**
- Before aiming, a glowing yellow ring circles the carrier's feet:
  - [v2 @ 9.0 s][v2] (#6)
  - [v3 @ 7.15–7.525 s][v3] (#15)
  - [v3 @ 13.275–13.775 s][v3] (#13)
- The ring stays under the player while the arrow is drawn.

**Arrow and percentage**
- Throw-in: the label reads 31% → 32% → 34% between [v2 @ 0.0 s and 1.0 s][v2] and holds at 34% until 2.625 s. The arrow is short (about half the carrier's height in screen terms) and points up the pitch toward a teammate.
- Pass by #6: 79% at [v2 @ 9.125 s][v2], 80% from 9.25 s, 81% at 9.625 s, 82% at 9.75 s. The arrow is medium length and points straight up the screen toward the receiver.
- #21: [v3 @ 0.4–0.525 s][v3] shows 100%. The arrow is long (about 2× the player's height) and angled up-right toward the far teammate with the star icon. The long lofted pass followed.
- #15: [v3 @ 7.65 s][v3] shows 25% (a stubby arrow), then 100% at 7.775 s (a long arrow). The drag went from 25% to 100% within about 0.125 s.
- Shot by #13: [v3 @ 13.9 s][v3] shows 66%, then 100% at 14.025–14.275 s. The arrow points straight at the goal.
- The text is white with a dark outline ("100%") above the arrowhead.

**Cone guide**
- At the throw-in, two dotted yellow-green lines fan out from the ball in a wide V (about 90°), with the arrow between them — [v2 @ 0.0–2.625 s][v2].
- The same dotted V appears in the passing drill at 100% — [drillB].
- It appears in the free-kick screenshot, fanning out past the wall — [fk].
- It is absent on open-play aims — [v2 @ 9.1 s][v2]; [v3 @ 0.4, 7.775, 14.0 s][v3].

**Close-up tap screen**
- The camera drops to grass level behind the ball, which is drawn very large in the lower or middle frame. The background shows the target:
  - the receiving teammate — [v2 @ 2.75 s][v2] throw-in; [v2 @ 10.0 s][v2]
  - a red defender in the distance — [v3 @ 8.0 s][v3]
  - the goal with the keeper on his line — [v3 @ 14.4 s][v3]
- The score HUD stays visible.
- For passes and the shot, the ball rolls into frame from the side and comes to rest before the tap:
  - from the left — [v2 @ 10.0–10.65 s][v2]; [v3 @ 0.775–1.4 s][v3]; [v3 @ 14.4–15.15 s][v3]
  - from the right — [v3 @ 8.15–8.9 s][v3]
- For the throw-in, the ball is already in place, hovering above its shadow — [v2 @ 2.75 s][v2].

**Tap feedback**
- A small pale-yellow translucent disc appears at the touch point, then grows into a faint ring and fades over about 0.25 s. The view cuts back to the pitch about 0.25–0.35 s after the tap.

| Clip | Touch point on the ball | What followed |
|---|---|---|
| [v2 @ 3.625 s][v2] (throw-in) | lower-left | — |
| [v2 @ 10.775 s][v2] | upper-right | — |
| [v3 @ 1.65 s][v3] | lower-right | A clearly lofted long ball: shadow separated from the ball and a curved trail at [v3 @ 2.65–3.5 s][v3] |
| [v3 @ 9.025 s][v3] | lower-left | — |
| [v3 @ 15.525 s][v3] (shot) | lower-centre-left | The shot rose into the top of the net over the diving keeper at [v4 @ 0.25–0.75 s][v4] |

- No target circle, sweet spot or timing bar appears on or around the ball before the tap in any close-up.

**Close-up durations**

| Clip | Duration |
|---|---|
| Throw-in | about 1.24 s (2.725–3.965) |
| v2 pass | about 1.25 s |
| v3 long pass | about 1.35 s |
| v3 pass | about 1.4 s |
| Shot | about 1.56 s |

- Time from the cut to the tap: 0.9 s, 0.9 s, 1.0 s, 1.07 s and 1.2 s.

### Inferences
- **Inference:** where the ball is tapped sets the height of the kick. Taps below centre gave lofted balls (the long pass and the rising shot). The two upper or side taps cannot be shown to be ground passes at this camera height.
- **Inference:** the percentage is drag length, i.e. power. 100% was used for the long lofted switch and for the shot, and 31–34% for a short throw.
- **Inference:** the dotted cone is an aim-angle limit shown only at dead-ball or static situations (throw-in, free kick, drills). It may relate to the "Aiming Line" booster, but no booster was active in this match.
- **Inference:** pass, throw-in and shot use the same arrow-then-tap control. They differ only in context: the close-up shows the goal and keeper for a shot, and a teammate for a pass. No separate pass or shoot buttons were seen.

### Gaps
- Not shown:
  - Crosses.
  - Headers or volleys in a match.
  - A tap to the far side or top of the ball followed by a clearly readable trajectory.
- No curve or spin effect can be confirmed from the footage.
- Whether releasing the finger, or a timer, ends the aim step is not visible: no touch indicator was recorded.
- Small circled "P"-like icons sometimes appear at the screen edges during play ([v2 @ 7.0–9.75 s][v2]; [v3 @ 7.4–7.9 s, 13.275–14.275 s][v3]). Their meaning (possibly off-screen player markers) is unknown.

## 3. Camera

### Takeaway
- Open play uses an elevated three-quarter "broadcast-from-behind" camera. The team attacks up the portrait screen with the goal in the upper part.
- The camera follows the ball, panning and zooming smoothly, and swings or rotates as the carrier dribbles. It stays in the same view while the player aims.
- Each kick cuts to a separate ground-level close-up, then cuts straight back.
- Celebrations use hard cuts to close, low, cinematic angles.
- In the screenshots, penalties, free kicks and corners use a fixed camera behind the taker.

### Cited Findings
**Wide set-up for the throw-in** — [v1 @ 15.0 s][v1]; [v2 @ 0–4.5 s][v2]
- A high, elevated view facing diagonally across the pitch toward the goal at top-left. The touchline is near the bottom-left, with a dark track and a steward or coach figure at the bottom.

**Following the ball**
- After the throw, the camera follows the receiver and pans and zooms toward the goal — [v2 @ 5.0–6.0 s][v2].
- By [v2 @ 6.5 s][v2] it is closer and more top-down on the midfield group.

**Long ball**
- The camera pans up and right with the ball, bringing the stands and "GOAL" and "CHAMPION" banners into view — [v3 @ 2.5–4.3 s][v3].

**Rotation while dribbling** — [v3 @ 5.65–6.9 s][v3]
- The view rotates quickly around the carrier. The goal swings into view at top-left/top-centre (5.9–6.3 s), then the camera settles back to a diagonal angle facing the goal at the upper right.

**Approach to the shot** — [v3 @ 12.0–14.3 s][v3]
- The camera moves to a lower, closer angle behind and to the side of #13, with the goal, keeper, photographers and a pigeon on the touchline visible.

**Close-ups**
- They are hard cuts. They are listed in section 2.

**Celebration camera** — [v4 @ 2.875–8.0 s][v4]
- Front-on shots at player height.
- A bloom-heavy slow-motion shot (5.0–6.9 s).
- A tilted (Dutch-angle) wide shot at 6.9 s.
- An end-on close shot (7.0–8.0 s).

**Set pieces in the screenshots**
- Penalty: centred behind the taker, elevated, looking straight down the pitch at the goal and keeper — [pen].
- Free kick: elevated behind and slightly to the side of the taker, with the wall and goal ahead — [fk].
- Corner: behind the corner taker at the flag, looking diagonally along the goal line into the box — [corner].

### Inferences
- **Inference:** the open-play camera is anchored to the ball or carrier rather than fixed to the pitch. It keeps the attacking goal toward the top of the screen and reorients as the play moves.

### Gaps
- No replay was seen, so replay angles are unknown.
- No camera behaviour for a missed shot or a keeper save was seen.

## 4. Players: numbers, off-ball movement, freezing, carrier, defenders, keeper, skill moves, labels

### Takeaway
- Several players per side are visible (5–7 outfield on screen at once, plus keepers). Teammates do drift and make runs. Defenders mark tightly and slide-tackle.
- While the player aims, the play appears paused or close to frozen.
- Between decisions, the carrier dribbles automatically at a jog for about 2.5–3.5 s.
- Receptions are graded with floating cyan-white words: "Nice!", "Slick!", "Good!".
- One player wears an animated star or lightning-bolt icon over his head.

### Cited Findings
**Players on screen**
- At [v3 @ 10.4 s][v3] about 5 yellow players (#15, #13, #21, #6 and one more) and 5–6 reds (#17, #4, #14, #18 and others) are visible in the attacking half.
- The keeper (grey kit) is visible in front of the goal at [v3 @ 6.0, 12.5–17 s][v3].

**Aiming looks paused**
- During [v2 @ 9.125–9.75 s][v2], defenders and teammates around #6 hold nearly identical positions while the % rises from 79 to 82.
- During [v3 @ 13.9–14.275 s][v3], #13 and his marker #17 are static.

**Play resumes after the close-up**
- Play restarts and the kick happens a moment later:
  - About 0.5 s after the cut back: [v2 @ 11.1 → 11.525 s][v2] (yellow glow at the foot), [v3 @ 15.9 → 16.525 s][v3].
  - About 0.7 s after: [v3 @ 9.34 → 10.025 s][v3].

**Auto-dribble**
- #15 collected the long ball at [v3 @ 3.65 s][v3] and jogged with it, ball at his feet, until the ring appeared at 7.15 s (about 3.5 s).
- #13 received at [v3 @ 10.9 s][v3], moved toward goal shoulder to shoulder with #17, and got the ring at 13.275 s (about 2.4 s).
- The pace is a steady jog, not a sprint.

**Off-ball runs**
- The star-marked teammate stands high and wide at the corner of the box ([v2 @ 6.5–8.5 s][v2]; [v3 @ 0.0–2.0 s][v3]) and is the target of the 100% long pass.
- After passing, #15 keeps running forward ([v3 @ 10.4–12.0 s][v3]).
- Teammates such as #6 and #21 trail behind the play.

**Defenders**
- A red player presses and closes the receiver after the throw-in ([v2 @ 4.75–5.875 s][v2]).
- #18 slide-tackles at #15 as he passes and ends up on the ground ([v3 @ 9.775–10.4 s][v3]).
- #17 marks #13 tightly, body to body, through the shot. He is knocked down as #13 strikes ([v3 @ 16.525–17.0 s][v3]; [v4 @ 0.0–0.5 s][v4]).

**Keeper**
- Stands near the line, shuffles, then dives sideways and upward as the shot goes in. He is beaten into the top of the net ([v4 @ 0.375–0.75 s][v4]).

**Reception labels** — floating cyan text with a white outline above the receiver, fading in about 0.9 s:
- "Nice!" (throw-in reception) — [v2 @ 4.875–5.75 s][v2]
- "Slick!" (long-ball control) — [v3 @ 3.775–4.65 s][v3]
- "Good!" (#13's reception) — [v3 @ 10.775–11.65 s][v3]

**Skill moves**
- No distinct skill move (stepover, flick) is clearly readable at this camera height.
- The "Slick!" reception at [v3 @ 3.65–4.0 s][v3] is a running first touch out of the air.

**Star and lightning-bolt icon**
- A small yellow star, alternating with a yellow lightning bolt, floats over one yellow player ([v2 @ 6.5 s][v2]; [v3 @ 0.0–6.9 s, 9.4–11.9 s][v3]). It stays on the same player (#15) as he receives, dribbles, passes and runs on.

### Inferences
- **Inference:** the star or bolt marks the user's own career player (the "star"). The ball moves between AI teammates, and the user aims every pass or shot by whoever has the ball.
- **Inference:** the grade words ("Nice!" / "Good!" / "Slick!") probably rate the pass or first-touch quality, i.e. how accurate the tap was. Their order of quality cannot be confirmed from the footage.
- **Inference:** defenders "challenge" the carrier during the resume window after the close-up. A tackle arriving at the same time as the kick (v3 @ 10.0 s) did not stop the pass.

### Gaps
- The exact number of players per side was not counted, because the camera never shows the whole pitch.
- Whether the game is fully frozen or running in heavy slow motion while aiming is not certain.
- Not seen: a dispossession, a foul, offside or an opponent attack.

## 5. Animation and feel

### Takeaway
- The characters are blocky, low-poly and voxel-style (box heads), with a short-stepping, bouncy jog.
- Kicks show a bright yellow glow or sparkle burst at the foot.
- Balls in flight leave a faint white trail, and lofted balls show a clearly detached ground shadow.
- Tackled defenders flop to the ground.
- Celebrations are exaggerated: jumps, spins and arms spread.

### Cited Findings
- **Kick flash:** a yellow sparkle or glow at the kicking foot — [v2 @ 11.525–11.65 s][v2]; [v3 @ 2.525–2.65 s, 10.025–10.15 s, 16.525 s][v3]; [v4 @ 0.0–0.125 s][v4].
- **Ball trail:** a faint white or translucent streak along the ball's path — [v2 @ 12.0–12.275 s][v2]; [v3 @ 2.65–3.65 s, 10.4–10.9 s][v3]; [v4 @ 0.25–0.75 s][v4].
- **Flight time:**
  - Long lofted pass: about 1.1 s, struck at [v3 @ 2.525 s][v3] and controlled at about 3.65 s.
  - Shot: about 0.75 s to the net (v3 16.525 → v4 0.75).
  - Throw-in: about 0.45 s ([v2 @ 4.3–4.75 s][v2]).
- **Throw-in animation:** the ball is held over the head with both arms (v2 @ 4.0–4.25 s), then thrown.
- **Kick-off idle:** the player's foot rests on top of the ball with small idle movements ([v1 @ 12.9–14.9 s][v1]).
- **Knock-downs:** #18 and #17 slide or fall flat ([v3 @ 10.0–10.4 s, 16.65–17.0 s][v3]). The scorer's opponents are still lying down during the celebration ([v4 @ 1.5–2.75 s][v4]).
- **Stadium dressing:**
  - Stands are packed with blocky fans waving flags.
  - Boards read "MINI SOCCER STAR", "CHAMPION", "GOAL!" and "MINI SOCCER 2027".
  - Photographers sit behind the goal, and pigeons stand on the touchline.
  - The penalty screenshot also shows a "TOUCH2GOAL SOCCER GAMES" board — [pen].

### Inferences
- **Inference:** the feel is arcade, built from short punchy beats: about 1.3 s close-up, then the kick and the ball flight, then about 1 s for a grade word. Effects (glow, trails, board flash) carry the impact rather than realism.

### Gaps
- No audio was analysed.
- The running-cadence frame rate was not measured precisely beyond "short quick steps at a jog".

## 6. Training drills and set-piece camera (screenshots)

### Takeaway
- The drills take place on a simple training ground with three blue hexagon attempt or score markers at the top. The first is ticked green after a success.
- The finishing drill aims a 66% arrow at a goal with a keeper.
- The passing drill aims a 100% arrow through a two-cone gate toward a rebounder board, with the dotted cone guide visible.
- The set-piece screenshots show fixed behind-the-taker cameras. Each has a yellow ring around the ball (penalty, corner) or the aim arrow and dotted cone over a defensive wall (free kick).

### Cited Findings
**Finishing drill** — [drillA]
- Training pitch with a chain-link fence, bench, low-poly trees and a road with a blue car behind.
- A small goal with a grey-kitted keeper. The taker wears red and white, seen from behind and above, with the ball at head height in front of him.
- A yellow arrow labelled "66%" points toward the right side of the goal.
- A penalty-spot disc is on the grass.
- Three blue hexagons at the top; the first has a green check.

**Passing drill** — [drillB]
- Two orange-and-white cones form a gate ahead of the passer.
- A green-striped rebounder board stands in the centre circle. Red mannequins (one standing, one lying down) are at the far fence.
- A yellow arrow labelled "100%" points straight through the gate. Dotted yellow-green lines fan out from the ball in a V.
- A second red player waits to the left.
- Three empty blue hexagons at the top.

**Penalty** — [pen]
- The camera is behind the taker, elevated, looking straight up the pitch. The keeper crouches on the line.
- The ball sits on the spot inside a yellow ring, with a small yellow arrow stub.

**Free kick** — [fk]
- A six-man wall stands in front of the box, with the keeper in goal. The taker (blue kit) has a yellow arrow with a star icon at its base.
- Dotted lines fan out past both ends of the wall. A teammate stands to the left.

**Corner** — [corner]
- The ball is at the corner arc inside a yellow ring, with the taker behind it.
- Attackers and defenders are grouped in the box. The camera looks diagonally along the goal line.

### Inferences
- **Inference:** the hexagons work the same way in drills and matches: three attempts or chances, and a green check for each success. Matches use gold hexagons, drills blue.
- **Inference:** set pieces use the same ring → arrow → close-up tap control as open play.

### Gaps
- The drills' scoring rules are unknown: for example, whether the rebounder must be hit through the gate, and whether stars are awarded.
- The set-piece screenshots are stills, so nothing about their timing or tap close-ups is known.
- The screenshots show different kits and teams, so they may come from other matches or versions of the game.

## 7. Timing summary (measured)

### Takeaway
- One fully attacked chance took about 33 s of footage across v2–v4 for 5 decisions. In the footage that was measured, the gaps between kicks ranged from about 2.5 s to 7 s.
- Each decision costs roughly:
  - 0.1–2.7 s of aiming
  - 1.25–1.55 s of close-up
  - 0.5–0.7 s of resume before the kick
  - about 0.5–1.1 s of ball flight
  - 2.5–3.5 s of auto-dribble until the next ring
- The goal-to-continue sequence is about 8 s.

### Cited Findings

| Phase | Measured |
|---|---|
| Home → fixture screen | 1.5–2.0 s, cross-fade — [v1][v1] |
| Booster pop-up open | about 3.4 s (user-paced) — [v1 @ 3.48–6.92 s][v1] |
| Kick-off press → walk-out | about 0.8 s — [v1 @ 9.0–9.84 s][v1] |
| Walk-out | about 3.0 s — [v1 @ 9.84–12.88 s][v1] |
| Kick-off vignette | about 2.0 s — [v1 @ 12.9–14.9 s][v1] |
| Throw-in aim (on screen at segment start) | ≥ 2.7 s — [v2 @ 0–2.72 s][v2] |
| Ring → arrow | 0.1 s (v2 #6), 0.5 s (v3 #15), 0.6 s (v3 #13), user-paced — [v2][v2]; [v3][v3] |
| Close-up length | 1.24 / 1.25 / 1.35 / 1.40 / 1.56 s — section 2 |
| Close-up cut → kick | 0.3 (throw) / 0.45 / 0.5 / 0.7 / 0.6 s |
| Reception → next ring | about 3.5 s (#15), about 2.4 s (#13) — [v3][v3] |
| Grade word on screen | about 0.9 s each — section 4 |
| Shot → ball in net | about 0.75 s — [v3 @ 16.525 s][v3] → [v4 @ 0.75 s][v4] |
| Net → objectives panel | 0.125 s; panel large 0.25 s, shrinks at about 1.25 s, hexagon ticks at 1.75 s — [v4][v4] |
| Net → celebration close-ups | about 2.1 s; celebration about 5.3 s (2.875–8.15 s, including 1.45 s of iOS Control Center) — [v4][v4] |
| Net → share/save/">" buttons | about 7.6 s (8.3 s) — [v4][v4] |

### Inferences
- **Inference:** a typical chance with 4–5 touches lasts about 25–35 s, with about 1.3 s of close-up per touch. Taps are effectively forced every 3–6 s.

### Gaps
- Not measured:
  - How long the aim step can last before a timeout, if any.
  - The time for chance 2.
  - The full-time result screen.
