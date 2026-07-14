import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  AIProvider,
  ChatMessage,
  CompletionOptions,
} from './ai-provider.interface';

interface OllamaChatResponse {
  message: { role: string; content: string };
}

@Injectable()
export class OllamaProvider implements AIProvider {
  readonly name = 'ollama';
  private readonly logger = new Logger(OllamaProvider.name);
  private readonly baseUrl: string;
  private readonly model: string;

  constructor(private readonly config: ConfigService) {
    this.baseUrl = this.config.get<string>(
      'OLLAMA_BASE_URL',
      'http://localhost:11434',
    );
    this.model = this.config.get<string>('OLLAMA_MODEL', 'llama3.1:8b');
  }

  async complete(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<string> {
    try {
      const { data } = await axios.post<OllamaChatResponse>(
        `${this.baseUrl}/api/chat`,
        {
          model: this.model,
          messages,
          stream: false,
          options: {
            temperature: options?.temperature ?? 0.3,
            num_predict: options?.maxTokens,
          },
        },
      );
      return data.message.content;
    } catch (err) {
      this.logger.error(
        `Ollama request failed (model=${this.model}, url=${this.baseUrl}): ${err}`,
      );
      throw new Error(
        `Ollama provider unavailable — is 'ollama serve' running and has '${this.model}' been pulled?`,
      );
    }
  }
}
