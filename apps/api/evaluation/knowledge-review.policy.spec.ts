import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { assertIndependentReview } from '../src/knowledge-review.policy';

describe('Independent knowledge review policy', () => {
  it('rejects drafts that were not submitted for review', () => {
    expect(() => assertIndependentReview({ status: 'DRAFT', createdBy: 'author-1' }, 'reviewer-1'))
      .toThrow(BadRequestException);
  });

  it('prevents contributors from reviewing their own submissions', () => {
    expect(() => assertIndependentReview({ status: 'IN_REVIEW', createdBy: 'author-1' }, 'author-1'))
      .toThrow(ForbiddenException);
  });

  it('allows a different reviewer to review a submitted entry', () => {
    expect(() => assertIndependentReview({ status: 'IN_REVIEW', createdBy: 'author-1' }, 'reviewer-1'))
      .not.toThrow();
  });
});
