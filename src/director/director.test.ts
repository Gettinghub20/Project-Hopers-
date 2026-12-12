import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ACT1_SCENE1_DROP,
  CinematicDirector,
  CUTSCENE_TOTAL_DURATION,
  DROP_PLATFORM_Y,
  ELIAS_DROP_POS,
} from '../game/openingCutscene';
import {
  applyEasing,
  collectDirectorTodoEntries,
  directorSceneToCinematicDef,
  generateDirectorTodoMarkdown,
  parseDirectorSceneJson,
  sampleDirectorCameraKeys,
  sampleDirectorCharacterActors,
  sampleWeatherTrack,
  serializeDirectorScene,
} from './sceneSerializer';
import type { DirectorScene } from './types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadAct1SceneJson(): DirectorScene {
  const jsonText = fs.readFileSync(
    path.join(__dirname, 'scenes', 'act1_scene1_drop.scene.json'),
    'utf8',
  );
  const res = parseDirectorSceneJson(jsonText);
  assert.equal(res.ok, true, res.ok ? '' : res.error);
  return res.scene;
}

test('Phase 1: act1_scene1_drop.scene.json parses cleanly and converts with exact Act 1 parity', () => {
  const scene = loadAct1SceneJson();
  assert.equal(scene.id, 'act1_scene1_drop');
  assert.equal(scene.duration, CUTSCENE_TOTAL_DURATION);
  assert.equal(scene.shots.length, 11);
  assert.equal(scene.tracks.subtitles.length, 18);
  assert.equal(scene.tracks.soundCues.length, 13);
  assert.equal(scene.tracks.timeOfDay.length, 4);
  assert.equal(scene.tracks.weather.length, 4);

  const converted = directorSceneToCinematicDef(scene);
  assert.equal(converted.id, ACT1_SCENE1_DROP.id);
  assert.equal(converted.duration, ACT1_SCENE1_DROP.duration);
  assert.deepEqual(converted.weatherKeys, [
    { t: 0.0, timeOfDay: 4.92, cloudFullness: 0.62, rainIntensity: 0.06 },
    { t: 32.0, timeOfDay: 4.96, cloudFullness: 0.56, rainIntensity: 0.02 },
    { t: 60.0, timeOfDay: 5.02, cloudFullness: 0.48, rainIntensity: 0.0 },
    { t: 79.5, timeOfDay: 5.05, cloudFullness: 0.44, rainIntensity: 0.0 },
  ]);

  const director = new CinematicDirector(converted);
  for (const probeT of [0, 2, 4.8, 10.4, 18.25, 26, 38.8, 39.65, 42.9, 48, 54.5, 58, 72, 79.5]) {
    const f = director.sample(probeT, 60);
    assert.ok(Number.isFinite(f.cameraPos.x));
    assert.ok(Number.isFinite(f.cameraPos.y));
    assert.ok(Number.isFinite(f.cameraPos.z));
    assert.ok(Number.isFinite(f.heli.y));
  }
  assert.equal(director.sample(58, 60).hands, true);
  assert.equal(director.sample(58, 60).cameraPos.y >= DROP_PLATFORM_Y + 1.5, true);
  assert.equal(ACT1_SCENE1_DROP.dropOrigin.x, ELIAS_DROP_POS.x);
});

