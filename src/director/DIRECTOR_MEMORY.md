# DIRECTOR_MEMORY.md

Shared notebook for any AI assistant working on **Project Hoppers** cutscenes and Director Mode.
Read this file at the start of any task touching cutscenes, characters, or Director Mode, and update it at the end.

## Architecture & Removal Switch
- **Single Switch**: `src/director/config.ts` exports `DIRECTOR_MODE_ENABLED`. Setting it to `false` disables all Director Mode toggles (`F2` key + Title screen secret multi-tap), overlays, free camera controls, and live overrides while keeping normal gameplay and `act1_scene1_drop.scene.json` intact.
- **Directory Boundary**: All Director Mode pose/timeline/UI logic, schemas, pose presets, and plain-text scenes live inside `src/director/`.
- **Runtime World & Visual Rules**:
  - PS2 flat-shaded look, **zero Bayer dithering**, gameplay vertical FOV locked to **`60`** (`settings.fov`), crisp CSS without `backdrop-blur` over WebGL.
  - Title Screen and Main Menu render directly in the real game San Heredio world (`MENU_ROOFTOP_ORIGIN = { x: -34, y: 24, z: 24 }`) through `MotionBlurCompositor` (no separate mini-scene).

## Scene Registry (`src/director/scenes/`)
- `act1_scene1_drop.scene.json` (`act1_scene1_drop`): **Act 1: The Drop** (`79.5s`). Helicopter cabin infiltration (`0s–38.6s`), doorway ejection & ragdoll drop onto `+15m` cistern deck (`39.45s–53.0s`), helicopter climb-out, and Elias wakeup.
- `title.scene.json` (`title`): **Title Screen · San Heredio Rooftop** (`MENU_ROOFTOP_ORIGIN`, dusk `17.75h`, warm key + cool blue rim, wide elevated framing with Elias in `rooftop_confident` on the right third + `breathing` overlay & subtle `cameraDrift`).
- `main-menu.scene.json` (`main-menu`): **Main Menu · San Heredio Rooftop** (slightly closer mid-shot with Elias cleanly on the right side clear of left-aligned menu typography, dusk lighting & dust motes).

## Pose Library (`src/director/poses/`)
- `a_pose.pose.json` (`A-Pose`): Neutral clean reference A-pose.
- `idle_relaxed.pose.json` (`Idle`): Natural relaxed stance with breathing/shift.
- `walk_stride.pose.json` (`Walk`): Mid-stride weight transfer pose.
- `rooftop_confident.pose.json` (`Rooftop`): Signature Elias San Heredio rooftop look (head tracking camera, subtle asymmetric stance, relaxed finger curl).

## Characters & 60-Bone Elias Rig (`src/game/eliasModel.ts`, `src/game/characterRig.ts`)
- `elias`: Unified 60-bone Elias Vega model (`isElias60: true`, red skull-print t-shirt, dark indigo jeans, leather boots, stylized swept dark hair, `ELIAS_60_BONE_NAMES` including clavicle/arm/forearm/hand + 15 finger phalanges per hand + thigh/shin/foot/toe + `eye_l` / `eye_r`). Currently backed by the procedural 60-bone PS2 model (`ELIAS_EMBEDDED_GLB_BASE64 = null`) with drop-in `loadEliasModel()` GLB hydration support.
- `escort`: Warden / Tally (21-bone standard tactical slate rig).
- `pilot`: Ghost One UH-44 pilot (21-bone standard flight suit).
- `runner`: Sector Runner (21-bone standard grey/amber jacket).

## Animation Clips (`src/director/clips/*.clip.json`, `CHARACTER_CLIP_NAMES` in `src/game/characterClips.ts`)
34 editable keyframe `.clip.json` files loaded dynamically through `src/director/clipLibrary.ts` (`localStorage` overrides + live rig reload via Director Mode `Clips` button / `ClipEditorModal.tsx`) and mapped seamlessly onto Elias's 60-bone rig (`resolveRigBone`):
`idle`, `walk`, `run`, `sprint`, `skidStop`, `crouchIdle`, `crouchWalk`, `jump`, `jumpShort`, `fall`, `land`, `landHard`, `roll`, `diveRoll`, `vault`, `speedVault`, `lazyVault`, `kongVault`, `mantle`, `mantleSlow`, `balanceCrouch`, `hang`, `ledgeCatch`, `braceHang`, `ledgeHop`, `dropToHang`, `shimmy`, `pipeClimb`, `ladderClimb`, `ladderSlide`, `fenceClimb`, `collapsed`, `getUp`, `deadSplat`.

