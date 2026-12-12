# PROJECT HOPPERS (working name: Bleak Ascent) — Master Prompt for the AI Developer

I'm Jefft, creator of FAZZBUNNY Entertainment™. Bleak Ascent is my first-person horror parkour game (React + Three.js + Vite + TypeScript). It also acts as the interactive layer for my story campaign, **Grey Veil** (novel attached). I want it to play like a **Call of Duty campaign film** with a PS2-era look.

## RULE 0 — PLAN FIRST, THEN WAIT
1. **Before you change anything**, reply with a numbered plan: what you will change, which files, in what order, and what could break.
2. **Wait for my approval.** Then work in small steps, one task at a time, and tell me what you changed after each step.
3. If you **cannot open or read** any file I attached (the source zip, the HTML, the novel), **say so plainly** and tell me what you need (paste the file, a smaller piece, or a different format). Never guess at file contents or invent files you haven't seen.
4. Don't rewrite whole files when a small edit will do. Keep everything working: `npx tsx --test src/game/physics.test.ts` must still pass (9 tests).

## Files you're getting
- **Source zip (`src` folder)** — the editable project. This is the real thing to work on.
- **`bleak-ascent.html`** — a built, minified, single-file playable copy for testing and reference. Do **not** edit this; edit the source.
- **The Grey Veil novel (HTML)** — the story reference for all cinematics.

Key source files (updated v5): `game/sceneBuilder.ts` (body and arm animation, `armIK` helper), `components/TitleScreen.tsx` (title screen), `game/physics.ts` (movement, landing, roll, splat), `game/postProcess.ts` (PS2 filter), `game/settings.ts`, `game/cinematic.ts` (scene director), `game/cineProps.ts` (helicopter, escorts, props), `components/GameCanvas.tsx` (main loop), `components/CinematicOverlay.tsx` (fade, letterbox, subtitles, Skip), `App.tsx`.

## Visual direction (important — two different looks)
- **Models: low-poly PS2-style triangles.** I want you to **improve the blocky placeholder models with your own 3D models** (helicopter, two escorts, Elias, backpack, sack, ruins/props). Low triangle counts, hard edges, small textures, vertex color. Make them read as real objects (proper rotor hub, skids, doors, tactical gear), not boxes.
- **Dithering: REMOVED. Do not bring it back.** I hate it. Keep only the flat color limit unless I ask to remove it.
- **Keep the PS2 filter as a layer on top**, with a master control (Off / Light / Full) so cinematic scenes can go clean when I want. Low render scale, vertex jitter, vignette and motion blur stay adjustable.
- **Clouds and sky: realistic, not low-poly.** Soft volumetric clouds that look like GTA-style weather, rendered before the PS2 filter. See the weather section.

## Task 1 — Roll and landing rules (already implemented; do not break)
Constants in `physics.ts`: `SPLAT_DROP_HEIGHT = 1.6`, `DEAD_SPLAT_DROP_HEIGHT = 3.1`, `ROLL_MAX_DROP_HEIGHT = 4.5`.
- Drop under 1.6 m: normal landing. You can't roll on flat ground.
- 1.6–3.1 m, no roll tap: injured, player must tap to get up.
- 3.1 m and above, no roll tap: dead splat.
- Tap roll within 0.24 s before landing and drop ≤ 4.5 m: roll, no damage.
- Drop above 4.5 m: dead splat **even if rolled**.
- Optional: hide the roll prompt above 4.5 m, or keep it as a warning (ask me).


## Task 1b — Parkour animation fixes (already done in v5; keep them, and improve if you can)
- **Mantle / hang:** the hands were about 10 cm short of the ledge and never touched it. Body now hangs closer (`HANG_STANDOFF = 0.36`) and arm angles come from a two-link IK helper (`armIK`) so the palms land on the ledge top. During the mantle the hands stay planted on the ledge while the body rises, then release near the top.
- **Shimmy:** was 2.65 m/s (a sprint). Now `SHIMMY_SPEED = 0.75` for a realistic hand-over-hand pace.
- **Vault:** duration is now 0.44–0.52 s, body lifts higher so the hips clear the 1.12 m obstacle, and both hands plant on the obstacle top and push off. Better still: add a proper vault pose where the legs swing over to the side and a clean exit.
- Verify with a model of the real arm lengths (upper arm 0.22 m, shoulder to palm 0.308 m). If you change `HANG_STANDOFF` or the hang eye offset, recompute the hang arm angles.

## Task 1c — Title screen (already done in v5)
- Console-style title screen: big centered **PROJECT HOPPERS**, **TAP TO START** below it (pulsing), whole screen tappable.
- **Settings gear icon** at the top right edge (respects safe-area).
- Tiny centered footer at the bottom: **Copyright © FAZZBUNNY ENTERTAINMENT all rights reserved from the rightful owner**.
- The old description text, buttons and controls hint were removed on purpose. Keep the PS2 scanline overlay.

