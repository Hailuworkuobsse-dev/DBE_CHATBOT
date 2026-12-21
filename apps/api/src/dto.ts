import { IsIn, IsOptional, IsString, MaxLength, MinLength, IsInt, Min, Max } from 'class-validator';

export class ChatDto {
  @IsString() @MinLength(1) @MaxLength(6000) message!: string;
  @IsString() @MinLength(8) @MaxLength(128) sessionKey!: string;
  @IsOptional() @IsString() @MaxLength(8) language?: string;
  @IsOptional() @IsIn(['WEB','MOBILE','WHATSAPP','USSD','STAFF']) channel?: string;
}

export class FeedbackDto {
  @IsString() conversationId!: string;
  @IsOptional() @IsString() messageId?: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
