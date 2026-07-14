import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AI_PROVIDER } from './ai-provider.interface';
import { OllamaProvider } from './ollama.provider';
import { HostedProvider } from './hosted.provider';

@Module({
  imports: [ConfigModule],
  providers: [
    OllamaProvider,
    HostedProvider,
    {
      provide: AI_PROVIDER,
      useFactory: (
        config: ConfigService,
        ollama: OllamaProvider,
        hosted: HostedProvider,
      ) => (config.get<string>('AI_PROVIDER', 'ollama') === 'hosted' ? hosted : ollama),
      inject: [ConfigService, OllamaProvider, HostedProvider],
    },
  ],
  exports: [AI_PROVIDER],
})
export class AiProviderModule {}
