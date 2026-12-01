import { describe, it, expect } from 'vitest';
import campaignData from '../src/levels/campaign.json';
import dailyData from '../src/levels/daily-pool.json';
import { CAMPAIGN, DAILY_POOL, TOTAL_LEVELS, TIER_LIST, getLevel, getNextLevelId, getDailyPuzzle, getDailyByKey } from '../src/levels/index.js';
import { validateBoard, boardSignature } from '../src/game/Board.js';
import { solveLevel } from '../src/solver/Solver.js';

describe('Campaign data', () => {
  it('contains exactly 100 sequential levels in five tiers of 20', () => {
    expect(campaignData.levels).toHaveLength(100);
    expect(campaignData.version).toBe(1);
    expect(CAMPAIGN).toHaveLength(TOTAL_LEVELS);
    expect(CAMPAIGN.map((l) => l.id)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    expect(TIER_LIST).toHaveLength(5);
    for (const tier of TIER_LIST) {
      expect(CAMPAIGN.filter((l) => l.id >= tier.range[0] && l.id <= tier.range[1])).toHaveLength(20);
    }
  });

  it('has a unique board geometry for every level', () => {
    const signatures = new Set(CAMPAIGN.map((level) => boardSignature(level)));
    expect(signatures.size).toBe(100);
  });

  it('passes structural validation for every level', () => {
    for (const level of CAMPAIGN) {
      expect(validateBoard(level), `level ${level.id} ${level.name}`).toEqual([]);
      expect(level.name.length).toBeGreaterThan(2);
      expect(level.par).toBeGreaterThan(0);
      expect(level.par).toBeLessThanOrEqual(40);
      expect(['right', 'left', 'top', 'bottom']).toContain(level.exit.side);
      expect(level.blocks.filter((b) => b.target)).toHaveLength(1);
    }
  });

  it('varies the exit across all four sides and several positions', () => {
    const sides = new Set(CAMPAIGN.map((level) => level.exit.side));
    expect(sides).toEqual(new Set(['right', 'left', 'top', 'bottom']));
    const exits = new Set(CAMPAIGN.map((level) => `${level.exit.side}:${level.exit.row ?? level.exit.col}`));
    expect(exits.size).toBeGreaterThanOrEqual(6);
    for (const tier of TIER_LIST) {
      const tierSides = new Set(
        CAMPAIGN.filter((l) => l.id >= tier.range[0] && l.id <= tier.range[1]).map((l) => l.exit.side),
      );
      expect(tierSides.size, `${tier.label} tier exit variety`).toBeGreaterThanOrEqual(2);
    }
  });

  it('never places a permanent blocker in the exit lane', () => {
    for (const level of CAMPAIGN) {
      const { side } = level.exit;
      const blockers = side === 'left' || side === 'right'
        ? level.blocks.filter((b) => !b.target && b.orientation === 'h' && b.y === level.exit.row)
        : level.blocks.filter((b) => !b.target && b.orientation === 'v' && b.x === level.exit.col);
      expect(blockers, `level ${level.id}`).toEqual([]);
    }
  });

  it('looks levels up and finds the next id', () => {
    expect(getLevel(1).id).toBe(1);
    expect(getLevel('100').id).toBe(100);
    expect(getLevel(101)).toBeNull();
    expect(getNextLevelId(1)).toBe(2);
    expect(getNextLevelId(100)).toBeNull();
  });
});

describe('Daily pool', () => {
  it('has 45 unique, structurally valid puzzles', () => {
    expect(DAILY_POOL).toHaveLength(45);
    expect(new Set(DAILY_POOL.map((level) => boardSignature(level))).size).toBe(45);
    for (const level of DAILY_POOL) {
      expect(validateBoard(level), level.id).toEqual([]);
    }
  });

  it('maps each date to a stable puzzle and date key', () => {
    const first = getDailyByKey('2026-11-19');
    const second = getDailyByKey('2026-11-19');
    expect(first.poolIndex).toBe(second.poolIndex);
    expect(first.id).toBe(second.id);
    expect(first.dateKey).toBe('2026-11-19');
    expect(getDailyByKey('2026-11-20').dateKey).toBe('2026-11-20');
    const viaDate = getDailyPuzzle(new Date(2026, 10, 19));
    expect(viaDate.poolIndex).toBe(first.poolIndex);
  });

  it('every daily puzzle is solvable at its stored par', () => {
    for (const level of DAILY_POOL) {
      const result = solveLevel(level, { maxNodes: 500000, maxMoves: 80 });
      expect(result.solvable, level.id).toBe(true);
      expect(result.par, `${level.id} par`).toBe(level.par);
    }
  }, 60000);
});
