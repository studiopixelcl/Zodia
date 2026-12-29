import { describe, expect, it } from 'vitest';
import { formatActivityStatus, parseAstralPrompts } from '../dating';

describe('dating helpers', () => {
  it('parses at most 3 valid astral prompts and drops blanks', () => {
    const raw = JSON.stringify([
      { id: '1', question: 'Q1', answer: 'A1' },
      { id: '2', question: 'Q2', answer: '   ' },
      { id: '3', question: 'Q3', answer: 'A3' },
      { id: '4', question: 'Q4', answer: 'A4' },
      { id: '5', question: 'Q5', answer: 'A5' }
    ]);
    const parsed = parseAstralPrompts(raw);
    expect(parsed).toHaveLength(3);
    expect(parsed.map((p) => p.id)).toEqual(['1', '3', '4']);
  });

  it('classifies recent activity accurately', () => {
    const twoMinAgo = new Date(Date.now() - 2 * 60_000).toISOString();
    const fiveHoursAgo = new Date(Date.now() - 5 * 3600_000).toISOString();
    const threeDaysAgo = new Date(Date.now() - 3 * 86400_000).toISOString();
    const oldDate = new Date(Date.now() - 20 * 86400_000).toISOString();

    expect(formatActivityStatus(twoMinAgo)?.level).toBe('online');
    expect(formatActivityStatus(fiveHoursAgo)?.level).toBe('today');
    expect(formatActivityStatus(threeDaysAgo)?.level).toBe('week');
    expect(formatActivityStatus(oldDate)).toBeNull();
    expect(formatActivityStatus(null)).toBeNull();
  });
});
