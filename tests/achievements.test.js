import { describe, it, expect } from 'vitest';
import { createDefaultSave } from '../src/storage/SaveManager.js';
import { ACHIEVEMENTS, evaluateAchievements, totalStars } from '../src/game/achievements.js';

describe('Achievements', () => {
  it('unlocks nothing on a fresh save', () => {
    const save = createDefaultSave();
    expect(evaluateAchievements(save)).toEqual([]);
    expect(Object.keys(save.achievements)).toHaveLength(0);
  });

  it('unlocks the first win, no-hint and speed badges together', () => {
    const save = createDefaultSave();
    save.stats.gamesWon = 1;
    save.stats.noHintWins = 1;
    save.stats.fastWins = 1;
    const unlocked = evaluateAchievements(save).map((a) => a.id);
    expect(unlocked).toContain('first-win');
    expect(unlocked).toContain('no-hint');
    expect(unlocked).toContain('speed');
    expect(save.achievements['first-win']).toBeTruthy();
  });

  it('never unlocks the same achievement twice', () => {
    const save = createDefaultSave();
    save.stats.gamesWon = 20;
    const first = evaluateAchievements(save);
    expect(first.map((a) => a.id)).toContain('ten-wins');
    const second = evaluateAchievements(save);
    expect(second).toEqual([]);
  });

  it('counts stars and unlocks the author badge', () => {
    const save = createDefaultSave();
    save.progress.levels[1] = { stars: 3 };
    save.progress.levels[2] = { stars: 2 };
    expect(totalStars(save)).toBe(5);
    save.customPuzzles.push({ id: 'custom-1', name: 'Mine', level: {} });
    expect(evaluateAchievements(save).map((a) => a.id)).toContain('author');
  });

  it('defines unique ids and safe check functions', () => {
    expect(new Set(ACHIEVEMENTS.map((a) => a.id)).size).toBe(ACHIEVEMENTS.length);
    for (const achievement of ACHIEVEMENTS) {
      expect(() => achievement.check(createDefaultSave())).not.toThrow();
    }
  });
});
