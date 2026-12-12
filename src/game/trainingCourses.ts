import type { TrainingCourseId, TrainingHudSnapshot, TrainingMedal } from './types';

export interface TrainingCourseDef {
  id: TrainingCourseId;
  title: string;
  subtitle: string;
  moveFocus: string;
  startPos: { x: number; y: number; z: number; yaw: number };
  startGate: { x: number; y: number; z: number; radius: number };
  finishGate: { x: number; y: number; z: number; radius: number };
  goldSec: number;
  silverSec: number;
  bronzeSec: number;
}

export const TRAINING_COURSES: TrainingCourseDef[] = [
  {
    id: 'sprint_jump',
    title: 'Sprint & Jump',
    subtitle: 'Courtyard straightaway dash & gap leap across central concrete lanes.',
    moveFocus: 'Shift Sprint + Space Jump',
    startPos: { x: 0, y: 0, z: 10.5, yaw: 0 },
    startGate: { x: 0, y: 0, z: 8.5, radius: 2.2 },
    finishGate: { x: 0, y: 0, z: -26.0, radius: 2.4 },
    goldSec: 6.5,
    silverSec: 9.5,
    bronzeSec: 14.0,
  },
  {
    id: 'vault',
    title: 'Vault Hurdles',
    subtitle: 'Chain clean speed-vaults over courtyard low concrete barriers.',
    moveFocus: 'Space / V Vault at speed',
    startPos: { x: -2.1, y: 0, z: 2.5, yaw: 0 },
    startGate: { x: -2.1, y: 0, z: 0.5, radius: 2.0 },
    finishGate: { x: -2.1, y: 0, z: -18.5, radius: 2.2 },
    goldSec: 4.8,
    silverSec: 7.5,
    bronzeSec: 12.0,
  },
  {
    id: 'roll',
    title: 'Air-Roll Drop',
    subtitle: 'Drop off the east elevated deck and cushion the impact into a breakfall roll.',
    moveFocus: 'Tap Q / C within 0.24s before impact',
    startPos: { x: 15.6, y: 2.68, z: -5.5, yaw: Math.PI / 2 },
    startGate: { x: 14.6, y: 2.68, z: -5.5, radius: 1.8 },
    finishGate: { x: 9.2, y: 0.0, z: -5.5, radius: 2.2 },
    goldSec: 4.5,
    silverSec: 7.0,
    bronzeSec: 11.5,
  },
  {
    id: 'mantle_shimmy',
    title: 'Mantle / Hang / Shimmy',
    subtitle: 'Catch the mantle wall ledge, pull up cleanly, and traverse the courtyard deck.',
    moveFocus: 'E / Space Hang -> W Mantle',
    startPos: { x: 0.0, y: 0.0, z: -8.0, yaw: 0 },
    startGate: { x: 0.0, y: 0.0, z: -9.8, radius: 2.0 },
    finishGate: { x: 0.0, y: 2.6, z: -20.5, radius: 2.3 },
    goldSec: 8.5,
    silverSec: 13.5,
    bronzeSec: 20.0,
  },
  {
    id: 'pipe',
    title: 'Pipe & Pole Climb',
    subtitle: 'Scale the vertical drainpipe hand-over-hand onto the roof platform.',
    moveFocus: 'E / Jump onto Pipe -> W Climb -> Top Mantle',
    startPos: { x: -3.6, y: 0.0, z: -13.2, yaw: -Math.PI / 2 },
    startGate: { x: -2.8, y: 0.0, z: -13.2, radius: 1.8 },
    finishGate: { x: -1.4, y: 2.6, z: -13.2, radius: 2.1 },
    goldSec: 6.5,
    silverSec: 10.5,
    bronzeSec: 15.5,
  },
  {
    id: 'ladder',
    title: 'Ladder Ascent',
    subtitle: 'Climb the iron wall ladder and reach the upper platform deck.',
    moveFocus: 'W / E Climb Ladder -> Top Mantle',
    startPos: { x: 15.6, y: 0.0, z: -1.5, yaw: 0 },
    startGate: { x: 15.6, y: 0.0, z: -2.8, radius: 1.8 },
    finishGate: { x: 15.6, y: 2.68, z: -6.2, radius: 2.1 },
    goldSec: 6.0,
    silverSec: 9.5,
    bronzeSec: 14.5,
  },
  {
    id: 'fence',
    title: 'Fence Crossing',
    subtitle: 'Scale the chain-link security fence and swing legs cleanly over the top rail.',
    moveFocus: 'E Climb Fence -> W Top Swing Over',
    startPos: { x: -5.2, y: 0.0, z: -3.8, yaw: 0 },
    startGate: { x: -5.2, y: 0.0, z: -5.0, radius: 1.8 },
    finishGate: { x: -5.2, y: 0.0, z: -8.6, radius: 2.1 },
    goldSec: 5.5,
    silverSec: 8.5,
    bronzeSec: 13.0,
  },
];