## Task 2 — Act 1, Scene 1 "The Drop" (exactly as in the novel)
Current director is `cinematic.ts` (keyframes for camera, fade, letterbox, subtitles; helicopter flight; rotor audio synthesized with WebAudio). Skip button must remain. Order of the scene (about 62 s):
1. Title card over black: ACT ONE — THE DROP. Rotor heard through the sack.
2. **Inside the cabin — rough, realistic, cruel:** Elias, sack on his head, shaking and breathing hard, sits between **two escorts** (the novel says "they"; two men). They treat him like a guilty man for things he never did. Subtitles: "The first thing Elias Vega knew was darkness and the smell of canvas." Elias: "You have the wrong person." Escort: "You know exactly what you did." Elias: "I haven't done anything!" Escort: "Shut up." (rifle butt to the ribs, he folds over) Elias: "Please —" Escort: "Shut up!" (shove to the head). Cabin shakes with each hit. Rotor pitch drops: "The helicopter was descending."
3. (see 2) Keep the hits readable: body slumps, head snaps, escorts lean in.
4. **Outside:** low flyby through fog, the helicopter keeps **its nose pointed in its direction of travel the whole time** (no sideways turning or spinning at landing), decelerates with a nose-up flare, and settles at ankle height over the rubble. Searchlight on the ground. Camera tracks it. I love this shot.
5. **Inside:** the door slides open, daylight in. The escorts **grab him and throw him out hard** — he is physically hurled through the door, not walked out.
6. **Outside:** he is thrown, hits the rubble, staggers, catches himself on a broken wall, says "Wait —". The backpack is thrown after him. The helicopter rises, banks, and fades into fog until there is only wind and a low continuous sound, "more felt than heard".
7. First person: sack pulled off, slow pan over the fogged city, then look down over the edge.
- **Novel fix still needed:** he is dropped on a **concrete platform fifteen meters above a street** lit by streetlamps that shouldn't be on. Build that platform and edge in the level so the look-down matches. Elias's spawn is currently ground level.
- Movement and look are locked during cinematics. The HUD and touch buttons are hidden. Control returns smoothly at the end.

## Task 3 — Film direction toolkit (Call of Duty campaign style)
Turn `cinematic.ts` into a reusable director so I can direct more scenes: shot list with camera position/target/FOV, cuts, camera shake, slow-mo, letterbox, subtitles with speaker names, fade, audio cues, and time-of-day / weather keyframes. Scenes defined as data, not hard-coded. Allow scenes to be skipped and replayed. Show me the structure before building.

## Task 4 — Weather: replace the old cloud and rain systems
- **Remove the old cloud system and the old rain system completely.** The new volumetric clouds become the **single source of truth** for all weather. No leftover old clouds or duplicate rain.
- **Clouds are realistic volumetric clouds** (3D-noise, raymarched or layered volumetric), lit by the sun, soft and thick/thin, rendered before the PS2 filter.
- **Weather grows out of the clouds, like real life:**
  - Clear: no clouds at all, just a sunny sky. Clouds must be able to **disappear completely**.
  - Fair weather: a few white clouds drift in the wind.
  - Build-up: clouds thicken and rise, color shifts from white to grey.
  - Rain: dense dark grey clouds produce rain (light, steady, or heavy depending on density).
  - Thunderstorm: very dense black clouds, heavy rain, wind gusts, lightning that flashes the sky and lights the clouds from inside, thunder arriving after the flash (delay by distance).
  - Then it clears again. Weather cycles on its own over time, and can also be forced by the cinematic director.
- **A living world with real physics:** wind moves clouds and rain direction, rain wets surfaces and makes puddles and ripples, fog and light dim with cloud cover, sound changes with weather. Rain only falls where there is cloud density above it.
- Expose a **density function** that can be sampled at any world position, so a **future plane** flying through a cloud gets fog, dimming, turbulence, camera shake and water on the glass.
- **Use the existing time-of-day cycle and weather settings as director tools:** make them keyframeable from the cinematic director (e.g. "sunset at 0:35, storm rolls in at 0:50, lightning on cue") for good cinematography.
- Quality tiers (Low / Medium / High) so phones run well.

## Keep the PS2 look
Keep **vertex jitter ON** (adjustable) and the low render scale, with the PS2 filter as a switchable layer. No dither. Models stay low-poly PS2 triangles.

## Test your own work
After every step: run `npx tsx --test src/game/physics.test.ts`, run a type check (`npx tsc --noEmit`) and a build, and tell me exactly what you tested and what you could not test (for example, if you can't run the game in a browser, say so). Don't claim something works if you haven't verified it.

## Task 5 — Order of work
1. Confirm you can read the files and give me your plan.
2. Replace blocky placeholder models with improved low-poly PS2 models.
3. Build the 15 m platform and fix the Act 1 timing against the real level.
4. Refactor cinematic.ts into the reusable director.
5. Realistic clouds, time and weather keyframes.
6. Plane interaction later, when we add the plane.
Ask me one question at a time if you need a decision.
