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
import { getAppConfig } from './config/app.config';

class IngestMetaDto {
  @IsOptional() @IsString() @MaxLength(300) title?: string;
  @IsOptional() @IsIn(['PUBLIC', 'STAFF_RESTRICTED']) visibility?: 'PUBLIC' | 'STAFF_RESTRICTED';
  @IsOptional() @IsIn(['en', 'am']) language?: string;
  @IsOptional() @IsString() @MaxLength(80) ownerDept?: string;
  @IsOptional() @IsIn(['true', 'false']) autoApprove?: string;
}

const ALLOWED_EXTENSIONS = /\.(pdf|docx|doc|xlsx|xls|csv|txt|md)$/i;

@Controller('ingestion')
export class IngestionController {
  constructor(private readonly ingestion: IngestionService) {}

  @Post('upload')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('STAFF', 'REVIEWER', 'ADMIN')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: {
        fileSize: Number(process.env.UPLOAD_MAX_BYTES || 15 * 1024 * 1024),
        files: 1,
      },
      fileFilter: (_req, file, cb) => {
        const config = getAppConfig();
        const mimeOk =
          config.allowedUploadMimes.includes(file.mimetype) ||
          file.mimetype === 'application/octet-stream';
        const extOk = ALLOWED_EXTENSIONS.test(file.originalname || '');
        if (!mimeOk && !extOk) {
          return cb(
            new BadRequestException(
              `Unsupported file type: ${file.mimetype} (${file.originalname})`,
            ) as any,
            false,
          );
        }
        if (!extOk) {
          return cb(new BadRequestException('File extension not allowed') as any, false);
        }
        cb(null, true);
      },
    }),
  )
  async upload(
    @UploadedFile() file: Express.Multer.File,
    @Body() meta: IngestMetaDto,
    @Req() req: any,
  ) {
    if (!file) throw new BadRequestException('file is required');

    const config = getAppConfig();
    // Phase A: never auto-approve in production; review-before-index is mandatory.
    const requestedAuto = meta.autoApprove === 'true' && ['REVIEWER', 'ADMIN'].includes(req.user.role);
    const autoApprove = config.autoApproveUploads && requestedAuto;

    return this.ingestion.ingestFile({
      buffer: file.buffer,
      fileName: file.originalname,
      mimeType: file.mimetype,
      title: meta.title,
      visibility: meta.visibility,
      language: meta.language,
      ownerDept: meta.ownerDept,
      createdBy: req.user.id,
      autoApprove,
    });
  }

  @Post('reindex')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  async reindex() {
    return this.ingestion.reindexApprovedChunks(1000);
  }
}
