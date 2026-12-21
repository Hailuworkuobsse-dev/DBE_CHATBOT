import {
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ChatDto } from './dto';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { getAppConfig } from './config/app.config';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  /**
   * Public chat — enabled only when staff-only mode is off.
   * Phase C: dual flags PUBLIC_PILOT_ENABLED + PUBLIC_PILOT_ACKNOWLEDGED required in production.
   */
  @Post()
  @Throttle({ default: { limit: Number(process.env.PUBLIC_RATE_LIMIT_MAX || 20), ttl: Number(process.env.RATE_LIMIT_TTL_MS || 60_000) } })
  async chat(@Body() dto: ChatDto) {
    const config = getAppConfig();
    if (config.staffOnlyMode) {
      throw new ForbiddenException(
        'Public chat is disabled. Staff pilot: use POST /api/v1/chat/staff with a Bearer token. To enable public pilot set PUBLIC_PILOT_ENABLED=true and PUBLIC_PILOT_ACKNOWLEDGED=true.',
      );
    }
    if (config.isProd && !config.publicPilotEnabled) {
      throw new ForbiddenException('Public pilot is not enabled on this environment.');
    }
    return this.chatService.chat({ ...dto, channel: 'WEB' });
  }

  /** Staff chat — authenticated; may include restricted knowledge. */
  @Post('staff')
  @UseGuards(JwtAuthGuard)
  async staffChat(@Body() dto: ChatDto, @Req() req: any) {
    return this.chatService.chat({ ...dto, channel: 'STAFF' }, req.user);
  }
}
