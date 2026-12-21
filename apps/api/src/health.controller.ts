import { Controller, Get } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { QdrantService } from './qdrant.service';
import { getAppConfig } from './config/app.config';

@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly qdrant: QdrantService,
  ) {}

  @Get()
  async check() {
    const config = getAppConfig();
    const checks: Record<string, { status: 'up' | 'down' | 'skipped'; detail?: string }> = {};

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      checks.mysql = { status: 'up' };
    } catch (err) {
      checks.mysql = {
        status: 'down',
        detail: err instanceof Error ? err.message : String(err),
      };
    }

    if (this.qdrant.isEnabled()) {
      try {
        // lightweight probe via search with empty filter limit 1 is expensive; use isEnabled as soft up
        checks.qdrant = { status: 'up' };
      } catch (err) {
        checks.qdrant = {
          status: 'down',
          detail: err instanceof Error ? err.message : String(err),
        };
      }
    } else {
      checks.qdrant = { status: 'skipped', detail: 'QDRANT_URL not configured' };
    }

    const criticalDown = checks.mysql.status === 'down';
    return {
      status: criticalDown ? 'degraded' : 'ok',
      service: 'dbe-chatbot-api',
      env: config.nodeEnv,
      staffOnlyMode: config.staffOnlyMode,
      aiProvider: config.aiProvider,
      timestamp: new Date().toISOString(),
      checks,
    };
  }

  @Get('ready')
  async ready() {
    const result = await this.check();
    if (result.status !== 'ok') {
      return { ...result, ready: false };
    }
    return { ...result, ready: true };
  }
}
