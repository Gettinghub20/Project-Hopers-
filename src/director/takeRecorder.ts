import type { CharacterClipName } from '../game/characterClips';
import type { DirectorCharacterAction } from './types';

export const DIRECTOR_TAKE_SAMPLE_INTERVAL = 0.25;

export function shouldCaptureTakeSample(
  lastSampleT: number,
  lastClip: CharacterClipName | null,
  nextT: number,
  nextClip: CharacterClipName,
  interval = DIRECTOR_TAKE_SAMPLE_INTERVAL,
): boolean {
  if (lastClip === null || lastSampleT < 0) return true;
  if (nextClip !== lastClip && nextT - lastSampleT >= 0.04) return true;
  return nextT - lastSampleT >= interval;
}

export function createEliasTakeKeyframe(
  t: number,
  x: number,
  y: number,
  z: number,
  yaw: number,
  clip: CharacterClipName,
  id = `take_${Math.round(t * 1000)}_${Math.random().toString(36).slice(2, 6)}`,
): DirectorCharacterAction {
  return {
    id,
    t: Math.round(t * 1000) / 1000,
    characterId: 'elias',
    label: 'Elias (Take)',
    variant: 'elias',
    x: Math.round(x * 1000) / 1000,
    y: Math.round(y * 1000) / 1000,
    z: Math.round(z * 1000) / 1000,
    yaw: Math.round(yaw * 10000) / 10000,
    clip,
    visible: true,
    pose: {},
  };
}

export function mergeTakeKeyframes(
  existing: readonly DirectorCharacterAction[],
  recorded: readonly DirectorCharacterAction[],
  minT: number,
  maxT: number,
): DirectorCharacterAction[] {
  const kept = existing.filter((act) => {
    if (act.characterId !== 'elias') return true;
    return act.t < minT - 0.001 || act.t > maxT + 0.001;
  });
  return [...kept, ...recorded].sort((a, b) => a.t - b.t);
}