## Status & Progress Log
- **Phases 1–6 (Complete & Verified)**: Scene JSON format (`act1_scene1_drop`), mobile timeline sheet, Free Cam, all 8 tracks, sound cues, Take Recorder (`Rec`), AI notes & JSON import/export.
- **Pose Editor & Real-World Menu Update (Complete)**:
  - Unified 60-bone Elias rig (`src/game/eliasModel.ts`, `src/game/characterRig.ts`, `src/game/humanoidRig.ts`) across Title Screen, Main Menu, Act 1 cutscene, Director actors, and gameplay.
  - Real-world `title.scene.json` and `main-menu.scene.json` built on San Heredio Rooftop Overlook (`MENU_ROOFTOP_ORIGIN` in `worldBuilder.ts`) with custom `sunLight`, `rimLight`, `hemiLight`, PostFX, and smooth 1.15s Title -> Menu camera glide in `GameCanvas.tsx`.
  - Blender-style mobile-first Pose Editor (`SkeletonOverlay.tsx`), 2-bone IK solver (`ikSolver.ts`), Pose Library (`src/director/poses/*.pose.json`), Scene Switcher, Layout Guides, Look/Lighting/PostFX tab, Still PNG & 360° WebM Turntable capture, and live `Clips` Keyframe Editor (`ClipEditorModal.tsx`).
- **Skinned 60-Bone Binding, Breathing & Act 1 Cabin Fixes (Complete & Verified)**:
  - Zero fallback root weights in `mergeSkinnedParts`, zero scale-based chest breathing meltdown, bone-rest reset before clip evaluation, and sealed Act 1 helicopter cabin doorway.
- **Parkour Animations + Mechanics (Complete & Verified)**:
  - **Editable 34-Clip Library**: Converted all clips to `src/director/clips/*.clip.json`, wired `getClipDataMap(true)` live overrides and `world.reloadCharacterClips()`, plus `Clips` modal editor in Director Mode.
  - **Locomotion, Jump & Land Upgrades**: `sprint` 0.8s acceleration burst + turn lean/bank, auto-cancelling `skidStop`, `run` vs `short` jump selection, `light` (`0.2s`, speed kept) vs `hard` (`0.5s`, crouch compression + dampened exit) landings, preserving `1.6m / 3.1m / 4.5m` drop rules.
  - **`diveRoll` & Upgraded `roll`**: Forward sprint dive over open ground and low hurdles (`diveClearBoxId`), 360° pitch/arm reach, and `~70%` exit speed retention.
  - **Vault Subtypes + Surface IK**: Automatic/contextual `speedVault` (`0.55s`), `lazyVault` (`0.70s` cross-arm), and `kongVault` (`0.70s` double-palm push + buffered `diveRoll` chain) with real obstacle surface hand IK targets (`vaultHandTarget`).
  - **Ledge Catch, Brace Hang & Shimmy**: `ledgeCatch` (`0.15s`) -> wall-braced `braceHang` vs open-air free `hanging` (higher stamina drain) + `0.75 m/s` `shimmy` with foot/knee brace IK and `playBraceScrape()`.
  - **Ledge Hop & Drop To Hang**: `ledgeHop` (`0.15s` windup + sideways/upward reach within `2.55m`/`1.22m`, falling back to `ledgeJump` out of range) and `dropToHang` from top edges (`crouchJustPressed`).
  - **Mantle Speed Split, Top Balance & No Wall Pop**: `mantle` fast (`0.7s` from running catch) vs `mantleSlow` (`1.15s` from hang with mid-pull effort pause) -> `0.3s` top/precision `balanceCrouch`; `WALL_POP_ENABLED = false` stays off (no wall running, leaps, or kicks).
