/** Achievement definitions and evaluation. Pure functions over the save. */

export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First Cut', desc: 'Complete your first puzzle', icon: 'trophy', check: (s) => s.stats.gamesWon >= 1 },
  { id: 'ten-wins', name: 'Woodworker', desc: 'Complete 10 puzzles', icon: 'moves', check: (s) => s.stats.gamesWon >= 10 },
  { id: 'fifty-wins', name: 'Joinery Master', desc: 'Complete 50 puzzles', icon: 'trophy', check: (s) => s.stats.gamesWon >= 50 },
  { id: 'hundred-wins', name: 'Grand Cabinetmaker', desc: 'Complete 100 puzzles', icon: 'trophy', check: (s) => s.stats.gamesWon >= 100 },
  { id: 'first-three', name: 'Golden Grain', desc: 'Earn three stars on a level', icon: 'star', check: (s) => countStars(s, 3) >= 1 },
  { id: 'perfect-ten', name: 'Polished Set', desc: 'Earn three stars on 10 levels', icon: 'sparkle', check: (s) => countStars(s, 3) >= 10 },
  { id: 'no-hint', name: 'Unassisted', desc: 'Finish a puzzle without a hint', icon: 'bulb', check: (s) => s.stats.noHintWins >= 1 },
  { id: 'speed', name: 'Quick Hands', desc: 'Finish a puzzle in under 30 seconds', icon: 'timer', check: (s) => s.stats.fastWins >= 1 },
  { id: 'daily-three', name: 'Daily Ritual', desc: 'Complete 3 daily challenges', icon: 'calendar', check: (s) => s.stats.dailyCompletions >= 3 },
  { id: 'streak-seven', name: 'Seven Suns', desc: 'Reach a 7-day daily streak', icon: 'flame', check: (s) => s.stats.dailyStreak >= 7 },
  { id: 'author', name: 'Puzzlewright', desc: 'Save a puzzle in the editor', icon: 'edit', check: (s) => s.customPuzzles.length >= 1 },
  { id: 'expert', name: 'The Hundredth Knot', desc: 'Complete level 100', icon: 'target', check: (s) => Boolean(s.progress.levels[100]) },
];

export function countStars(save, minimum = 0) {
  return Object.values(save.progress.levels).filter((l) => l.stars >= minimum).length;
}

export function totalStars(save) {
  return Object.values(save.progress.levels).reduce((sum, l) => sum + (l.stars || 0), 0);
}

/** Mutates save.achievements, returning newly unlocked definitions. */
export function evaluateAchievements(save) {
  const unlocked = [];
  for (const achievement of ACHIEVEMENTS) {
    if (save.achievements[achievement.id]) continue;
    let passed = false;
    try { passed = achievement.check(save); } catch { passed = false; }
    if (passed) {
      save.achievements[achievement.id] = new Date().toISOString();
      unlocked.push(achievement);
    }
  }
  return unlocked;
}
