import { Injectable, UnauthorizedException, ConflictException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '../prisma.service';

export type AuthUser = {
  id: string;
  email: string;
  displayName: string;
  role: string;
  department?: string | null;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(input: {
    email: string;
    password: string;
    displayName: string;
    role?: 'STAFF' | 'REVIEWER' | 'ADMIN';
    department?: string;
  }) {
    const existing = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(input.password, 12);
    const user = await this.prisma.user.create({
      data: {
        email: input.email.toLowerCase(),
        passwordHash,
        displayName: input.displayName,
        role: input.role || 'STAFF',
        department: input.department,
      },
    });

    await this.prisma.auditEvent.create({
      data: {
        actorRef: user.id,
        action: 'USER_REGISTER',
        resource: 'User',
        resourceId: user.id,
        metadata: { role: user.role },
      },
    });

    return this.tokenResponse(user);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase() } });
    if (!user || !user.isActive) throw new UnauthorizedException('Invalid credentials');
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) throw new UnauthorizedException('Invalid credentials');

    await this.prisma.auditEvent.create({
      data: {
        actorRef: user.id,
        action: 'USER_LOGIN',
        resource: 'User',
        resourceId: user.id,
      },
    });

    return this.tokenResponse(user);
  }

  /** Used by OIDC JIT login path */
  issueTokenForUser(user: {
    id: string;
    email: string;
    displayName: string;
    role: string;
    department?: string | null;
  }) {
    return this.tokenResponse(user);
  }

  async validateUser(userId: string): Promise<AuthUser | null> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.isActive) return null;
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      department: user.department,
    };
  }

  private tokenResponse(user: {
    id: string;
    email: string;
    displayName: string;
    role: string;
    department?: string | null;
  }) {
    const payload = { sub: user.id, email: user.email, role: user.role, department: user.department };
    return {
      accessToken: this.jwt.sign(payload),
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        department: user.department,
      },
    };
  }
}
