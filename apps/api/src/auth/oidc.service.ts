import { Injectable, Logger } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma.service';

/**
 * Lightweight OIDC authorization-code scaffolding for Phase B.
 * Configure OIDC_* env vars against institutional IdP (Azure AD, Keycloak, etc.).
 * When OIDC is not configured, local JWT login remains available.
 */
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
    const params = new URLSearchParams({
      client_id: process.env.OIDC_CLIENT_ID!,
      response_type: 'code',
      scope: process.env.OIDC_SCOPES || 'openid profile email',
      redirect_uri: process.env.OIDC_REDIRECT_URI!,
      state: state || randomBytes(16).toString('hex'),
    });
    return `${authEndpoint}?${params.toString()}`;
  }

  async exchangeCode(code: string) {
    if (!this.isConfigured()) {
      throw new Error('OIDC is not configured');
    }
    const issuer = process.env.OIDC_ISSUER!.replace(/\/$/, '');
    const tokenEndpoint =
      process.env.OIDC_TOKEN_ENDPOINT || `${issuer}/protocol/openid-connect/token`;

    const body = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      client_id: process.env.OIDC_CLIENT_ID!,
      client_secret: process.env.OIDC_CLIENT_SECRET!,
      redirect_uri: process.env.OIDC_REDIRECT_URI!,
    });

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
      // JIT provisioning for SSO users — random unusable local password
      const passwordHash = createHash('sha256')
        .update(randomBytes(32))
        .digest('hex');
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
        metadata: { email, role: user.role },
      },
    });

    return this.auth.issueTokenForUser(user);
  }

  private mapRole(profile: any): string {
    const groups: string[] = profile.groups || profile.roles || [];
    const raw = JSON.stringify(groups).toLowerCase();
    if (raw.includes('admin') || profile.role === 'ADMIN') return 'ADMIN';
    if (raw.includes('reviewer') || profile.role === 'REVIEWER') return 'REVIEWER';
    return 'STAFF';
  }
}
