import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma.service';

/** In-memory PKCE/state store for Phase C. Use Redis in multi-instance deployments. */
const pkceStore = new Map<string, { verifier: string; expires: number }>();

function base64Url(buf: Buffer) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

@Injectable()
export class OidcService {
  private readonly logger = new Logger(OidcService.name);

  constructor(
    private readonly auth: AuthService,
    private readonly prisma: PrismaService,
  ) {}

  isConfigured(): boolean {
    return !!(
      process.env.OIDC_ISSUER &&
      process.env.OIDC_CLIENT_ID &&
      process.env.OIDC_CLIENT_SECRET &&
      process.env.OIDC_REDIRECT_URI
    );
  }

  getAuthorizeUrl(state?: string): string {
    if (!this.isConfigured()) {
      throw new Error('OIDC is not configured');
    }
    const issuer = process.env.OIDC_ISSUER!.replace(/\/$/, '');
    const authEndpoint =
      process.env.OIDC_AUTH_ENDPOINT || `${issuer}/protocol/openid-connect/auth`;

    const st = state || randomBytes(16).toString('hex');
    const verifier = base64Url(randomBytes(32));
    const challenge = base64Url(createHash('sha256').update(verifier).digest());
    pkceStore.set(st, { verifier, expires: Date.now() + 10 * 60 * 1000 });

    const params = new URLSearchParams({
      client_id: process.env.OIDC_CLIENT_ID!,
      response_type: 'code',
      scope: process.env.OIDC_SCOPES || 'openid profile email',
      redirect_uri: process.env.OIDC_REDIRECT_URI!,
      state: st,
      code_challenge: challenge,
      code_challenge_method: 'S256',
    });
    return `${authEndpoint}?${params.toString()}`;
  }

  async exchangeCode(code: string, state?: string) {
    if (!this.isConfigured()) {
      throw new Error('OIDC is not configured');
    }
    const issuer = process.env.OIDC_ISSUER!.replace(/\/$/, '');
    const tokenEndpoint =
      process.env.OIDC_TOKEN_ENDPOINT || `${issuer}/protocol/openid-connect/token`;

    if (!state) throw new Error('OIDC state is required');
    const entry = pkceStore.get(state);
    // Consume state before exchanging the code to prevent replay.
    pkceStore.delete(state);
    if (!entry || entry.expires < Date.now()) {
      throw new Error('OIDC state is invalid, expired, or already used');
    }
    const codeVerifier = entry.verifier;

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: process.env.OIDC_CLIENT_ID!,
      client_secret: process.env.OIDC_CLIENT_SECRET!,
      redirect_uri: process.env.OIDC_REDIRECT_URI!,
    });
    body.set('code_verifier', codeVerifier);

    const tokenRes = await fetch(tokenEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(15000),
    });
    if (!tokenRes.ok) {
      throw new Error(`OIDC token exchange failed: ${tokenRes.status}`);
    }
    const tokens: any = await tokenRes.json();
    const accessToken = tokens.access_token as string;

    const userinfoEndpoint =
      process.env.OIDC_USERINFO_ENDPOINT || `${issuer}/protocol/openid-connect/userinfo`;
    const userRes = await fetch(userinfoEndpoint, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(15000),
    });
    if (!userRes.ok) {
      throw new Error(`OIDC userinfo failed: ${userRes.status}`);
    }
    const profile: any = await userRes.json();
    const email = String(profile.email || profile.preferred_username || '').toLowerCase();
    if (!email) {
      throw new Error('OIDC profile did not include email');
    }

    const displayName = String(profile.name || profile.preferred_username || email);
    const department = profile.department || profile.dept || null;
    const role = this.mapRole(profile);

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      const passwordHash = createHash('sha256').update(randomBytes(32)).digest('hex');
      user = await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          displayName,
          role: role as any,
          department,
        },
      });
      this.logger.log(`OIDC JIT provisioned user ${email} as ${role}`);
    } else if (!user.isActive) {
      throw new Error('User is inactive');
    }

    await this.prisma.auditEvent.create({
      data: {
        actorRef: user.id,
        action: 'OIDC_LOGIN',
        resource: 'User',
        resourceId: user.id,
        metadata: { email, role: user.role, pkce: !!codeVerifier },
      },
    });

    return this.auth.issueTokenForUser(user);
  }

  private mapRole(profile: any): string {
    const groups: string[] = Array.isArray(profile.groups)
      ? profile.groups.map((group: unknown) => String(group))
      : Array.isArray(profile.roles)
        ? profile.roles.map((role: unknown) => String(role))
        : [];
    const adminGroup = process.env.OIDC_ADMIN_GROUP;
    const reviewerGroup = process.env.OIDC_REVIEWER_GROUP;
    // Never infer privileged roles from substring matches or arbitrary profile.role claims.
    if (adminGroup && groups.includes(adminGroup)) return 'ADMIN';
    if (reviewerGroup && groups.includes(reviewerGroup)) return 'REVIEWER';
    return 'STAFF';
  }
}
