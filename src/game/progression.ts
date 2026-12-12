import { TRAINING_COURSES } from './trainingCourses';
import type { TrainingCourseId, TrainingMedal } from './types';

export type AchievementId =
  | 'campaign_clear'
  | 'extract_freedom'
  | 'extract_unknown'
  | 'extract_under_10m'
  | 'empty_hands_ending'
  | 'training_medalist'
  | 'training_all_gold';

export interface AchievementDef {
  id: AchievementId;
  title: string;
  description: string;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'campaign_clear',
    title: 'Grey Veil Survivor',
    description: 'Reach the Summit Sanctuary altar in Campaign mode.',
  },
  {
    id: 'extract_freedom',
    title: 'Quota Cleared',
    description: 'Extract in Runner Extraction with at least $5,000 in recovered loot.',
  },
  {
    id: 'extract_unknown',
    title: 'Blind Relic',
    description: 'Successfully extract with an Unknown (???) anomaly item.',
  },
  {
    id: 'extract_under_10m',
    title: 'Ghost In, Ghost Out',
    description: 'Extract before the 10:00 radio warning (under 10 minutes elapsed).',
  },
  {
    id: 'empty_hands_ending',
    title: 'Wrong Place, Empty Hands',
    description: 'Attempt to extract with $0 loot and trigger the empty-hands ending.',
  },
  {
    id: 'training_medalist',
    title: 'Parkour Certified',
    description: 'Earn Bronze or better on any Training Course.',
  },
  {
    id: 'training_all_gold',
    title: 'Apex Runner',
    description: 'Earn Gold medals across all 7 Training Courses.',
  },
];

export interface TrainingBestRecord {
  bestTimeSeconds: number;
  medal: TrainingMedal;
}

export interface FeedbackEntry {
  id: string;
  category: 'bug' | 'movement' | 'visual' | 'idea';
  summary: string;
  details: string;
  createdAt: string;
}

const ACHIEVEMENTS_KEY = 'hoppers_achievements_v1';
const TRAINING_RECORDS_KEY = 'hoppers_training_medals_v1';
const FEEDBACK_KEY = 'hoppers_feedback_v1';

const MEDAL_RANK: Record<TrainingMedal, number> = {
  none: 0,
  bronze: 1,
  silver: 2,
  gold: 3,
};

export function loadUnlockedAchievements(): AchievementId[] {
  try {
    const raw = localStorage.getItem(ACHIEVEMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((id): id is AchievementId => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export function unlockAchievement(
  id: AchievementId,
  existing?: AchievementId[],
): { unlocked: AchievementId[]; newlyUnlocked: boolean } {
  const list = existing ? [...existing] : loadUnlockedAchievements();
  if (list.includes(id)) {
    return { unlocked: list, newlyUnlocked: false };
  }
  list.push(id);
  try {
    localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
  return { unlocked: list, newlyUnlocked: true };
}

export function loadTrainingRecords(): Partial<Record<TrainingCourseId, TrainingBestRecord>> {
  try {
    const raw = localStorage.getItem(TRAINING_RECORDS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<TrainingCourseId, TrainingBestRecord>>;
  } catch {
    return {};
  }
}

export function saveTrainingRecord(
  courseId: TrainingCourseId,
  timeSeconds: number,
  medal: TrainingMedal,
): Partial<Record<TrainingCourseId, TrainingBestRecord>> {
  const records = loadTrainingRecords();
  const prev = records[courseId];
  const bestTime =
    prev === undefined ? timeSeconds : Math.min(prev.bestTimeSeconds, timeSeconds);
  const bestMedal =
    prev === undefined || MEDAL_RANK[medal] > MEDAL_RANK[prev.medal]
      ? medal
      : prev.medal;
  records[courseId] = { bestTimeSeconds: bestTime, medal: bestMedal };
  try {
    localStorage.setItem(TRAINING_RECORDS_KEY, JSON.stringify(records));
  } catch {
    // ignore
  }
  if (medal !== 'none') {
    unlockAchievement('training_medalist');
  }
  const allGold = TRAINING_COURSES.every((c) => records[c.id]?.medal === 'gold');
  if (allGold) {
    unlockAchievement('training_all_gold');
  }
  return records;
}

export function loadFeedbackEntries(): FeedbackEntry[] {
  try {
    const raw = localStorage.getItem(FEEDBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as FeedbackEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveFeedbackEntry(entry: Omit<FeedbackEntry, 'id' | 'createdAt'>): FeedbackEntry[] {
  const list = loadFeedbackEntries();
  const next: FeedbackEntry = {
    ...entry,
    id: `fb_${Date.now()}_${Math.floor(Math.random() * 9999)}`,
    createdAt: new Date().toISOString(),
  };
  const updated = [next, ...list].slice(0, 50);
  try {
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(updated));
  } catch {
    // ignore
  }
  return updated;
}
