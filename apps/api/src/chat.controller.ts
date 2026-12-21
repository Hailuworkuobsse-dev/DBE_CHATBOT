import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ChatDto } from './dto';
import { ChatService } from './chat.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { Optional } from '@nestjs/common';

@Controller('chat')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  async chat(@Body() dto: ChatDto) {
    return this.chatService.chat(dto);
  }

  /** Staff chat may include restricted knowledge when authenticated. */
  @Post('staff')
  @UseGuards(JwtAuthGuard)
  async staffChat(@Body() dto: ChatDto, @Req() req: any) {
    return this.chatService.chat({ ...dto, channel: 'STAFF' }, req.user);
  }
}
