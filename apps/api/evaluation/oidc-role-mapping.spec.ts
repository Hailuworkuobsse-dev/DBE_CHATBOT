import { OidcService } from '../src/auth/oidc.service';

describe('OIDC role mapping', () => {
  const service = new OidcService({} as any, {} as any);
  const previousAdmin = process.env.OIDC_ADMIN_GROUP;
  const previousReviewer = process.env.OIDC_REVIEWER_GROUP;

  afterEach(() => {
    if (previousAdmin === undefined) delete process.env.OIDC_ADMIN_GROUP;
    else process.env.OIDC_ADMIN_GROUP = previousAdmin;
    if (previousReviewer === undefined) delete process.env.OIDC_REVIEWER_GROUP;
    else process.env.OIDC_REVIEWER_GROUP = previousReviewer;
  });

  it('defaults to STAFF without explicit trusted group mapping', () => {
    delete process.env.OIDC_ADMIN_GROUP;
    delete process.env.OIDC_REVIEWER_GROUP;
    expect((service as any).mapRole({ role: 'ADMIN', groups: ['dbe-users'] })).toBe('STAFF');
  });

  it('maps only exact configured administrator group membership', () => {
    process.env.OIDC_ADMIN_GROUP = 'dbe-platform-admins';
    expect((service as any).mapRole({ groups: ['dbe-platform-admins'] })).toBe('ADMIN');
    expect((service as any).mapRole({ groups: ['not-dbe-platform-admins'] })).toBe('STAFF');
  });

  it('maps reviewer only from the exact configured reviewer group', () => {
    process.env.OIDC_REVIEWER_GROUP = 'dbe-knowledge-reviewers';
    expect((service as any).mapRole({ groups: ['dbe-knowledge-reviewers'] })).toBe('REVIEWER');
  });
});
