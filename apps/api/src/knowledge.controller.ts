import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { KnowledgeService } from './knowledge.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';

class SubmitCandidateDto {
  @IsString() @MinLength(5) @MaxLength(2000) question!: string;
  @IsString() @MinLength(10) @MaxLength(20000) answer!: string;
  @IsString() @MinLength(2) @MaxLength(80) category!: string;
  @IsString() @IsIn(['en', 'am']) language!: string;
  @IsOptional() @IsString() intent?: string;
}

class ReviewDto {
  @IsIn(['APPROVE', 'REJECT', 'REQUEST_CHANGES']) decision!: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES';
  @IsOptional() @IsString() @MaxLength(4000) comments?: string;
}

@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeService) {}

  @Get('gaps')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async gaps(@Query('status') status?: string) {
    return this.knowledge.listGaps(status || 'OPEN');
  }

  @Get('entries')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async entries(@Query('status') status?: string, @Query('language') language?: string) {
    return this.knowledge.listEntries({ status, language });
  }

  @Get('entries/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async entry(@Param('id') id: string) {
    return this.knowledge.getEntry(id);
  }

  @Post('entries')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async submit(@Body() dto: SubmitCandidateDto, @Req() req: any) {
    return this.knowledge.submitCandidate({
      ...dto,
      contributorRef: req.user.id,
    });
  }

  @Post('entries/:id/submit-review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async submitReview(@Param('id') id: string, @Req() req: any) {
    return this.knowledge.submitForReview(id, req.user.id);
  }

  @Post('entries/:id/review')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('REVIEWER', 'ADMIN')
  async review(@Param('id') id: string, @Body() dto: ReviewDto, @Req() req: any) {
    return this.knowledge.review(id, req.user.id, dto.decision, dto.comments);
  }

  @Post('entries/:id/publish')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('REVIEWER', 'ADMIN')
  async publish(@Param('id') id: string, @Req() req: any) {
    return this.knowledge.publish(id, req.user.id);
  }

  @Get('documents')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  async documents() {
    return this.knowledge.listDocuments();
  }

  @Post('documents/:id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('REVIEWER', 'ADMIN')
  async approveDocument(@Param('id') id: string, @Req() req: any) {
    return this.knowledge.approveDocumentChunks(id, req.user.id);
  }
}
