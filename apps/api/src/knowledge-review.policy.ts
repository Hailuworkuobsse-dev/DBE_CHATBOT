import { BadRequestException, ForbiddenException } from '@nestjs/common';

export function assertIndependentReview(
  entry: { status: string; createdBy: string | null },
  reviewerRef: string,
): void {
  if (entry.status !== 'IN_REVIEW') {
    throw new BadRequestException('Only entries submitted for review can be reviewed');
  }
  if (entry.createdBy && entry.createdBy === reviewerRef) {
    throw new ForbiddenException('A contributor cannot review their own knowledge submission');
  }
}
