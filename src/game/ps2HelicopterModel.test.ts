import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  applyPs2HelicopterDoorOpen,
  computeHeliAnchorsFromModel,
  createPs2HelicopterInstance,
  DEFAULT_HELI_ANCHORS,
  HELI_ANCHORS,
  stepPs2HelicopterRotors,
} from './ps2HelicopterModel';

test('public/models/ps2-helicopter.glb is a valid glTF 2.0 binary with coaxial rotors and doors', () => {
  const glbPath = path.resolve(process.cwd(), 'public/models/ps2-helicopter.glb');
  assert.equal(fs.existsSync(glbPath), true);

  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.subarray(0, 4).toString('utf8'), 'glTF');
  assert.equal(buf.readUInt32LE(4), 2);
  assert.equal(buf.readUInt32LE(8), buf.length);

  const jsonLen = buf.readUInt32LE(12);
  const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as {
    nodes: { name?: string }[];
  };
  const nodeNames = new Set(gltf.nodes.map((n) => n.name).filter(Boolean));
  for (const required of ['topRotor', 'bottomRotor', 'tailRotor', 'rightDoor', 'leftDoor']) {
    assert.equal(nodeNames.has(required), true, `missing GLB node ${required}`);
  }
});

test('createPs2HelicopterInstance defaults to scale 1.0 offset 0, computes Box3 anchors, spins rotors, and slides rightDoor', async () => {
  const glbPath = path.resolve(process.cwd(), 'public/models/ps2-helicopter.glb');
  const buf = fs.readFileSync(glbPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  if (typeof (globalThis as Record<string, unknown>).self === 'undefined') {
    (globalThis as Record<string, unknown>).self = globalThis;
  }
  const loader = new GLTFLoader();
  const gltf = await loader.parseAsync(ab, '');

  const inst = createPs2HelicopterInstance(gltf.scene, { noseDirection: '-Z' });
  assert.equal(inst.group.scale.x, 1);
  assert.equal(inst.model.position.x, 0);
  assert.equal(inst.model.position.y, 0);
  assert.equal(inst.model.position.z, 0);
  assert.ok(Math.abs(inst.model.rotation.y - Math.PI / 2) < 1e-6);

  const anchors = computeHeliAnchorsFromModel(inst.model, '-Z');
  assert.ok(Math.abs(anchors.hullBox.max[0] - 1.138) < 0.05);
  assert.ok(anchors.nose.z < -5.0);
  assert.ok(anchors.tail.z > 7.4);
  assert.ok(anchors.chin.y < -1.1 && anchors.chin.z < -3.8);
  assert.ok(anchors.doorOpening.maxX > 1.0 && anchors.doorOpening.width > 1.1);
  assert.ok(anchors.navPort.x < -2.3 && anchors.navStarboard.x > 2.3);
  assert.ok(anchors.tailStrobe.y > 1.2 && anchors.tailStrobe.z > 6.5);
  assert.ok(anchors.rotorHub.y > 1.35);
  assert.equal(HELI_ANCHORS.doorOpening.maxX, DEFAULT_HELI_ANCHORS.doorOpening.maxX);

  stepPs2HelicopterRotors(inst, 0.5, 10, 20);
  assert.ok(inst.topRotor!.rotation.y > 0);
  assert.ok(inst.bottomRotor!.rotation.y < 0);
  assert.ok(inst.tailRotor!.rotation.z > 0);

  applyPs2HelicopterDoorOpen(inst, 1);
  assert.ok(inst.rightDoor!.position.x < inst.rightDoorClosedPos.x - 1.0);
  assert.ok(inst.rightDoor!.position.z > inst.rightDoorClosedPos.z);

  const patrolInstance = createPs2HelicopterInstance(gltf.scene, { noseDirection: '+Z' });
  assert.ok(Math.abs(patrolInstance.model.rotation.y + Math.PI / 2) < 1e-6);
  assert.ok(patrolInstance.anchors.nose.z > 5.0);
  assert.ok(patrolInstance.anchors.chin.z > 3.8);
});