test('Serializer round-trips DirectorScene JSON and evaluates camera/weather/actors', () => {
  const scene = loadAct1SceneJson();
  const text = serializeDirectorScene(scene);
  const parsed = parseDirectorSceneJson(text);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.scene.id, 'act1_scene1_drop');

  assert.equal(applyEasing(0.5, 'linear'), 0.5);
  assert.ok(applyEasing(0.5, 'easeIn') < 0.5);
  assert.ok(applyEasing(0.5, 'easeOut') > 0.5);

  const cam = sampleDirectorCameraKeys(
    [
      {
        id: 'c1',
        t: 0,
        px: 0,
        py: 10,
        pz: 20,
        yaw: 0,
        pitch: 0,
        roll: 0,
        fov: 60,
        easing: 'linear',
        shake: 0,
      },
      {
        id: 'c2',
        t: 2,
        px: 10,
        py: 20,
        pz: 30,
        yaw: 1,
        pitch: -0.2,
        roll: 0.1,
        fov: 50,
        easing: 'linear',
        shake: 0,
      },
    ],
    1,
  );
  assert.ok(cam);
  assert.equal(Math.round(cam.px), 5);
  assert.equal(Math.round(cam.fov), 55);

  const wx = sampleWeatherTrack(
    [{ id: 'w1', t: 5, cloudFullness: 0.8, rainIntensity: 0.9, lightning: 1.0 }],
    5.1,
  );
  assert.ok(wx.lightningFlash > 0.5, 'expected lightning pulse right after lightning key');

  const actors = sampleDirectorCharacterActors(
    [
      {
        id: 'a1',
        t: 0,
        characterId: 'elias',
        label: 'Elias',
        variant: 'elias',
        x: 0,
        y: 15,
        z: 10,
        yaw: 0,
        clip: 'idle',
        visible: true,
        pose: { head: [0, 0, 0] },
      },
      {
        id: 'a2',
        t: 2,
        characterId: 'elias',
        label: 'Elias',
        variant: 'elias',
        x: 4,
        y: 15,
        z: 10,
        yaw: 1,
        clip: 'walk',
        visible: true,
        pose: { head: [-0.4, 0, 0] },
      },
    ],
    1,
  );
  assert.equal(actors.length, 1);
  assert.ok(Math.abs(actors[0].x - 2) < 0.01);
  assert.ok((actors[0].pose.head?.[0] ?? 0) < -0.15);

  const cloned = JSON.parse(text) as DirectorScene;
  cloned.note = 'NEEDS: add rain splash sound effect on roof';
  cloned.tracks.camera.push({
    id: 'cam_test',
    t: 12,
    px: 2,
    py: 17,
    pz: 15,
    yaw: 0,
    pitch: -0.2,
    roll: 0,
    fov: 55,
    easing: 'easeInOut',
    shake: 0.01,
    note: 'NEEDS: new animation, Elias slowly looks up at the helicopter, 3 seconds',
  });
  const todos = collectDirectorTodoEntries([cloned]);
  assert.equal(todos.length, 2);
  const md = generateDirectorTodoMarkdown([cloned]);
  assert.match(md, /Elias slowly looks up at the helicopter/);
});

import { createEmptyFreeCamInput, stepFreeCamPose } from './freeCamPhysics';
import {
  evaluateDirectorOverridesAtTime,
  makeCameraKeyframeFromPose,
  stepOneFrameTime,
  stepTimelineTime,
} from './directorStore';

test('Phase 2: Free camera movement, frame step, timeline loop, and keyframe capture work accurately', () => {
  const startPose = { px: 0, py: 15, pz: 10, yaw: 0, pitch: 0, roll: 0, fov: 60 };
  const input = createEmptyFreeCamInput();
  input.forward = true;
  input.up = true;
  const moved = stepFreeCamPose(startPose, input, 0.1, 10);
  // Facing -Z at yaw=0, forward reduces pz and up increases py
  assert.ok(moved.pz < 9.5, `expected forward motion along -Z, got pz=${moved.pz}`);
  assert.ok(moved.py > 15.5, `expected upward motion along +Y, got py=${moved.py}`);

  const loopRes = stepTimelineTime(79.4, 0.2, 79.5, 1.0, true);
  assert.equal(loopRes.wrapped, true);
  assert.equal(loopRes.stillPlaying, true);
  assert.ok(loopRes.nextT >= 0 && loopRes.nextT < 0.2);

  const stopRes = stepTimelineTime(79.4, 0.2, 79.5, 1.0, false);
  assert.equal(stopRes.stillPlaying, false);
  assert.equal(stopRes.nextT, 79.5);

  const fNext = stepOneFrameTime(10.0, 1, 79.5, 30);
  assert.ok(Math.abs(fNext - 10.033) < 0.002);

  const scene = loadAct1SceneJson();
  const kf = makeCameraKeyframeFromPose(12.5, moved, 'cam_phase2');
  scene.tracks.camera.push(kf);
  const evalOut = evaluateDirectorOverridesAtTime(scene, 12.5);
  assert.ok(evalOut.cam);
  assert.ok(Math.abs((evalOut.cam?.px ?? 99) - kf.px) < 0.001);
});

