import { Controller, Get, UseGuards } from '@nestjs/common';
import { MetricsService } from './metrics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { getAppConfig } from '../config/app.config';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly metrics: MetricsService) {}

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  get() {
    const config = getAppConfig();
    return {
      service: 'dbe-chatbot-api',
      env: config.nodeEnv,
      publicPilotEnabled: config.publicPilotEnabled,
      staffOnlyMode: config.staffOnlyMode,
      ...this.metrics.snapshot(),
    };
  }
}
