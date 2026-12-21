import { Body, Controller, Post } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { FeedbackDto } from './dto';

@Controller('feedback')
export class FeedbackController {
  constructor(private readonly prisma: PrismaService) {}
  @Post()
  async submit(@Body() dto: FeedbackDto) {
    return this.prisma.feedback.create({ data: dto });
  }
}
