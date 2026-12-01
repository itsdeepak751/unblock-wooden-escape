/**
 * SaveManager — versioned local persistence with corruption recovery.
 * Uses localStorage when available and falls back to in-memory storage.
 */

export const SCHEMA_VERSION = 2;
export const SAVE_KEY = 'unblock.wooden-escape.save';

export function createDefaultSave() {
  return {
    version: SCHEMA_VERSION,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    settings: {
      sound: true,
      volume: 0.65,
      reducedMotion: false,
      hintsPerLevel: 3,
    },
    progress: {
      unlocked: 1,
      levels: {},
      lastPlayed: null,
    },
    stats: {
      gamesStarted: 0,
      gamesWon: 0,
      totalMoves: 0,
      playTimeMs: 0,
      hintsUsed: 0,
      undos: 0,
      restarts: 0,
      noHintWins: 0,
      fastWins: 0,
      dailyCompletions: 0,
      lastDailyDate: null,
      dailyStreak: 0,
    },
    achievements: {},
    customPuzzles: [],
    daily: {},
  };
}

class MemoryStorage {
  constructor() { this.map = new Map(); }
  getItem(key) { return this.map.has(key) ? this.map.get(key) : null; }
  setItem(key, value) { this.map.set(key, String(value)); }
  removeItem(key) { this.map.delete(key); }
}

function safeStorage() {
  try {
    if (typeof localStorage === 'undefined') return new MemoryStorage();
    const probe = '__unblock_probe__';
    localStorage.setItem(probe, '1');
    localStorage.removeItem(probe);
    return localStorage;
  } catch {
    return new MemoryStorage();
  }
}

const num = (value, fallback = 0) => (Number.isFinite(Number(value)) ? Number(value) : fallback);
const int = (value, fallback = 0) => Math.max(0, Math.floor(num(value, fallback)));
const clamp01 = (value, fallback = 0.65) => Math.min(1, Math.max(0, num(value, fallback)));

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function sanitizeDaily(raw, defaults) {
  const out = {};
  for (const [key, value] of Object.entries(asObject(raw))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const v = asObject(value);
    out[key] = {
      completed: Boolean(v.completed),
      stars: Math.min(3, int(v.stars)),
      moves: int(v.moves),
      timeMs: int(v.timeMs),
      completedAt: typeof v.completedAt === 'string' ? v.completedAt : null,
    };
  }
  return out;
}

/** Clean an untrusted save into a complete, safe structure. */
export function sanitizeSave(raw) {
  const defaults = createDefaultSave();
  const data = asObject(raw);
  const settings = asObject(data.settings);
  const progress = asObject(data.progress);
  const stats = asObject(data.stats);

  const levels = {};
  for (const [key, value] of Object.entries(asObject(progress.levels))) {
    const id = Number(key);
    if (!Number.isInteger(id) || id < 1 || id > 100) continue;
    const v = asObject(value);
    levels[id] = {
      stars: Math.min(3, int(v.stars)),
      bestMoves: v.bestMoves == null ? null : int(v.bestMoves),
      bestTimeMs: v.bestTimeMs == null ? null : int(v.bestTimeMs),
      hintsUsed: int(v.hintsUsed),
      completedAt: typeof v.completedAt === 'string' ? v.completedAt : null,
    };
  }

  const customPuzzles = (Array.isArray(data.customPuzzles) ? data.customPuzzles : [])
    .filter((p) => p && typeof p === 'object' && p.level && typeof p.level === 'object')
    .slice(0, 40)
    .map((p, i) => ({
      id: typeof p.id === 'string' ? p.id : `custom-${i}`,
      name: String(p.name || `Custom ${i + 1}`).slice(0, 42),
      level: p.level,
      createdAt: typeof p.createdAt === 'string' ? p.createdAt : new Date().toISOString(),
    }));

  const achievements = {};
  for (const [key, value] of Object.entries(asObject(data.achievements))) {
    if (typeof value === 'string') achievements[key] = value;
  }

  let unlocked = Math.max(1, Math.min(100, int(progress.unlocked, 1)));
  // Unlocked can never be further than one past the highest completed level.
  const completed = Object.keys(levels).map(Number).sort((a, b) => a - b);
  const highest = completed.length ? completed[completed.length - 1] : 0;
  unlocked = Math.max(1, Math.min(unlocked, Math.min(100, highest + 1)));

  return {
    ...defaults,
    version: SCHEMA_VERSION,
    createdAt: typeof data.createdAt === 'string' ? data.createdAt : defaults.createdAt,
    updatedAt: new Date().toISOString(),
    settings: {
      sound: settings.sound !== false,
      volume: clamp01(settings.volume, defaults.settings.volume),
      reducedMotion: Boolean(settings.reducedMotion),
      hintsPerLevel: Math.min(9, Math.max(0, int(settings.hintsPerLevel, 3))),
    },
    progress: {
      unlocked,
      levels,
      lastPlayed: progress.lastPlayed == null ? null : Math.max(1, Math.min(100, int(progress.lastPlayed, 1))),
    },
    stats: {
      gamesStarted: int(stats.gamesStarted),
      gamesWon: int(stats.gamesWon),
      totalMoves: int(stats.totalMoves),
      playTimeMs: int(stats.playTimeMs),
      hintsUsed: int(stats.hintsUsed),
      undos: int(stats.undos),
      restarts: int(stats.restarts),
      noHintWins: int(stats.noHintWins),
      fastWins: int(stats.fastWins),
      dailyCompletions: int(stats.dailyCompletions),
      lastDailyDate: typeof stats.lastDailyDate === 'string' ? stats.lastDailyDate : null,
      dailyStreak: int(stats.dailyStreak),
    },
    achievements,
    customPuzzles,
    daily: sanitizeDaily(data.daily, defaults.daily),
  };
}

