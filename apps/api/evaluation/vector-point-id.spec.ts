import { vectorPointId } from '../src/vector-point-id';

describe('Qdrant point identifier mapping', () => {
  it('returns a valid UUID for Prisma-style CUIDs', () => {
    const id = vectorPointId('clx1234567890abcdefghijkl');
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('is deterministic and preserves uniqueness for distinct chunk IDs', () => {
    expect(vectorPointId('chunk-a')).toBe(vectorPointId('chunk-a'));
    expect(vectorPointId('chunk-a')).not.toBe(vectorPointId('chunk-b'));
  });
});
