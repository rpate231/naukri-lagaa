import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import {
  AIProvider,
  ChatMessage,
  CompletionOptions,
} from './ai-provider.interface';

// Groq and OpenRouter both speak the OpenAI chat-completions shape.
const ENDPOINTS: Record<string, { url: string; defaultModel: string }> = {
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.1-8b-instant',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'meta-llama/llama-3.1-8b-instruct:free',
  },
};

interface OpenAIChatResponse {
  choices: { message: { content: string } }[];
}

@Injectable()
export class HostedProvider implements AIProvider {
  readonly name = 'hosted';
  private readonly logger = new Logger(HostedProvider.name);
  private readonly vendor: string;
  private readonly apiKey: string | undefined;

  constructor(private readonly config: ConfigService) {
    this.vendor = this.config.get<string>('HOSTED_PROVIDER', 'groq');
    this.apiKey =
      this.vendor === 'openrouter'
        ? this.config.get<string>('OPENROUTER_API_KEY')
        : this.config.get<string>('GROQ_API_KEY');
  }

  async complete(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<string> {
    const endpoint = ENDPOINTS[this.vendor];
    if (!endpoint) {
      throw new Error(
        `Unknown HOSTED_PROVIDER '${this.vendor}' — expected 'groq' or 'openrouter'`,
      );
    }
    if (!this.apiKey) {
      throw new Error(
        `Hosted AI provider '${this.vendor}' selected but no API key set in .env`,
      );
    }

    try {
      const { data } = await axios.post<OpenAIChatResponse>(
        endpoint.url,
        {
          model: endpoint.defaultModel,
          messages,
          temperature: options?.temperature ?? 0.3,
          max_tokens: options?.maxTokens,
        },
        { headers: { Authorization: `Bearer ${this.apiKey}` } },
      );
      return data.choices[0].message.content;
    } catch (err) {
      this.logger.error(`Hosted provider '${this.vendor}' request failed: ${err}`);
      throw new Error(`Hosted AI provider '${this.vendor}' request failed`);
    }
  }
}