export interface TrainingRunState {
  course: TrainingCourseDef;
  started: boolean;
  finished: boolean;
  timeSeconds: number;
  earnedMedal: TrainingMedal;
  bestTimeSeconds: number | null;
}

export function getTrainingCourse(id: TrainingCourseId): TrainingCourseDef {
  return TRAINING_COURSES.find((c) => c.id === id) ?? TRAINING_COURSES[0];
}

export function computeTrainingMedal(
  timeSeconds: number,
  course: Pick<TrainingCourseDef, 'goldSec' | 'silverSec' | 'bronzeSec'>,
): TrainingMedal {
  if (timeSeconds <= course.goldSec) return 'gold';
  if (timeSeconds <= course.silverSec) return 'silver';
  if (timeSeconds <= course.bronzeSec) return 'bronze';
  return 'none';
}

export function createTrainingRun(
  courseId: TrainingCourseId,
  bestTimeSeconds: number | null = null,
): TrainingRunState {
  return {
    course: getTrainingCourse(courseId),
    started: false,
    finished: false,
    timeSeconds: 0,
    earnedMedal: 'none',
    bestTimeSeconds,
  };
}

export function stepTrainingRun(
  run: TrainingRunState,
  dt: number,
  playerPos: { x: number; y: number; z: number },
): { justStarted: boolean; justFinished: boolean; medal: TrainingMedal } {
  if (run.finished) {
    return { justStarted: false, justFinished: false, medal: run.earnedMedal };
  }

  let justStarted = false;
  if (!run.started) {
    const sg = run.course.startGate;
    const dStart = Math.hypot(playerPos.x - sg.x, playerPos.z - sg.z);
    if (dStart <= sg.radius && Math.abs(playerPos.y - sg.y) <= 2.2) {
      run.started = true;
      justStarted = true;
    }
    return { justStarted, justFinished: false, medal: 'none' };
  }

  run.timeSeconds += dt;
  const fg = run.course.finishGate;
  const dFin = Math.hypot(playerPos.x - fg.x, playerPos.z - fg.z);
  if (dFin <= fg.radius && Math.abs(playerPos.y - fg.y) <= 2.2) {
    run.finished = true;
    run.earnedMedal = computeTrainingMedal(run.timeSeconds, run.course);
    if (run.bestTimeSeconds === null || run.timeSeconds < run.bestTimeSeconds) {
      run.bestTimeSeconds = run.timeSeconds;
    }
    return { justStarted, justFinished: true, medal: run.earnedMedal };
  }

  return { justStarted, justFinished: false, medal: 'none' };
}

export function buildTrainingHudSnapshot(run: TrainingRunState): TrainingHudSnapshot {
  return {
    courseId: run.course.id,
    courseTitle: run.course.title,
    started: run.started,
    finished: run.finished,
    timeSeconds: run.timeSeconds,
    goldSec: run.course.goldSec,
    silverSec: run.course.silverSec,
    bronzeSec: run.course.bronzeSec,
    earnedMedal: run.earnedMedal,
    bestTimeSeconds: run.bestTimeSeconds,
  };
}
