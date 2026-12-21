import {
  Body,
  Controller,
  ForbiddenException,
  Post,
  UseGuards,
  Req,
} from '@nestjs/common';
import { IsEmail, IsIn, IsOptional, IsString, MinLength, MaxLength } from 'class-validator';
import { AuthService } from './auth.service';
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
  constructor(private readonly auth: AuthService) {}

  /**
   * Public self-registration is disabled in production unless ALLOW_PUBLIC_REGISTER=true.
   * Prefer ADMIN-provisioned users via /auth/provision.
   */
  @Post('register')
  register(@Body() dto: RegisterDto) {
    const config = getAppConfig();
    if (!config.allowPublicRegister) {
      throw new ForbiddenException(
        'Public registration is disabled. Ask an administrator to provision your account.',
      );
    }
    // Never allow self-serve ADMIN in any environment
    const role = dto.role === 'ADMIN' ? 'STAFF' : dto.role;
    return this.auth.register({ ...dto, role });
  }

  /** Admin-only user provisioning for Phase A pilot (SSO can replace later). */
  @Post('provision')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  provision(@Body() dto: RegisterDto, @Req() req: any) {
    return this.auth.register({
      ...dto,
      role: dto.role || 'STAFF',
    });
  }

  @Post('login')
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.email, dto.password);
  }
}
