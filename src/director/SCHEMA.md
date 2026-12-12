# Director Scene Schema (`*.scene.json`, v1) & Pose Library (`*.pose.json`)

Plain-text JSON formats stored in `src/director/scenes/*.scene.json` and `src/director/poses/*.pose.json`. Read directly by the game's `CinematicDirector` (`src/game/openingCutscene.ts`), real-world Title/Main Menu runtime (`src/components/GameCanvas.tsx`), and Director Mode.

## Top-Level Scene Fields (`*.scene.json`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `schemaVersion` | `1` | Schema version identifier (`1`). |
| `id` | `string` | Unique scene identifier (matches filename `<id>.scene.json`, e.g. `act1_scene1_drop`, `title`, `main-menu`). |
| `title` | `string` | Human-readable scene title. |
| `sceneKind` | `'cutscene' \| 'title' \| 'menu'?` | Runtime role (`cutscene` default; `title` & `menu` drive real-world San Heredio Title/Menu screens). |
| `location` | `string?` | Optional human-readable location label (e.g. `"San Heredio Rooftop Overlook"`). |
| `note` | `string?` | Optional Director/AI note for the scene. Notes starting with `NEEDS:` are collected into `DIRECTOR_TODO.md`. |
| `duration` | `number` | Total scene length in seconds. |
| `baseFov` | `number` | Vertical FOV baseline (`60` default for gameplay; configurable `25..105` per scene/keyframe). |
| `cabinEndTime` | `number` | Time when opening cabin blackout/hood ends (`4.4` in Act 1, `0` for exterior-only). |
| `heliExitTime` | `number` | Time when helicopter climbs out / exterior shots hand back to first-person (`53.0` in Act 1, `0` for menus). |
| `sackOffTime` | `number` | Time when burlap hood comes off & first-person hands appear (`54.7` in Act 1, `0` for menus). |
| `hasHeli` | `boolean` | Whether the UH-44 helicopter prop & rotor audio are active. |
| `initialYaw` | `number?` | Optional starting yaw after drop. |
| `dropOrigin` | `{ x, y, z }` | Grounded world anchor for scene/Elias wakeup (e.g. `{ x: 2.65, y: 15.0, z: 12.5 }` or `MENU_ROOFTOP_ORIGIN` `(-34, 24, 24)`). |
| `packStart` | `{ x, y, z }` | Backpack drop origin in world coordinates. |
| `packEnd` | `{ x, y, z }` | Backpack resting position on the deck. |
| `packWindow` | `{ start, duration }` | Ballistic drop window for the backpack. |
| `ragdollDrop` | `object?` | Optional physics ragdoll drop specification (`startTime`, `endTime`, `config`). |
| `cameraDrift` | `{ enabled, amplitude, speed }?` | Subtle idle camera float overlay for living menus & handheld framing. |
| `lights` | `{ sunIntensity?, sunColor?, sunAzimuth?, sunElevation?, rimIntensity?, rimColor?, rimAzimuth?, hemiIntensity? }?` | Per-scene lighting rig override (`world.setSceneLightingOverride`). |
| `postFx` | `{ fogDensityMult?, exposure?, vignette?, ps2Filter?: 'full'\|'light'\|'off' }?` | Per-scene post-processing & atmosphere tuning. |
| `shots` | `LegacyShot[]` | Scripted camera shots (`start`, `end`, `px`, `py`, `pz`, `target`, ...). Used when `tracks.camera` is empty. |
| `lookKeys` | `number[][]` | `[t, yaw, pitch, roll, fovOffset, fade]` keyframes for first-person look/fade curve. |
| `heliKeys` | `number[][]` | `[t, x, y, z, yaw, roll, pitch]` flight path for UH-44 helicopter (`-Z` forward nose). |
| `timeScaleKeys` | `number[][]` | `[t, timeScale]` CoD-style slow-mo dilation curve. |
| `titleCards` | `TitleCard[]` | `{ start, end, eyebrow, title, subtitle }`. |
| `missionStamps` | `MissionStamp[]` | `{ start, end, header, lines: [string, string, string] }`. |
| `tracks` | `object` | Multi-track timeline tracks (detailed below). |

## `tracks` Object

- **`tracks.camera`**: Array of `DirectorCameraKeyframe`:
  `{ id, t, px, py, pz, yaw, pitch, roll, fov, easing: 'linear'|'easeIn'|'easeOut'|'easeInOut', shake, note? }`
  When non-empty, overrides `shots`/`lookKeys` camera transform cleanly with per-segment easing.
- **`tracks.subtitles`**: Array of `{ id, start, end, speaker, text, note? }`.
- **`tracks.timeOfDay`**: Array of `{ id, t, timeOfDay (0..24), note? }`.
- **`tracks.weather`**: Array of `{ id, t, cloudFullness (0..0.98), rainIntensity (0..1), lightning (0..1), note? }`.
- **`tracks.letterbox`**: Array of `{ id, t, value (0..1), note? }`. When empty, falls back to procedural cinematic bar fade-in/out.
- **`tracks.fade`**: Array of `{ id, t, value (0..1), note? }`. When empty, falls back to `lookKeys` / hood fade curve.
- **`tracks.soundCues`**: Array of `{ id, t, type: 'radio_squelch'|'cabin_hit'|'deck_impact'|'pack_thud'|'thunder', label?, note? }`.
- **`tracks.characterActions`**: Array of `DirectorCharacterAction`:
  `{ id, t, characterId, label, variant: 'elias'|'escort'|'pilot'|'runner', x, y, z, yaw, clip, visible, easing?: 'linear'|'easeIn'|'easeOut'|'easeInOut', pose?: Partial<Record<DirectorAnyBoneName, [rx, ry, rz]>>, fingerCurl?: { left: number, right: number }, headLookAt?: { target: 'none'|'camera'|'point', point?: [x,y,z], weight: number }, breathing?: { enabled: boolean, breathAmp: number, weightShiftAmp: number }, ik?: Partial<Record<'leftHand'|'rightHand'|'leftFoot'|'rightFoot', { enabled: boolean, target: [x,y,z], poleDir?: [x,y,z] }>>, note? }`.

## Pose Library Schema (`src/director/poses/*.pose.json`)

| Field | Type | Description |
| :--- | :--- | :--- |
| `schemaVersion` | `1` | Pose library schema version. |
| `id` | `string` | Unique pose slug (matches `<id>.pose.json`). |
| `name` | `string` | Display name in Pose Library. |
| `pose` | `Partial<Record<DirectorAnyBoneName, [rx, ry, rz]>>` | Additive Euler radians per bone (supports both 21 `STANDARD_BONE_NAMES` and 60-bone Elias `ELIAS_60_BONE_NAMES`). |
| `fingerCurl` | `{ left: number, right: number }?` | `0..1` curl across index/middle/ring/pinky/thumb chains. |
| `headLookAt` | `{ target, point?, weight }?` | Head & eye look-at override. |
| `breathing` | `{ enabled, breathAmp, weightShiftAmp }?` | Living idle chest breathing & hip/shoulder weight-shift overlay. |
| `ik` | `DirectorCharacterIK?` | Optional 2-bone IK effector targets & pole vectors for hands/feet. |
