import { createHash } from 'crypto';

/**
 * Convert an application chunk identifier (currently a Prisma CUID) into a
 * deterministic UUID accepted by Qdrant. Keep the original ID in payload.chunkId.
 */
export function vectorPointId(chunkId: string): string {
  const hex = createHash('sha256').update(chunkId).digest('hex').slice(0, 32);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