test('Phase 3: Subtitles, timeOfDay, weather + lightning, letterbox, fade, and soundCues evaluate cleanly', () => {
  const scene = loadAct1SceneJson();

  // Custom Time of Day & Weather w/ lightning strike at t = 10s
  scene.tracks.timeOfDay = [
    { id: 'tod_1', t: 0, timeOfDay: 15.5 },
    { id: 'tod_2', t: 20, timeOfDay: 19.5 },
  ];
  scene.tracks.weather = [
    { id: 'wx_1', t: 0, cloudFullness: 0.2, rainIntensity: 0.0, lightning: 0 },
    { id: 'wx_2', t: 10, cloudFullness: 0.9, rainIntensity: 0.85, lightning: 1.0 },
  ];
  scene.tracks.letterbox = [
    { id: 'lb_1', t: 0, value: 0.0 },
    { id: 'lb_2', t: 10, value: 1.0 },
  ];
  scene.tracks.fade = [
    { id: 'f_1', t: 0, value: 0.5 },
    { id: 'f_2', t: 10, value: 0.0 },
  ];
  scene.tracks.subtitles.push({
    id: 'sub_custom',
    start: 10.0,
    end: 13.5,
    speaker: 'ELIAS VEGA',
    text: 'Storm moving in fast.',
  });
  scene.tracks.soundCues.push({
    id: 'sfx_thunder_1',
    t: 10.0,
    type: 'thunder',
  });

  const atTen = evaluateDirectorOverridesAtTime(scene, 10.05);
  assert.ok(atTen.timeOfDay > 17.0 && atTen.timeOfDay < 18.0);
  assert.ok(atTen.weather.cloudFullness > 0.85);
  assert.ok(atTen.weather.rainIntensity > 0.8);
  assert.ok(atTen.weather.lightningFlash > 0.7);
  assert.equal(atTen.letterbox, 1.0);
  assert.equal(atTen.fade, 0.0);

  const def = directorSceneToCinematicDef(scene);
  assert.ok(def.subtitles.some((s) => s.text === 'Storm moving in fast.'));
  // Built-in CinematicDirector uses radio_squelch/cabin_hit/deck_impact/pack_thud; directorAudioBank triggers thunder
  assert.ok(def.audioCues.every((c) => c.type !== ('thunder' as unknown)));
});

import { computePoseFrontOfCamera } from './components/CharacterPoseInspector';

test('Phase 4: Character placement, clip transitions, multi-bone pose interpolation, and camera-front spawning work accurately', () => {
  const actions = [
    {
      id: 'a_elias_0',
      t: 0,
      characterId: 'elias',
      label: 'Elias',
      variant: 'elias' as const,
      x: 0,
      y: 15,
      z: 10,
      yaw: 0,
      clip: 'idle' as const,
      visible: true,
      pose: {
        head: [0, 0, 0] as [number, number, number],
        rightUpperArm: [0, 0, 0] as [number, number, number],
      },
    },
    {
      id: 'a_elias_3',
      t: 3,
      characterId: 'elias',
      label: 'Elias',
      variant: 'elias' as const,
      x: 0,
      y: 15,
      z: 6,
      yaw: Math.PI / 2,
      clip: 'walk' as const,
      visible: true,
      pose: {
        head: [-0.8, 0.2, 0] as [number, number, number],
        rightUpperArm: [1.1, 0, 0.2] as [number, number, number],
      },
    },
    {
      id: 'a_escort_0',
      t: 1,
      characterId: 'escort_1',
      label: 'Escort',
      variant: 'escort' as const,
      x: -2,
      y: 15,
      z: 10,
      yaw: 0,
      clip: 'crouchIdle' as const,
      visible: false,
      pose: {},
    },
  ];

  const atHalf = sampleDirectorCharacterActors(actions, 1.5);
  assert.equal(atHalf.length, 2);
  const elias = atHalf.find((a) => a.characterId === 'elias')!;
  const escort = atHalf.find((a) => a.characterId === 'escort_1')!;

  assert.ok(Math.abs(elias.z - 8) < 0.01);
  assert.ok(Math.abs(elias.yaw - Math.PI / 4) < 0.01);
  assert.ok(Math.abs((elias.pose.head?.[0] ?? 0) - -0.4) < 0.01);
  assert.ok(Math.abs((elias.pose.rightUpperArm?.[0] ?? 0) - 0.55) < 0.01);
  assert.equal(elias.clip, 'idle');
  assert.equal(escort.visible, false);

  const atEnd = sampleDirectorCharacterActors(actions, 3.2);
  const eliasEnd = atEnd.find((a) => a.characterId === 'elias')!;
  assert.equal(eliasEnd.clip, 'walk');

  const front = computePoseFrontOfCamera(
    { px: 2, py: 16.5, pz: 12, yaw: 0, pitch: 0, roll: 0, fov: 60 },
    { x: 2.65, y: 15, z: 12.5 },
  );
  assert.equal(front.x, 2);
  assert.equal(front.y, 15);
  assert.ok(front.z < 10);
});

