# Helicopter + dialogue update, as plain text for Gemini

Gemini: you cannot open zip files, so apply the changes below to the existing project files by hand. Each section is a standard unified diff. Lines starting with `-` are removed, lines starting with `+` are added, lines starting with a space are unchanged context. Do the edits in the files named in the headers (`src/game/openingCutscene.ts`, `src/components/CutsceneOverlay.tsx`, `src/game/openingCutscene.test.ts`). After applying, run `npm run lint` and the tests, and tell me what passed and what you could not verify.

## What the changes do
1. **Helicopter cabin and cockpit details** (`openingCutscene.ts`, inside the cabin build, right before `heli.add(cabin)`): pilot and co-pilot seats, instrument panel with lit screens, console, collective and cyclic sticks, overhead switch panel, ceiling grab rails, padded troop seats with lap belts, floor tie-down rings, a top and bottom door track for the sliding door, a door pull handle, a green cockpit glow and a dim red cabin light.
2. **No narrator in Act 1 Scene 1** (`openingCutscene.ts`, the `subtitles` array of `ACT1_SCENE1_DROP`): every line is now spoken by a character (PILOT, WARDEN, TALLY, CONTROL (RADIO), ELIAS VEGA).
3. **Mission stamps removed** (`openingCutscene.ts`): the `missionStamps` arrays of all scenes are now empty, so no tactical text boxes appear over the scenes.
4. **Dialogue style** (`CutsceneOverlay.tsx`): spoken lines are upright text, only captions without a speaker stay italic.
5. **Tests updated** (`openingCutscene.test.ts`) to expect the new speaker names and no mission stamps.

