import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  Res,
  UseGuards,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';
import { Response } from 'express';
import { AuthService } from './auth.service';
import { OidcService } from './oidc.service';
import { getAppConfig } from '../config/app.config';
import { JwtAuthGuard } from './jwt-auth.guard';
import { RolesGuard } from './roles.guard';
import { Roles } from './roles.decorator';

class RegisterDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
  @IsString() @MinLength(2) @MaxLength(120) displayName!: string;
  @IsOptional() @IsIn(['STAFF', 'REVIEWER', 'ADMIN']) role?: 'STAFF' | 'REVIEWER' | 'ADMIN';
  @IsOptional() @IsString() @MaxLength(80) department?: string;
}

class LoginDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(8) password!: string;
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly oidc: OidcService,
  ) {}

  @Post('register')
  register(@Body() dto: RegisterDto) {
    const config = getAppConfig();
    if (!config.allowPublicRegister) {
      throw new ForbiddenException(
        'Public registration is disabled. Ask an administrator to provision your account, or use SSO.',
      );
    }
    const role = dto.role === 'ADMIN' ? 'STAFF' : dto.role;
    return this.auth.register({ ...dto, role });
  }

  @Post('provision')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  provision(@Body() dto: RegisterDto) {
    return this.auth.register({
      ...dto,
      role: dto.role || 'STAFF',
    });
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password);
  }

  /** OIDC discovery for the web app */
  @Get('oidc/status')
  oidcStatus() {
    return {
      enabled: this.oidc.isConfigured(),
      issuer: process.env.OIDC_ISSUER || null,
    };
  }

  @Get('oidc/login')
  oidcLogin(@Res() res: Response) {
    if (!this.oidc.isConfigured()) {
      throw new ServiceUnavailableException('OIDC is not configured');
    }
    const url = this.oidc.getAuthorizeUrl();
    return res.redirect(url);
  }

  @Get('oidc/callback')
  async oidcCallback(@Query('code') code: string, @Query('error') error: string, @Res() res: Response) {
    if (error) {
      return res.status(400).json({ error });
    }
    if (!code) {
      return res.status(400).json({ error: 'missing_code' });
    }
    try {
      const result = await this.oidc.exchangeCode(code);
      const frontend = process.env.OIDC_FRONTEND_REDIRECT || 'http://localhost:5173';
      // Pass token via fragment to avoid referrer leakage of query tokens where possible
      const redirect = `${frontend.replace(/\/$/, '')}/#access_token=${encodeURIComponent(result.accessToken)}`;
      return res.redirect(redirect);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'oidc_failed';
      return res.status(401).json({ error: message });
    }
  }
}