import { getFactoryAct1DirectorScene } from './directorStore';

test('Phase 5: NEEDS notes collect from all tracks into DIRECTOR_TODO.md and JSON import validates malformed inputs', () => {
  const scene = getFactoryAct1DirectorScene();
  scene.note = 'NEEDS: add distant harbor foghorn at intro';
  scene.tracks.camera.push({
    id: 'c_todo',
    t: 5,
    px: 0,
    py: 18,
    pz: 15,
    yaw: 0,
    pitch: -0.2,
    roll: 0,
    fov: 55,
    easing: 'easeInOut',
    shake: 0,
    note: 'NEEDS: smooth camera dolly through open hatch',
  });
  scene.tracks.subtitles[0].note = 'Regular director reminder without prefix';
  scene.tracks.weather[0].note = 'NEEDS: heavy gust ripple on helicopter cable';
  scene.tracks.letterbox.push({
    id: 'lb_todo',
    t: 2,
    value: 1,
    note: 'NEEDS: asymmetric anamorphic vignette',
  });
  scene.tracks.characterActions.push({
    id: 'act_todo',
    t: 14,
    characterId: 'elias',
    label: 'Elias',
    variant: 'elias',
    x: 2.5,
    y: 15,
    z: 12,
    yaw: 0,
    clip: 'idle',
    visible: true,
    pose: {},
    note: 'NEEDS: new animation, Elias slowly looks up at the helicopter, 3 seconds',
  });

  const entries = collectDirectorTodoEntries([scene]);
  assert.equal(entries.length, 5, 'Should collect 5 NEEDS: entries and ignore non-NEEDS notes');
  const md = generateDirectorTodoMarkdown([scene]);
  assert.match(md, /add distant harbor foghorn/);
  assert.match(md, /smooth camera dolly/);
  assert.match(md, /heavy gust ripple/);
  assert.match(md, /asymmetric anamorphic vignette/);
  assert.match(md, /Elias slowly looks up at the helicopter/);

  const badJson = parseDirectorSceneJson('{ invalid');
  assert.equal(badJson.ok, false);
  const missingDuration = parseDirectorSceneJson(JSON.stringify({ id: 'x', tracks: {} }));
  assert.equal(missingDuration.ok, false);
});

import {
  createEliasTakeKeyframe,
  mergeTakeKeyframes,
  shouldCaptureTakeSample,
} from './takeRecorder';

test('Phase 6: Record Take samples movement at 0.25s intervals, captures instant clip changes, and merges cleanly', () => {
  assert.equal(shouldCaptureTakeSample(-1, null, 0, 'idle'), true);
  assert.equal(shouldCaptureTakeSample(0, 'idle', 0.1, 'idle'), false);
  assert.equal(shouldCaptureTakeSample(0, 'idle', 0.1, 'sprint'), true);
  assert.equal(shouldCaptureTakeSample(0, 'idle', 0.26, 'idle'), true);

  const k0 = createEliasTakeKeyframe(1.0, 2.5, 15, 12.0, 0, 'idle', 'tk0');
  const k1 = createEliasTakeKeyframe(1.25, 2.5, 15, 10.5, 0, 'run', 'tk1');
  const existing = [
    createEliasTakeKeyframe(0.2, 2.5, 15, 13.0, 0, 'idle', 'old_before'),
    createEliasTakeKeyframe(1.1, 9.9, 15, 9.9, 0, 'walk', 'old_overlap'),
    {
      id: 'escort_keep',
      t: 1.15,
      characterId: 'escort_1',
      label: 'Escort',
      variant: 'escort' as const,
      x: 0,
      y: 15,
      z: 10,
      yaw: 0,
      clip: 'idle' as const,
      visible: true,
      pose: {},
    },
  ];
  const merged = mergeTakeKeyframes(existing, [k0, k1], 1.0, 1.25);
  assert.equal(merged.some((k) => k.id === 'old_before'), true);
  assert.equal(merged.some((k) => k.id === 'old_overlap'), false);
  assert.equal(merged.some((k) => k.id === 'escort_keep'), true);
  assert.equal(merged.some((k) => k.id === 'tk0'), true);
  assert.equal(merged.some((k) => k.id === 'tk1'), true);
});

