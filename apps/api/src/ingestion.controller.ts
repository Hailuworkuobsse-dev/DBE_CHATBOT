import {
  Controller,
  Post,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Body,
  Req,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { IngestionService } from './ingestion.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { Roles } from './auth/roles.decorator';

class IngestMetaDto {
  @IsOptional() @IsString() @MaxLength(300) title?: string;
  @IsOptional() @IsIn(['PUBLIC', 'STAFF_RESTRICTED']) visibility?: 'PUBLIC' | 'STAFF_RESTRICTED';
  @IsOptional() @IsIn(['en', 'am']) language?: string;
  @IsOptional() @IsString() @MaxLength(80) ownerDept?: string;
  @IsOptional() @IsIn(['true', 'false']) autoApprove?: string;
}

@Controller('ingestion')
export class IngestionController {
  constructor(private readonly ingestion: IngestionService) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 25 * 1024 * 1024 },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() meta: IngestMetaDto,
    @Req() req: any,
  ) {
    if (!file) throw new BadRequestException('file is required');
    return this.ingestion.ingestFile({
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      title: meta.title,
      visibility: meta.visibility,
      language: meta.language,
      ownerDept: meta.ownerDept,
      createdBy: req.user.id,
      autoApprove: meta.autoApprove === 'true' && ['REVIEWER', 'ADMIN'].includes(req.user.role),
    });
  }

  @Post('reindex')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async reindex() {
    return this.ingestion.reindexApprovedChunks(1000);
  }
}
