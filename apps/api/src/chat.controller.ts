import {
  Body,
  Controller,
  ForbiddenException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ChatDto } from './dto';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { getAppConfig } from './config/app.config';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  /**
   * Public chat. In Phase A pilot, STAFF_ONLY_MODE (default in production)
   * requires authentication even on this route.
   */
  @Post()
  async chat(@Body() dto: ChatDto, @Req() req: any) {
    const config = getAppConfig();
    if (config.staffOnlyMode) {
      throw new ForbiddenException(
        'Public chat is disabled in staff-only pilot mode. Use POST /api/v1/chat/staff with a Bearer token.',
      );
    }
    return this.chatService.chat(dto);
  }

  /** Staff chat — authenticated; may include restricted knowledge. */
  @Post('staff')
  @UseGuards(JwtAuthGuard)
  async staffChat(@Body() dto: ChatDto, @Req() req: any) {
    return this.chatService.chat({ ...dto, channel: 'STAFF' }, req.user);
  }
}