import {
  BUILTIN_DIRECTOR_POSES,
  parseNamedPoseJson,
  serializeNamedPose,
} from './poseLibrary';
import {
  createDirectorBridge,
  pushBridgeUndoSnapshot,
  switchBridgeScene,
} from './directorStore';
import { MENU_ROOFTOP_ORIGIN } from '../game/worldBuilder';

test('Pose Editor & Real-World Menu Update: title/main-menu scenes, Pose Library presets, IK & undo/scene switcher', () => {
  for (const sceneId of ['title', 'main-menu']) {
    const filePath = path.join(__dirname, 'scenes', `${sceneId}.scene.json`);
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = parseDirectorSceneJson(raw);
    assert.equal(parsed.ok, true, `${sceneId}.scene.json should parse cleanly`);
    if (!parsed.ok) continue;
    assert.equal(parsed.scene.id, sceneId);
    assert.equal(parsed.scene.hasHeli, false);
    assert.equal(parsed.scene.location?.x, MENU_ROOFTOP_ORIGIN.x);
    assert.equal(parsed.scene.location?.y, MENU_ROOFTOP_ORIGIN.y);
    assert.equal(parsed.scene.location?.z, MENU_ROOFTOP_ORIGIN.z);
    assert.equal(parsed.scene.dropOrigin.y, MENU_ROOFTOP_ORIGIN.y);
    assert.ok(
      Math.hypot(
        parsed.scene.dropOrigin.x - MENU_ROOFTOP_ORIGIN.x,
        parsed.scene.dropOrigin.z - MENU_ROOFTOP_ORIGIN.z,
      ) < 4,
    );
    assert.ok(parsed.scene.tracks.camera.length >= 1);
    assert.ok(parsed.scene.tracks.characterActions.length >= 1);
    assert.equal(parsed.scene.tracks.characterActions[0].variant, 'elias');
    assert.ok(parsed.scene.lights && parsed.scene.lights.sunIntensity > 0);
  }

  // Validate all 4 built-in pose library presets
  assert.equal(BUILTIN_DIRECTOR_POSES.length, 4);
  for (const preset of BUILTIN_DIRECTOR_POSES) {
    const raw = serializeNamedPose(preset);
    const parsed = parseNamedPoseJson(raw);
    assert.equal(parsed.ok, true, `pose preset ${preset.id} should round-trip cleanly`);
  }

  // Verify character action interpolation covers fingerCurl, breathing, headLookAt, and IK handles
  const interpActors = sampleDirectorCharacterActors(
    [
      {
        id: 'k1',
        t: 0,
        characterId: 'elias',
        label: 'Elias',
        variant: 'elias',
        x: 0,
        y: 24,
        z: 0,
        yaw: 0,
        clip: 'idle',
        visible: true,
        easing: 'linear',
        pose: { clavicle_r: [0, 0, 0] },
        fingerCurl: { left: 0, right: 0 },
        breathing: { enabled: true, intensity: 1.0, weightShift: 0.8 },
        headLookAt: { enabled: true, target: 'camera', eyeWeight: 0.8 },
        ik: { rightHand: { enabled: true, target: [0, 25, 0], swivel: 0 } },
      },
      {
        id: 'k2',
        t: 2,
        characterId: 'elias',
        label: 'Elias',
        variant: 'elias',
        x: 0,
        y: 24,
        z: 0,
        yaw: 0,
        clip: 'idle',
        visible: true,
        easing: 'linear',
        pose: { clavicle_r: [0.4, 0, 0] },
        fingerCurl: { left: 0.8, right: 0.6 },
        breathing: { enabled: true, intensity: 1.0, weightShift: 0.8 },
        headLookAt: { enabled: true, target: 'camera', eyeWeight: 0.8 },
        ik: { rightHand: { enabled: true, target: [2, 25, 0], swivel: 0.4 } },
      },
    ],
    1.0,
  );
  assert.equal(interpActors.length, 1);
  assert.ok(Math.abs((interpActors[0].fingerCurl?.left ?? 0) - 0.4) < 0.01);
  assert.ok(Math.abs((interpActors[0].pose.clavicle_r?.[0] ?? 0) - 0.2) < 0.01);
  assert.ok(Math.abs((interpActors[0].ik?.rightHand?.target?.[0] ?? 99) - 1.0) < 0.01);

  // Scene switcher & undo snapshots
  const bridge = createDirectorBridge();
  switchBridgeScene(bridge, 'main-menu');
  assert.equal(bridge.activeSceneId, 'main-menu');
  assert.equal(bridge.scene.sceneKind, 'menu');
  pushBridgeUndoSnapshot(bridge);
  assert.equal(bridge.undoStack.length, 1);
});

