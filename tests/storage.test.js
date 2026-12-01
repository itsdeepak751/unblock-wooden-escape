import { describe, it, expect, beforeEach } from 'vitest';
import {
  SaveManager,
  SCHEMA_VERSION,
  SAVE_KEY,
  createDefaultSave,
  sanitizeSave,
  migrateSave,
} from '../src/storage/SaveManager.js';

class FakeStorage {
  constructor(seed = {}) {
    this.map = new Map(Object.entries(seed));
  }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
  keys() { return [...this.map.keys()]; }
}

describe('SaveManager', () => {
  let storage;
  let save;

  beforeEach(() => {
    storage = new FakeStorage();
    save = new SaveManager({ storage });
  });

  it('creates a complete default save on first launch', () => {
    expect(save.data.version).toBe(SCHEMA_VERSION);
    expect(save.progress.unlocked).toBe(1);
    expect(save.stats.gamesWon).toBe(0);
    expect(save.settings.sound).toBe(true);
    expect(save.data.customPuzzles).toEqual([]);
  });

  it('records a completion, best score and unlocks the next level', () => {
    save.completeLevel(1, { stars: 2, moves: 5, timeMs: 4200, hintsUsed: 1 });
    expect(save.progress.levels[1]).toMatchObject({ stars: 2, bestMoves: 5, bestTimeMs: 4200 });
    expect(save.progress.unlocked).toBe(2);
    expect(save.stats.gamesWon).toBe(1);

    save.completeLevel(1, { stars: 3, moves: 3, timeMs: 900, hintsUsed: 0 });
    expect(save.progress.levels[1]).toMatchObject({ stars: 3, bestMoves: 3, bestTimeMs: 900 });
    expect(save.stats.gamesWon).toBe(2);
    expect(save.stats.gamesStarted).toBe(0);
  });

  it('ignores out-of-range level ids', () => {
    save.completeLevel(101, { stars: 3 });
    save.completeLevel(0, { stars: 3 });
    expect(Object.keys(save.progress.levels)).toHaveLength(0);
    expect(save.stats.gamesWon).toBe(0);
  });

  it('keeps the best daily result and counts the streak once per day', () => {
    const today = '2026-03-10';
    expect(save.recordDaily(today, { stars: 2, moves: 9, timeMs: 5000 })).toBe(true);
    expect(save.stats.dailyStreak).toBe(1);
    expect(save.data.daily[today]).toMatchObject({ completed: true, stars: 2, moves: 9 });

    expect(save.recordDaily(today, { stars: 1, moves: 12, timeMs: 9000 })).toBe(false);
    expect(save.data.daily[today].stars).toBe(2);
    expect(save.data.daily[today].moves).toBe(9);
    expect(save.stats.dailyStreak).toBe(1);
    expect(save.stats.dailyCompletions).toBe(1);
  });

  it('persists and reloads through storage', () => {
    save.completeLevel(2, { stars: 3, moves: 4 });
    save.data.settings.sound = false;
    save.save();

    const reloaded = new SaveManager({ storage });
    expect(reloaded.progress.levels[2].stars).toBe(3);
    expect(reloaded.progress.unlocked).toBe(3);
    expect(reloaded.settings.sound).toBe(false);
  });

  it('recovers from malformed JSON and keeps a corrupt backup', () => {
    const badStorage = new FakeStorage({ [SAVE_KEY]: '{"version":2,' });
    const manager = new SaveManager({ storage: badStorage });
    expect(manager.recovered).toBe(true);
    expect(manager.progress.unlocked).toBe(1);
    const backups = badStorage.keys().filter((key) => key.startsWith(`${SAVE_KEY}.corrupt.`));
    expect(backups).toHaveLength(1);
    expect(badStorage.getItem(backups[0])).toContain('"version":2');
  });

  it('recovers from structurally empty saves', () => {
    const badStorage = new FakeStorage({ [SAVE_KEY]: 'null' });
    const manager = new SaveManager({ storage: badStorage });
    expect(manager.recovered).toBe(true);
    expect(manager.data.stats.gamesWon).toBe(0);
  });

  it('sanitizes hostile save data', () => {
    const clean = sanitizeSave({
      version: 2,
      settings: { sound: 'yes', volume: 17, reducedMotion: 1, hintsPerLevel: 99 },
      progress: {
        unlocked: 999,
        levels: {
          1: { stars: 99, bestMoves: -4, bestTimeMs: 'x', hintsUsed: -2 },
          999: { stars: 3 },
          nope: { stars: 3 },
        },
      },
      stats: { gamesWon: -5, totalMoves: '12' },
      customPuzzles: [{ name: 'x', level: { blocks: [] } }, 'bad'],
      daily: { '2026-01-01': { completed: 1, stars: 8, moves: -2 } },
      achievements: { a: 123, b: '2026-01-01T00:00:00.000Z' },
    });
    expect(clean.settings).toEqual({ sound: true, volume: 1, reducedMotion: true, hintsPerLevel: 9 });
    expect(clean.progress.levels[1]).toMatchObject({ stars: 3, bestMoves: 0, hintsUsed: 0 });
    expect(clean.progress.levels[999]).toBeUndefined();
    expect(clean.progress.levels.nope).toBeUndefined();
    expect(clean.stats.gamesWon).toBe(0);
    expect(clean.stats.totalMoves).toBe(12);
    expect(clean.customPuzzles).toHaveLength(1);
    expect(clean.daily['2026-01-01']).toMatchObject({ completed: true, stars: 3, moves: 0 });
    expect(clean.achievements).toEqual({ b: '2026-01-01T00:00:00.000Z' });
    expect(clean.progress.unlocked).toBe(2);
  });

  it('migrates a v1 save', () => {
    const migrated = migrateSave({
      version: 1,
      settings: { sound: false },
      progress: { unlocked: 2, levels: { 1: { stars: 2, bestMoves: 6 } } },
    });
    expect(migrated.version).toBe(2);
    expect(migrated.progress.unlocked).toBe(2);
    expect(migrated.progress.levels[1].stars).toBe(2);
    expect(migrated.stats).toBeTruthy();
    expect(migrated.daily).toEqual({});
  });

  it('exports and imports a full backup', () => {
    save.completeLevel(4, { stars: 3, moves: 7 });
    save.update((s) => { s.settings.reducedMotion = true; });
    const text = save.exportBackup();
    expect(JSON.parse(text).save.version).toBe(SCHEMA_VERSION);

    const fresh = new SaveManager({ storage: new FakeStorage() });
    const result = fresh.importBackup(text);
    expect(result.ok).toBe(true);
    expect(fresh.progress.levels[4].stars).toBe(3);
    expect(fresh.settings.reducedMotion).toBe(true);
  });

  it('refuses invalid or newer backups', () => {
    const fresh = new SaveManager({ storage: new FakeStorage() });
    expect(fresh.importBackup('not json').ok).toBe(false);
    expect(fresh.importBackup('{"hello":"world"}').ok).toBe(false);
    expect(fresh.importBackup(JSON.stringify({ save: { version: SCHEMA_VERSION + 1, progress: {} } })).ok).toBe(false);
  });

  it('resets progress while keeping settings and custom puzzles', () => {
    save.completeLevel(3, { stars: 3 });
    save.update((s) => { s.settings.sound = false; });
    save.saveCustomPuzzle({ id: 'custom-1', name: 'Keep me', level: { cols: 6, rows: 6, blocks: [] } });
    save.resetProgress();
    expect(Object.keys(save.progress.levels)).toHaveLength(0);
    expect(save.progress.unlocked).toBe(1);
    expect(save.settings.sound).toBe(false);
    expect(save.data.customPuzzles).toHaveLength(1);

    save.resetAll();
    expect(save.settings.sound).toBe(true);
    expect(save.data.customPuzzles).toHaveLength(0);
  });

  it('replaces an existing custom puzzle instead of duplicating it', () => {
    save.saveCustomPuzzle({ id: 'custom-1', name: 'One', level: { cols: 6, rows: 6, par: 1, blocks: [] } });
    save.saveCustomPuzzle({ id: 'custom-1', name: 'One edited', level: { cols: 6, rows: 6, par: 2, blocks: [] } });
    expect(save.data.customPuzzles).toHaveLength(1);
    expect(save.data.customPuzzles[0].name).toBe('One edited');
    expect(save.data.customPuzzles[0].level.par).toBe(2);
  });

  it('caps custom puzzles at the documented limit', () => {
    for (let i = 0; i < 45; i += 1) {
      save.saveCustomPuzzle({ id: `custom-${i}`, name: `P${i}`, level: { cols: 6, rows: 6, blocks: [] } });
    }
    expect(save.data.customPuzzles).toHaveLength(40);
  });

  it('creates a default save with all expected stat keys', () => {
    const defaults = createDefaultSave();
    for (const key of ['gamesStarted', 'gamesWon', 'totalMoves', 'playTimeMs', 'hintsUsed', 'undos', 'restarts', 'noHintWins', 'fastWins', 'dailyCompletions', 'dailyStreak']) {
      expect(defaults.stats).toHaveProperty(key);
      expect(typeof defaults.stats[key]).toBe('number');
    }
  });
});