/** Migrate older saves. v1 lacked stats/daily; key shapes were compatible. */
export function migrateSave(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const version = int(raw.version, 1);
  if (version > SCHEMA_VERSION) return sanitizeSave(raw);
  const migrated = { ...raw };
  if (version < 2) {
    migrated.version = 2;
    migrated.stats = raw.stats || {};
    migrated.daily = raw.daily || {};
    migrated.achievements = raw.achievements || {};
    migrated.customPuzzles = raw.customPuzzles || [];
  }
  return sanitizeSave(migrated);
}

export class SaveManager {
  constructor({ storage, key = SAVE_KEY, totalLevels = 100 } = {}) {
    this.storage = storage || safeStorage();
    this.key = key;
    this.totalLevels = totalLevels;
    this.recovered = false;
    this.data = this.load();
  }

  load() {
    this.recovered = false;
    let raw = null;
    try {
      raw = this.storage.getItem(this.key);
    } catch {
      raw = null;
    }
    if (!raw) return createDefaultSave();

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.recovered = true;
      this.backupCorrupt(raw);
      return createDefaultSave();
    }
    if (!parsed || typeof parsed !== 'object' || (!parsed.progress && !parsed.settings && !parsed.version)) {
      this.recovered = true;
      this.backupCorrupt(raw);
      return createDefaultSave();
    }
    try {
      const data = migrateSave(parsed);
      if (!data) throw new Error('Migration failed');
      return data;
    } catch {
      this.recovered = true;
      this.backupCorrupt(raw);
      return createDefaultSave();
    }
  }

  backupCorrupt(raw) {
    try {
      this.storage.setItem(`${this.key}.corrupt.${Date.now()}`, raw);
    } catch {
      /* storage may be unavailable; nothing else to do */
    }
  }

  save() {
    this.data.version = SCHEMA_VERSION;
    this.data.updatedAt = new Date().toISOString();
    try {
      this.storage.setItem(this.key, JSON.stringify(this.data));
    } catch {
      // Quota or private-mode failure: keep running with in-memory state.
    }
    return this.data;
  }

  update(mutator) {
    mutator(this.data);
    return this.save();
  }

  get settings() { return this.data.settings; }
  get progress() { return this.data.progress; }
  get stats() { return this.data.stats; }

  completeLevel(levelId, { stars = 1, moves = 0, timeMs = 0, hintsUsed = 0 } = {}) {
    const id = Number(levelId);
    if (!Number.isInteger(id) || id < 1 || id > this.totalLevels) return this.data;
    const level = this.data.progress.levels[id];
    const now = new Date().toISOString();
    if (!level) {
      this.data.progress.levels[id] = {
        stars: Math.min(3, Math.max(1, stars)),
        bestMoves: moves || null,
        bestTimeMs: timeMs || null,
        hintsUsed,
        completedAt: now,
      };
    } else {
      level.stars = Math.max(level.stars, Math.min(3, Math.max(1, stars)));
      level.bestMoves = level.bestMoves == null ? (moves || null) : Math.min(level.bestMoves, moves || level.bestMoves);
      level.bestTimeMs = level.bestTimeMs == null ? (timeMs || null) : Math.min(level.bestTimeMs, timeMs || level.bestTimeMs);
      level.hintsUsed = Math.min(level.hintsUsed ?? 99, hintsUsed);
    }
    if (id === this.data.progress.unlocked && id < this.totalLevels) {
      this.data.progress.unlocked = id + 1;
    } else if (id > this.data.progress.unlocked) {
      this.data.progress.unlocked = Math.min(this.totalLevels, id + 1);
    }
    this.data.progress.lastPlayed = id;
    this.data.stats.gamesWon += 1;
    this.data.stats.totalMoves += moves;
    if (hintsUsed === 0) this.data.stats.noHintWins += 1;
    if (timeMs > 0 && timeMs < 30000) this.data.stats.fastWins += 1;
    return this.save();
  }

  /** Returns true when this is the first completion of the day. */
  recordDaily(dateKeyValue, { stars = 1, moves = 0, timeMs = 0 } = {}) {
    const key = dateKeyValue;
    const existing = this.data.daily[key];
    if (!existing?.completed) {
      this.data.daily[key] = {
        completed: true,
        stars: Math.min(3, Math.max(1, stars)),
        moves,
        timeMs,
        completedAt: new Date().toISOString(),
      };
      const last = this.data.stats.lastDailyDate;
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
      if (last === key) {
        // already counted
      } else if (last === yKey) {
        this.data.stats.dailyStreak += 1;
      } else {
        this.data.stats.dailyStreak = 1;
      }
      this.data.stats.lastDailyDate = key;
      this.data.stats.dailyCompletions += 1;
      this.save();
      return true;
    }
    existing.stars = Math.max(existing.stars, stars);
    existing.moves = existing.moves ? Math.min(existing.moves, moves) : moves;
    existing.timeMs = existing.timeMs ? Math.min(existing.timeMs, timeMs) : timeMs;
    this.save();
    return false;
  }

  recordStat(key, amount = 1) {
    if (typeof this.data.stats[key] === 'number') {
      this.data.stats[key] += amount;
      return this.save();
    }
    return this.data;
  }

  saveCustomPuzzle({ id, name, level }) {
    const now = new Date().toISOString();
    const existing = id ? this.data.customPuzzles.find((p) => p.id === id) : null;
    if (existing) {
      existing.name = name;
      existing.level = level;
      existing.updatedAt = now;
    } else {
      this.data.customPuzzles.unshift({
        id: id || `custom-${Date.now().toString(36)}`,
        name,
        level,
        createdAt: now,
        updatedAt: now,
      });
      if (this.data.customPuzzles.length > 40) this.data.customPuzzles.length = 40;
    }
    return this.save();
  }

  deleteCustomPuzzle(id) {
    this.data.customPuzzles = this.data.customPuzzles.filter((p) => p.id !== id);
    return this.save();
  }

  resetProgress() {
    const settings = { ...this.data.settings };
    const customPuzzles = [...this.data.customPuzzles];
    this.data = createDefaultSave();
    this.data.settings = { ...settings };
    this.data.customPuzzles = customPuzzles;
    return this.save();
  }

  resetAll() {
    this.data = createDefaultSave();
    return this.save();
  }

  exportBackup() {
    return JSON.stringify({
      app: 'UNBLOCK: Wooden Escape',
      schema: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      save: this.data,
    }, null, 2);
  }

  importBackup(text) {
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, error: 'That file is not valid JSON.' };
    }
    const candidate = parsed?.save && typeof parsed.save === 'object' ? parsed.save : parsed;
    if (!candidate || typeof candidate !== 'object' || (!candidate.progress && !candidate.settings)) {
      return { ok: false, error: 'This does not look like an UNBLOCK backup.' };
    }
    const version = int(candidate.version, 0);
    if (version > SCHEMA_VERSION) {
      return { ok: false, error: `Backup was made by a newer version (schema ${version}).` };
    }
    try {
      this.data = migrateSave(candidate);
      this.save();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Backup could not be read.' };
    }
  }
}
