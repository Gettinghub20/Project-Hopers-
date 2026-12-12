# BLEAK ASCENT — Master Prompt for the AI Developer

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

Key source files: `game/physics.ts` (movement, landing, roll, splat), `game/postProcess.ts` (PS2 filter), `game/settings.ts`, `game/cinematic.ts` (scene director), `game/cineProps.ts` (helicopter, escorts, props), `components/GameCanvas.tsx` (main loop), `components/CinematicOverlay.tsx` (fade, letterbox, subtitles, Skip), `App.tsx`.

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

## Task 2 — Act 1, Scene 1 "The Drop" (exactly as in the novel)
Current director is `cinematic.ts` (keyframes for camera, fade, letterbox, subtitles; helicopter flight; rotor audio synthesized with WebAudio). Skip button must remain. Order of the scene (about 62 s):
1. Title card over black: ACT ONE — THE DROP. Rotor heard through the sack.
2. **Inside the cabin:** Elias, sack on his head, sits between **two escorts** (my novel says "they"; two men). Subtitles: "The first thing Elias Vega knew was darkness and the smell of canvas." Elias: "You have the wrong person." Escort: "Shut up."
3. Close-up on the sack: "The second thing was that the helicopter was descending." Rotor pitch drops.
4. **Outside:** helicopter approaches low through fog (I love this shot — keep it), flares, turns, hovers at ankle height over rubble. Searchlight on the ground.
5. **Inside:** the door slides open, daylight in, escorts grab the back of his jacket as he ducks through the frame.
6. **Outside:** Elias (the real player body, sack on head) steps onto rubble, stumbles, catches himself on a broken wall, says "Wait —". The backpack hits the ground beside him. Helicopter rises, banks, fades into fog until there is only wind and a low continuous sound, "more felt than heard".
7. First person: sack pulled off, slow pan over the fogged city, then look down over the edge.
- **Novel fix still needed:** he is dropped on a **concrete platform fifteen meters above a street** lit by streetlamps that shouldn't be on. Build that platform and edge in the level so the look-down matches. Elias's spawn is currently ground level.
- Movement and look are locked during cinematics. The HUD and touch buttons are hidden. Control returns smoothly at the end.

## Task 3 — Film direction toolkit (Call of Duty campaign style)
Turn `cinematic.ts` into a reusable director so I can direct more scenes: shot list with camera position/target/FOV, cuts, camera shake, slow-mo, letterbox, subtitles with speaker names, fade, audio cues, and time-of-day / weather keyframes. Scenes defined as data, not hard-coded. Allow scenes to be skipped and replayed. Show me the structure before building.

## Task 4 — Weather and time cycle
- **Realistic volumetric clouds** (3D-noise raymarched or layered volumetric approach), lit by the sun, with thick/thin density and edge light.
- Cloud behavior comes from a **density function** that can be sampled at any world position. Later, a **plane** flying through a cloud uses it for fog, dimming, turbulence, camera shake, and water on the glass. We have no plane yet; design for it.
- Time-of-day cycle and rain intensity already exist in my settings. Make them **keyframeable** from the cinematic director (e.g. "sunset at 0:35, storm at 0:50").
- Quality tiers (Low / Medium / High) so phones run well. Low render scale helps performance.

## Task 5 — Order of work
1. Confirm you can read the files and give me your plan.
2. Replace blocky placeholder models with improved low-poly PS2 models.
3. Build the 15 m platform and fix the Act 1 timing against the real level.
4. Refactor cinematic.ts into the reusable director.
5. Realistic clouds, time and weather keyframes.
6. Plane interaction later, when we add the plane.
Ask me one question at a time if you need a decision.
