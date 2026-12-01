import campaignData from './campaign.json';
import dailyPoolData from './daily-pool.json';
import { hashString } from '../utils/rng.js';
import { dateKey } from '../utils/dom.js';

export const CAMPAIGN = campaignData.levels;
export const DAILY_POOL = dailyPoolData.levels;
export const TOTAL_LEVELS = CAMPAIGN.length;

export function getLevel(id) {
  return CAMPAIGN.find((level) => level.id === Number(id)) || null;
}

export function getNextLevelId(id) {
  const n = Number(id);
  return n >= 1 && n < TOTAL_LEVELS ? n + 1 : null;
}

/** Deterministic daily puzzle: same date → same puzzle, on every device. */
export function getDailyPuzzle(date = new Date()) {
  const key = dateKey(date);
  const index = hashString(`unblock-daily-${key}`) % DAILY_POOL.length;
  return { ...DAILY_POOL[index], dateKey: key, poolIndex: index };
}

export function getDailyByKey(key) {
  const index = hashString(`unblock-daily-${key}`) % DAILY_POOL.length;
  return { ...DAILY_POOL[index], dateKey: key, poolIndex: index };
}

export const TIER_LIST = [
  { id: 'beginner', label: 'Beginner', range: [1, 20] },
  { id: 'easy', label: 'Easy', range: [21, 40] },
  { id: 'intermediate', label: 'Intermediate', range: [41, 60] },
  { id: 'advanced', label: 'Advanced', range: [61, 80] },
  { id: 'expert', label: 'Expert', range: [81, 100] },
];
