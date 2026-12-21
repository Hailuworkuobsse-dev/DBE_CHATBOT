import { GroundingService } from '../src/grounding.service';
import { resolveRetrievalScope } from '../src/auth/abac';
import {
  detectLanguageScript,
  expandMixedQuery,
  normalizeQuery,
  privacyRiskScore,
} from '../src/language/amharic.normalize';

describe('Phase B ABAC scope', () => {
  it('public principal only sees PUBLIC',
    () => {
      const scope = resolveRetrievalScope(null);
      expect(scope.visibilities).toEqual(['PUBLIC']);
      expect(scope.staff).toBe(false);
    });

  it('staff sees staff-restricted',
    () => {
      const scope = resolveRetrievalScope({ id: '1', role: 'STAFF', department: 'CREDIT' }, { channel: 'STAFF' });
      expect(scope.visibilities).toContain('STAFF_RESTRICTED');
      expect(scope.staff).toBe(true);
    });

  it('admin has full visibility without dept filter by default',
    () => {
      const scope = resolveRetrievalScope({ id: '1', role: 'ADMIN', department: 'DIGITAL' });
      expect(scope.departmentFilter).toBeUndefined();
      expect(scope.visibilities).toEqual(['PUBLIC', 'STAFF_RESTRICTED']);
    });
});

describe('Phase B grounding validator', () => {
  const g = new GroundingService();

  it('abstains with no evidence',
    () => {
      const r = g.validate('q', 'some long answer without support', [], 'en');
      expect(r.grounded).toBe(false);
      expect(r.reason).toBe('NO_EVIDENCE');
    });

  it('blocks approval-style commitments',
    () => {
      const evidence = [
        { chunkId: 'c1', text: 'DBE offers lease financing for machinery.', title: 'FAQ', sourceId: 's1', score: 0.9 },
      ];
      const r = g.validate('can I get a loan', 'You are approved for the loan next week.', evidence, 'en');
      expect(r.grounded).toBe(false);
      expect(r.reason).toBe('UNSUPPORTED_COMMITMENT');
    });

  it('accepts grounded overlap',
    () => {
      const evidence = [
        {
          chunkId: 'c1',
          text: 'Lease financing may support acquisition of machinery and equipment for productive use.',
          title: 'FAQ',
          sourceId: 's1',
          score: 0.8,
        },
      ];
      const answer =
        'Lease financing may support acquisition of machinery and equipment for productive use according to approved materials.';
      const r = g.validate('explain lease financing', answer, evidence, 'en');
      expect(r.grounded).toBe(true);
    });

  it('reranks by score',
    () => {
      const ranked = g.rerank([
        { chunkId: 'a', text: 'a', title: 't', sourceId: 's', score: 0.2 },
        { chunkId: 'b', text: 'b', title: 't', sourceId: 's', score: 0.9 },
      ]);
      expect(ranked[0].chunkId).toBe('b');
    });
});

describe('Phase B Amharic quality helpers', () => {
  it('detects fidel vs mixed',
    () => {
      expect(detectLanguageScript('ስለ ብድር')).toBe('am');
      expect(detectLanguageScript('lease ኪራይ')).toBe('mixed');
      expect(detectLanguageScript('hello')).toBe('en');
    });

  it('expands mixed queries',
    () => {
      const expanded = expandMixedQuery('ኪራይ financing');
      expect(expanded.toLowerCase()).toContain('lease');
    });

  it('normalizes whitespace and fidels punctuation',
    () => {
      expect(normalizeQuery('  hello   world  ')).toBe('hello world');
    });

  it('scores privacy risk',
    () => {
      expect(privacyRiskScore('what is lease financing')).toBe(0);
      expect(privacyRiskScore('my national id 123456789 and account number')).toBeGreaterThan(0);
    });
});
