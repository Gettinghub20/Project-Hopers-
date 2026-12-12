import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRAINING_COURSES,
  computeTrainingMedal,
  createTrainingRun,
  stepTrainingRun,
} from './trainingCourses';

test('all 7 standalone training courses exist with ascending Gold/Silver/Bronze thresholds', () => {
  assert.equal(TRAINING_COURSES.length, 7);
  const ids = TRAINING_COURSES.map((c) => c.id);
  assert.deepEqual(ids, [
    'sprint_jump',
    'vault',
    'roll',
    'mantle_shimmy',
    'pipe',
    'ladder',
    'fence',
  ]);
  for (const c of TRAINING_COURSES) {
    assert.ok(c.goldSec < c.silverSec && c.silverSec < c.bronzeSec);
  }
});

test('training stopwatch starts at start gate, stops at finish gate, and awards Gold/Silver/Bronze medals', () => {
  const run = createTrainingRun('vault');
  assert.equal(run.started, false);
  assert.equal(run.finished, false);

  // Outside start gate -> stopwatch stays 0
  stepTrainingRun(run, 1.0, { x: 20, y: 0, z: 20 });
  assert.equal(run.started, false);
  assert.equal(run.timeSeconds, 0);

  // Enter start gate
  const s = stepTrainingRun(run, 0.1, run.course.startGate);
  assert.equal(s.justStarted, true);
  assert.equal(run.started, true);

  // Advance 3.2s -> cross finish gate -> Gold
  stepTrainingRun(run, 3.2, { x: 0, y: 0, z: 0 });
  const f = stepTrainingRun(run, 0.1, run.course.finishGate);
  assert.equal(f.justFinished, true);
  assert.equal(f.medal, 'gold');
  assert.equal(run.earnedMedal, 'gold');

  assert.equal(computeTrainingMedal(run.course.silverSec, run.course), 'silver');
  assert.equal(computeTrainingMedal(run.course.bronzeSec, run.course), 'bronze');
  assert.equal(computeTrainingMedal(run.course.bronzeSec + 10, run.course), 'none');
});