import {
  BUILTIN_DIRECTOR_CLIPS,
  getAllAvailableClips,
  getClipDataMap,
  parseNamedClipJson,
  resetUserClipOverride,
  saveUserClipOverride,
  serializeNamedClip,
} from './clipLibrary';
import { CHARACTER_CLIP_NAMES } from '../game/characterClips';

test('Move 0: All 34 .clip.json keyframe files parse cleanly with monotonic tracks and round-trip serialization', () => {
  assert.equal(BUILTIN_DIRECTOR_CLIPS.length, 34);
  assert.equal(CHARACTER_CLIP_NAMES.length, 34);

  const byId = new Set(BUILTIN_DIRECTOR_CLIPS.map((c) => c.id));
  for (const name of CHARACTER_CLIP_NAMES) {
    assert.ok(byId.has(name), `missing built-in .clip.json for ${name}`);
  }

  for (const clip of BUILTIN_DIRECTOR_CLIPS) {
    assert.ok(clip.duration > 0, `clip ${clip.id} must have positive duration`);
    assert.ok(Object.keys(clip.bones).length > 0, `clip ${clip.id} must have bone tracks`);

    for (const [boneName, track] of Object.entries(clip.bones)) {
      if (track?.rot) {
        let prevT = -1;
        for (const [t, rx, ry, rz] of track.rot) {
          assert.ok(t >= 0 && t <= clip.duration + 1e-6, `${clip.id}.${boneName}.rot t=${t} out of [0, ${clip.duration}]`);
          assert.ok(t >= prevT, `${clip.id}.${boneName}.rot timestamps must be monotonic`);
          assert.ok(Number.isFinite(rx) && Number.isFinite(ry) && Number.isFinite(rz));
          prevT = t;
        }
      }
      if (track?.posOffset) {
        let prevT = -1;
        for (const [t, dx, dy, dz] of track.posOffset) {
          assert.ok(t >= 0 && t <= clip.duration + 1e-6, `${clip.id}.${boneName}.posOffset t=${t} out of [0, ${clip.duration}]`);
          assert.ok(t >= prevT, `${clip.id}.${boneName}.posOffset timestamps must be monotonic`);
          assert.ok(Number.isFinite(dx) && Number.isFinite(dy) && Number.isFinite(dz));
          prevT = t;
        }
      }
    }

    const serialized = serializeNamedClip(clip);
    const parsed = parseNamedClipJson(serialized);
    assert.equal(parsed.ok, true, `clip ${clip.id} failed round-trip parse`);
  }

  const clipMap = getClipDataMap(false);
  for (const name of CHARACTER_CLIP_NAMES) {
    assert.ok(clipMap[name], `clipMap missing ${name}`);
  }
});

test('Move 6: Director Clip Editor localStorage overrides update getClipDataMap live and reset cleanly', () => {
  const store = new Map<string, string>();
  const prevWindow = (globalThis as { window?: unknown }).window;
  (globalThis as { window?: unknown }).window = {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
    },
  };
  try {
    const baseMantle = getAllAvailableClips().find((c) => c.id === 'mantleSlow')!;
    const modified = {
      ...baseMantle,
      duration: 1.32,
      bones: {
        ...baseMantle.bones,
        head: { rot: [[0, -0.45, 0, 0]] as const },
      },
    };
    saveUserClipOverride(modified);
    const withOverride = getClipDataMap(true);
    assert.equal(withOverride.mantleSlow.duration, 1.32);
    assert.equal(withOverride.mantleSlow.bones.head?.rot?.[0]?.[1], -0.45);

    resetUserClipOverride('mantleSlow');
    const afterReset = getClipDataMap(true);
    assert.equal(afterReset.mantleSlow.duration, baseMantle.duration);
  } finally {
    if (prevWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = prevWindow;
    }
  }
});






