import { describe, expect, it } from 'vitest';
import { BLAST_RADIUS, FUSE_SECONDS, blastStrength } from '../src/dog';

describe('dynamit på Kåda', () => {
  it('har 3 sekunders stubin', () => {
    expect(FUSE_SECONDS).toBe(3);
  });
  it('tryckvågen avtar med avståndet', () => {
    const near = blastStrength(0.5, true);
    const mid = blastStrength(3, true);
    const far = blastStrength(BLAST_RADIUS - 0.5, true);
    expect(near).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(far);
    expect(blastStrength(BLAST_RADIUS + 1, true)).toBe(0);
    expect(near).toBeLessThanOrEqual(1);
  });
  it('väggar dämpar tryckvågen', () => {
    expect(blastStrength(2, false)).toBeLessThan(blastStrength(2, true) * 0.5);
  });
});
