import { describe, expect, it } from 'vitest';
import { calculateFullCompatibility, calculateResonance } from '../astrology';

describe('calculateFullCompatibility', () => {
  it('returns honest score within 35..99 and exposes reason & highlights', () => {
    const compat = calculateFullCompatibility(
      { element: 'Fuego', life_path_number: 1, archetype: 'El Mago', interests: ['Música', 'Astrología'], intent: 'Citas y Pareja' },
      { element: 'Aire', life_path_number: 5, archetype: 'El Mago', interests: ['Música', 'Cine'], intent: 'Citas y Pareja' }
    );
    expect(compat.score).toBeGreaterThanOrEqual(35);
    expect(compat.score).toBeLessThanOrEqual(99);
    expect(compat.percent).toBe(`${compat.score}%`);
    expect(compat.reason).toContain('Fuego + Aire');
    expect(compat.sharedInterests).toEqual(['Música']);
    expect(calculateResonance(
      { element: 'Fuego', life_path_number: 1, archetype: 'El Mago', interests: ['Música', 'Astrología'], intent: 'Citas y Pareja' },
      { element: 'Aire', life_path_number: 5, archetype: 'El Mago', interests: ['Música', 'Cine'], intent: 'Citas y Pareja' }
    )).toBe(compat.score);
  });

  it('scores harmonious elements higher than clashing elements and drops below 60% for low synergy', () => {
    const high = calculateFullCompatibility(
      { element: 'Fuego', life_path_number: 1, archetype: 'El Mago' },
      { element: 'Aire', life_path_number: 5, archetype: 'El Mago' }
    );
    const low = calculateFullCompatibility(
      { element: 'Fuego', life_path_number: 1, archetype: 'El Mago' },
      { element: 'Agua', life_path_number: 4, archetype: 'La Sacerdotisa' }
    );
    expect(high.score).toBeGreaterThan(low.score);
    expect(low.score).toBeLessThan(60);
    expect(low.score).toBeGreaterThanOrEqual(35);
  });
});
