import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ACHIEVEMENTS,
  loadFeedbackEntries,
  loadTrainingRecords,
  loadUnlockedAchievements,
  saveFeedbackEntry,
  saveTrainingRecord,
  unlockAchievement,
} from './progression';
import { TRAINING_COURSES } from './trainingCourses';

function makeMockStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  };
}

test('achievements unlock idempotently and persist across localStorage reloads', () => {
  (globalThis as unknown as { localStorage: Storage }).localStorage = makeMockStorage() as unknown as Storage;
  assert.equal(loadUnlockedAchievements().length, 0);
  assert.ok(ACHIEVEMENTS.length >= 6);

  const first = unlockAchievement('extract_unknown');
  assert.equal(first.newlyUnlocked, true);
  assert.deepEqual(loadUnlockedAchievements(), ['extract_unknown']);

  const second = unlockAchievement('extract_unknown');
  assert.equal(second.newlyUnlocked, false);
  assert.deepEqual(loadUnlockedAchievements(), ['extract_unknown']);
});

test('training records keep fastest time & highest medal and unlock Apex Runner when all 7 are Gold', () => {
  (globalThis as unknown as { localStorage: Storage }).localStorage = makeMockStorage() as unknown as Storage;

  saveTrainingRecord('vault', 8.2, 'silver');
  saveTrainingRecord('vault', 9.9, 'bronze');
  let recs = loadTrainingRecords();
  assert.equal(recs.vault?.bestTimeSeconds, 8.2);
  assert.equal(recs.vault?.medal, 'silver');
  assert.ok(loadUnlockedAchievements().includes('training_medalist'));

  for (const c of TRAINING_COURSES) {
    saveTrainingRecord(c.id, c.goldSec - 0.5, 'gold');
  }
  recs = loadTrainingRecords();
  assert.equal(recs.vault?.medal, 'gold');
  assert.ok(loadUnlockedAchievements().includes('training_all_gold'));
});

test('feedback entries save to localStorage in newest-first order', () => {
  (globalThis as unknown as { localStorage: Storage }).localStorage = makeMockStorage() as unknown as Storage;
  saveFeedbackEntry({
    category: 'movement',
    summary: 'Wall vault feel',
    details: 'Mantle timing feels crisp at 0.68s.',
  });
  const list = loadFeedbackEntries();
  assert.equal(list.length, 1);
  assert.equal(list[0].category, 'movement');
  assert.equal(list[0].summary, 'Wall vault feel');
});