## The diff
```diff
--- a/src/game/openingCutscene.ts
+++ b/src/game/openingCutscene.ts
@@ -359,7 +359,8 @@
     {
       start: 4.6,
       end: 7.0,
-      text: 'The first thing Elias Vega knew was darkness and the smell of canvas.',
+      speaker: 'PILOT',
+      text: '“Ghost One to passengers. Four minutes to the drop zone.”',
     },
     {
       start: 7.2,
@@ -370,7 +371,7 @@
     {
       start: 8.7,
       end: 9.9,
-      speaker: 'NBI ESCORT',
+      speaker: 'WARDEN',
       text: '“You know exactly what you did.”',
     },
     {
@@ -382,7 +383,7 @@
     {
       start: 11.3,
       end: 12.3,
-      speaker: 'NBI ESCORT',
+      speaker: 'WARDEN',
       text: '“Shut up.”',
     },
     {
@@ -394,13 +395,38 @@
     {
       start: 13.6,
       end: 14.4,
-      speaker: 'NBI ESCORT',
+      speaker: 'TALLY',
       text: '“Shut up!”',
     },
     {
       start: 14.5,
       end: 15.5,
-      text: 'The helicopter was descending.',
+      speaker: 'PILOT',
+      text: '“Descending. Thirty seconds.”',
+    },
+    {
+      start: 16.0,
+      end: 18.4,
+      speaker: 'PILOT',
+      text: '“Control, Ghost One. Over the platform. Fog’s thick — I’m on thermal.”',
+    },
+    {
+      start: 18.8,
+      end: 21.4,
+      speaker: 'CONTROL (RADIO)',
+      text: '“Copy, Ghost One. Subject Nine goes out on the deck. No handshakes, no goodbyes.”',
+    },
+    {
+      start: 21.6,
+      end: 22.7,
+      speaker: 'PILOT',
+      text: '“Door’s yours.”',
+    },
+    {
+      start: 22.85,
+      end: 23.5,
+      speaker: 'WARDEN',
+      text: '“Up. Move.”',
     },
     {
       start: 24.9,
@@ -409,24 +435,34 @@
       text: '“Wait —”',
     },
     {
-      start: 29.5,
-      end: 36.5,
-      text: 'Then the helicopter rose and banked and faded until there was nothing but wind.',
+      start: 29.6,
+      end: 32.4,
+      speaker: 'PILOT',
+      text: '“Control, Ghost One. Package delivered. Climbing out.”',
+    },
+    {
+      start: 33.0,
+      end: 35.8,
+      speaker: 'CONTROL (RADIO)',
+      text: '“Copy. Log it as an insertion. Nothing else.”',
     },
     {
-      start: 40.6,
-      end: 45.6,
-      text: 'The city looked like a photograph of itself taken after the world had ended.',
+      start: 41.0,
+      end: 44.6,
+      speaker: 'ELIAS VEGA',
+      text: '“...Hello? Is anyone out there?”',
     },
     {
-      start: 48.6,
-      end: 53.1,
-      text: 'A concrete platform, fifteen meters above a street lit by streetlamps that had no business being on.',
+      start: 48.8,
+      end: 52.6,
+      speaker: 'ELIAS VEGA',
+      text: '“Streetlights. This zone has been dead thirty years. Who’s paying the power bill?”',
     },
     {
-      start: 54.6,
-      end: 59.6,
-      text: 'This city looked like everyone had stepped away for a moment — and the moment had lasted three decades.',
+      start: 55.0,
+      end: 58.6,
+      speaker: 'ELIAS VEGA',
+      text: '“It’s like everybody just stepped out for a minute.”',
     },
   ],
   titleCards: [
@@ -438,28 +474,7 @@
       subtitle: 'Grey Veil Sector · 2048',
     },
   ],
-  missionStamps: [
-    {
-      start: 4.8,
-      end: 12.2,
-      header: 'OP // GREY VEIL · INFILTRATION',
-      lines: [
-        '05:00 HRS · NBI TRANSPORT UH-44',
-        'DETAINEE // VEGA, ELIAS [SUBJECT 09]',
-        'DIRECTIVE // CONTAINMENT DROP',
-      ],
-    },
-    {
-      start: 39.2,
-      end: 46.5,
-      header: 'SECTOR 04 // COURTYARD OVERLOOK',
-      lines: [
-        '05:01 HRS · CONCRETE PLATFORM +15M',
-        'IMPLANT // ANINO NODE ONLINE',
-        'DIRECTIVE // ASCEND TO THE SUMMIT',
-      ],
-    },
-  ],
+  missionStamps: [],
   audioCues: [
     { t: 7.8, type: 'radio_squelch' },
     { t: 11.3, type: 'cabin_hit' },
@@ -567,18 +582,7 @@
     },
   ],
   titleCards: [],
-  missionStamps: [
-    {
-      start: 0.0,
-      end: 5.2,
-      header: 'EXTRACTION // HELI INSERTION',
-      lines: [
-        'NUKE T-20:00 · COURTYARD DECK +15M',
-        'QUOTA // $5,000 SALVAGE MINIMUM',
-        'LOCATE LOOT & REACH EVAC ZONE',
-      ],
-    },
-  ],
+  missionStamps: [],
   audioCues: [
     { t: 0.15, type: 'radio_squelch' },
     { t: 1.25, type: 'deck_impact' },
@@ -655,18 +659,7 @@
     },
   ],
   titleCards: [],
-  missionStamps: [
-    {
-      start: 0.0,
-      end: 5.2,
-      header: 'EXTRACTION // CONVOY TAILGATE',
-      lines: [
-        'NUKE T-20:00 · COURTYARD STREET',
-        'QUOTA // $5,000 SALVAGE MINIMUM',
-        'LOCATE LOOT & REACH EVAC ZONE',
-      ],
-    },
-  ],
+  missionStamps: [],
   audioCues: [
     { t: 0.15, type: 'radio_squelch' },
     { t: 1.05, type: 'deck_impact' },
@@ -1766,6 +1759,90 @@
   doorLight.position.set(1.65, -0.25, 0.35);
   cabin.add(doorGlow, door, doorLight);
 
+  // ── Cabin & cockpit details: pilot/co-pilot seats, instrument panel, controls, rails, harness belts, door track ──
+  const seatMat = new THREE.MeshStandardMaterial({ color: 0x1b1d1c, roughness: 0.9, metalness: 0.05, flatShading: true });
+  const strapMat = new THREE.MeshStandardMaterial({ color: 0x5b5f3a, roughness: 0.95, metalness: 0, flatShading: true });
+  const screenMat = new THREE.MeshStandardMaterial({ color: 0x0c1a14, emissive: 0x2f9a6a, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true });
+  const warnMat = new THREE.MeshStandardMaterial({ color: 0x1a1006, emissive: 0xd98a36, emissiveIntensity: 0.9, flatShading: true });
+  const cBox = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
+    const g = new THREE.BoxGeometry(w, h, d);
+    disposables.push(g);
+    const o = new THREE.Mesh(g, m);
+    o.position.set(x, y, z);
+    o.rotation.set(rx, ry, rz);
+    return o;
+  };
+  const cCyl = (r: number, len: number, m: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) => {
+    const g = new THREE.CylinderGeometry(r, r, len, 6);
+    disposables.push(g);
+    const o = new THREE.Mesh(g, m);
+    o.position.set(x, y, z);
+    o.rotation.set(rx, ry, rz);
+    return o;
+  };
+  // pilot (port) and co-pilot (starboard) seats: pedestal, cushion, tall backrest with headrest
+  for (const sx of [-0.34, 0.34]) {
+    cabin.add(
+      cBox(0.2, 0.3, 0.22, ironMat, sx, -0.5, -0.98),
+      cBox(0.48, 0.1, 0.5, seatMat, sx, -0.27, -0.98),
+      cBox(0.48, 0.66, 0.09, seatMat, sx, 0.08, -0.72, 0.08),
+      cBox(0.26, 0.16, 0.08, seatMat, sx, 0.46, -0.7, 0.08),
+      cBox(0.05, 0.5, 0.02, strapMat, sx - 0.12, 0.05, -0.76, 0.08, 0, 0.3),
+      cBox(0.05, 0.5, 0.02, strapMat, sx + 0.12, 0.05, -0.76, 0.08, 0, -0.3),
+    );
+  }
+  // center console with throttle quadrant, collective (left of pilot) and cyclic sticks
+  cabin.add(
+    cBox(0.2, 0.2, 0.74, benchMat, 0, -0.42, -1.05),
+    cBox(0.12, 0.05, 0.3, ironMat, 0, -0.3, -1.0),
+    cCyl(0.022, 0.46, ironMat, -0.64, -0.26, -1.05, 1.15, 0, 0),
+    cBox(0.06, 0.06, 0.1, seatMat, -0.64, -0.06, -1.24),
+    cCyl(0.02, 0.4, ironMat, -0.34, -0.2, -1.32, 0.18, 0, 0),
+    cCyl(0.02, 0.4, ironMat, 0.34, -0.2, -1.32, 0.18, 0, 0),
+  );
+  // instrument panel + glare shield with lit screens and warning lights
+  cabin.add(
+    cBox(1.18, 0.34, 0.12, benchMat, 0, 0.0, -1.58, -0.45),
+    cBox(1.22, 0.06, 0.2, seatMat, 0, 0.17, -1.52),
+  );
+  for (const [px, py] of [[-0.4, 0.02], [-0.14, 0.02], [0.14, 0.02], [0.4, 0.02]] as [number, number][]) {
+    cabin.add(cBox(0.2, 0.14, 0.02, screenMat, px, py, -1.5, -0.45));
+  }
+  for (const wx of [-0.5, -0.3, 0.3, 0.5]) cabin.add(cBox(0.04, 0.03, 0.02, warnMat, wx, -0.12, -1.47, -0.45));
+  // overhead switch panel
+  cabin.add(cBox(0.8, 0.07, 0.5, benchMat, 0, 0.6, -1.1));
+  for (let i = -3; i <= 3; i++) cabin.add(cBox(0.03, 0.06, 0.03, warnMat, i * 0.1, 0.55, -1.08));
+  // ceiling grab rails and door-side handholds
+  for (const rx of [-0.55, 0.55]) cabin.add(cCyl(0.02, 1.3, ironMat, rx, 0.62, 0.75, Math.PI / 2, 0, 0));
+  cabin.add(cCyl(0.022, 0.5, ironMat, 0.98, -0.1, -0.3), cCyl(0.022, 0.5, ironMat, 0.98, -0.1, 0.98));
+  // troop seats: padded backrests, cushions and lap belts for Elias + both escorts
+  for (const bx of [-0.62, 0, 0.62]) {
+    cabin.add(
+      cBox(0.5, 0.1, 0.46, seatMat, bx, -0.31, 1.33),
+      cBox(0.5, 0.6, 0.09, seatMat, bx, 0.0, 1.56),
+      cBox(0.46, 0.04, 0.03, strapMat, bx, -0.22, 1.12),
+      cBox(0.04, 0.5, 0.02, strapMat, bx + (bx >= 0 ? -0.1 : 0.1), 0.02, 1.5, 0, 0, bx >= 0 ? 0.35 : -0.35),
+    );
+  }
+  // cargo tie-down rings and rails on the deck
+  for (const rz of [-0.2, 0.4, 1.0]) for (const rx of [-0.8, 0.8]) cabin.add(cBox(0.08, 0.03, 0.08, ironMat, rx, -0.6, rz));
+  // sliding door track (top + bottom rail along the starboard side) and a pull handle on the door
+  cabin.add(
+    cBox(0.05, 0.05, 2.45, ironMat, 1.17, 0.43, 0.82),
+    cBox(0.05, 0.05, 2.45, ironMat, 1.17, -0.6, 0.82),
+  );
+  const doorHandleGeo = new THREE.BoxGeometry(0.2, 0.05, 0.06);
+  disposables.push(doorHandleGeo);
+  const doorHandle = new THREE.Mesh(doorHandleGeo, ironMat);
+  doorHandle.position.set(0.38, -0.1, 0.06);
+  door.add(doorHandle);
+  // cockpit glow + dim red cabin dome light
+  const cockpitGlow = new THREE.PointLight(0x5ad6a0, 0.9, 2.6, 1.6);
+  cockpitGlow.position.set(0, 0.1, -1.3);
+  const domeRed = new THREE.PointLight(0xff4a30, 0.7, 3.4, 1.6);
+  domeRed.position.set(0, 0.55, 0.7);
+  cabin.add(cockpitGlow, domeRed);
+
   heli.add(cabin);
 
   // Exterior fuselage/skid fill + forward-nose downward spotlight + volumetric beam cone
--- a/src/components/CutsceneOverlay.tsx
+++ b/src/components/CutsceneOverlay.tsx
@@ -79,7 +79,7 @@
           )}
           <p
             className="max-w-2xl text-center text-sm sm:text-base text-[#ece7de] leading-relaxed drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)]"
-            style={{ fontFamily: 'Georgia, serif', fontStyle: 'italic' }}
+            style={{ fontFamily: 'Georgia, serif', fontStyle: frame.speaker ? 'normal' : 'italic' }}
           >
             {frame.sub}
           </p>
--- a/src/game/openingCutscene.test.ts
+++ b/src/game/openingCutscene.test.ts
@@ -25,12 +25,12 @@
   const eliasLine = director.sample(7.8, 60);
   assert.equal(eliasLine.hands, false);
   assert.equal(eliasLine.speaker, 'ELIAS VEGA');
-  assert.ok(eliasLine.missionA > 0.7);
-  assert.match(eliasLine.missionHeader, /INFILTRATION/);
+  assert.equal(eliasLine.missionA, 0); // mission stamps removed: scenes show only dialogue + title card
+  assert.equal(eliasLine.missionHeader, '');
   assert.equal(eliasLine.shot?.target, 'cabin');
 
   const escortLine = director.sample(9.2, 60);
-  assert.equal(escortLine.speaker, 'NBI ESCORT');
+  assert.equal(escortLine.speaker, 'WARDEN');
   assert.match(escortLine.sub, /exactly what you did/);
 
   // Helicopter keeps nose forward (yaw = 0) through approach -> descent -> flare without 180 spin
@@ -52,8 +52,8 @@
   assert.equal(wakeup.hands, true);
   assert.equal(wakeup.shot, null);
   assert.ok(wakeup.cameraPos.y >= 16.4, `expected first-person wakeup camera on +15m platform`);
-  assert.ok(wakeup.missionA > 0.7);
-  assert.match(wakeup.missionHeader, /COURTYARD OVERLOOK/);
+  assert.equal(wakeup.missionA, 0);
+  assert.equal(wakeup.missionHeader, '');
 
   // Skip cleanly stops director, replay restarts from t=0
   director.skip();
@@ -102,14 +102,14 @@
     const heliMid = ctrl.sample(1.1, 60);
     assert.equal(heliMid.heli.visible, true);
     assert.ok(heliMid.ragdoll && !heliMid.ragdoll.grounded);
-    assert.match(heliMid.missionHeader, /HELI INSERTION/);
+    assert.equal(heliMid.missionHeader, '');
 
     const truckIntro = createExtractionIntroScene('truck_tailgate');
     ctrl.setScene(truckIntro);
     const truckMid = ctrl.sample(0.6, 60);
     assert.equal(truckMid.heli.visible, false);
     assert.ok(truckMid.ragdoll);
-    assert.match(truckMid.missionHeader, /CONVOY TAILGATE/);
+    assert.equal(truckMid.missionHeader, '');
 
     // Hide cleanly turns off transient heli/sack/wash/pack props
     rig.hide();
```

## If a hunk does not apply cleanly
Do not skip it. Find the nearby code, make the same change by hand, and keep the rest of the file unchanged. The two parts that matter most are the new block of cabin details and the new `subtitles` list.
