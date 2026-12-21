import { Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { FeedbackController } from './feedback.controller';
import { KnowledgeController } from './knowledge.controller';
import { KnowledgeService } from './knowledge.service';
import { AIProvider } from './providers/ai.provider';
import { MockAIProvider } from './providers/mock.provider';
import { OpenAICompatibleProvider } from './providers/openai-compatible.provider';
import { RetrievalService } from './retrieval.service';

@Module({
  controllers: [ChatController, FeedbackController, KnowledgeController],
  providers: [
    PrismaService, ChatService, KnowledgeService, RetrievalService,
    {
      provide: AIProvider,
      useFactory: () => process.env.AI_PROVIDER === 'openai-compatible'
        ? new OpenAICompatibleProvider()
        : new MockAIProvider(),
    },
  ],
})
export class AppModule {}