- **Fix Pack (Items 1–5 Complete & Verified)**:
  - **Item 1 — Helicopter Alignment (`src/game/ps2HelicopterModel.ts`, `src/game/openingCutscene.ts`)**: `ps2-helicopter.glb` attaches at uniform scale `1.0`, offset `0`; `HELI_ANCHORS` (`nose`, `chinSearchlight`, `doorOpening`, `bellyFill`, `tail`, `portNav`, `starboardNav`, `tailStrobe`, `cabinBounds`) compute dynamically from the GLB `Box3`. Chin searchlight + beam cone point forward-down; port red, starboard green, and tail white strobe track hull transforms; sliding starboard door aligns cleanly onto hull track.
  - **Item 2 — Elias Tied + Sacked + Struggling (`src/game/openingCutscene.ts`, `src/game/characterRig.ts`)**: Burlap sack mesh attaches directly to Elias's `head` bone (`head`-parented, zero world-space detachment) across cabin, doorway, and drop shots until knocked off on landing (`t >= 54.05s`). Wrists are restrained behind the lower back with a zip-tie prop; layered periodic struggle bursts, exhaustion slumps, hit stuns, and doorway peak panic drive real rig motion.
  - **Item 3 — Escorts & Blockbuster Action (`src/game/openingCutscene.ts`, `src/game/directorActors.ts`)**: Armed escorts (`escortL`, `escortR`) actively brace and grip Elias via IK, perform timed shove/strike beats, haul him to the open starboard threshold, and shove him out with slipstream wind streaks and dramatic tumble + shoulder-first cistern deck impact.
  - **Item 4 — Reference-Guided Main Menu & Title Screen (`src/director/scenes/main-menu.scene.json`, `title.scene.json`, `src/game/skyAtmosphere.ts`, `src/game/worldBuilder.ts`, `src/components/GameCanvas.tsx`)**: Warm golden-amber sunrise/dusk San Heredio atmosphere (`timeOfDay: 6.24`), distant sandstone ruined towers + animated golden smoke strictly outside playable courtyard bounds, foreground spalled parapet & rebar framing, Elias over-the-shoulder rooftop look (`FOV 50` desktop, responsive portrait narrow-screen adjustment, `0` Bayer dithering, gameplay FOV `60`).
  - **Item 5 — Real Audio SFX Loops & Director Integration (`public/audio/`, `src/game/cutsceneAudioLogic.ts`, `src/game/openingCutscene.ts`, `src/director/directorAudio.ts`, `src/components/GameCanvas.tsx`)**:
    - Generated normalized 44.1 kHz MP3 assets under `public/audio/` (relative `./audio/*` fetch paths matching Vite `base: './'`) from the user-supplied helicopter and extended police radio recordings in `public/assets/aistudio/`: `helicopter_loop.mp3` (20s seamless crossfaded loop) and discrete sliced chatter clips `radio_clip_01.mp3` through `radio_clip_06.mp3`.
    - `RotorAudioEngine` and `DirectorAudioBank` preload/decode the shared audio cache, drive cabin/door-open lowpass (`360 Hz -> 2510 Hz`), distance fade, slow-motion rate shift, non-repeating sliced radio clip playback (both on `radio_squelch` cues/auditions and sparse ambient cabin gaps), and automatic rotor/radio ducking under active subtitles.
- **Main Menu Framing, Act 1 Title Card & Cabin Escort/Slap Polish (Complete & Verified)**:
  - **Main Menu Cache & OTS Framing (`src/director/config.ts`, `src/director/scenes/main-menu.scene.json`, `src/director/components/DirectorOverlay.tsx`, `src/game/worldBuilder.ts`)**: Bumped `DIRECTOR_AUTOSAVE_STORAGE_KEY` to `'project_hoppers_director_autosave_v2'` to invalidate stale mobile browser caches; pulled `menu_cam_hero` (and Preset 1 `'hero'`) back to `(-32.56, 25.38, 21.92, yaw: -0.27, pitch: -0.02, fov: 50)` for a clean waist-up rear 3/4 over-the-shoulder look beside the parapet facing the warmed San Heredio skyline; kept `rooftop_confident.pose.json` `headLookAt.target: "camera"` for `ikSolver.test.ts` parity.
  - **Act 1 Title Card (`src/director/scenes/act1_scene1_drop.scene.json`, `src/components/CutsceneOverlay.tsx`, `src/director/components/DirectorOverlay.tsx`)**: Removed `"GREY VEIL SECTOR · 2048"` (`subtitle: ""`), updated eyebrow to `"ACT 1"`, and widened `"THE DROP"` (`clamp(2.6rem,9.5vw,6.25rem)`, wide letter-spacing).
  - **NBI Escorts & Visible Slap (`src/game/openingCutscene.ts`, `src/director/scenes/act1_scene1_drop.scene.json`, `src/components/GameCanvas.tsx`)**: Fixed unclamped `smoothstep01` (clamped with `clamp01(t)` so `wardenSpeak`, `slapWindup`, `slapSnap`, `slapSwing`, and `rifleWindup` stay in `[0, 1]` instead of blowing up rotation angles on `guardL` Warden), tucked `rifleGroup` cleanly against the chest vest, tightened Elias's recoil, reframed `shot_cabin_shove` (`px: -0.22, py: 0.18, pz: -1.48`), tuned Tally's (`guardR`) open-hand slap reach onto Elias's sacked head, and added `lastSentCutsceneT` scrub sync in `GameCanvas.tsx`.

