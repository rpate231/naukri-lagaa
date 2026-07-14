export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface CompletionOptions {
  temperature?: number;
  maxTokens?: number;
}

export interface AIProvider {
  readonly name: string;
  complete(
    messages: ChatMessage[],
    options?: CompletionOptions,
  ): Promise<string>;
}

export const AI_PROVIDER = Symbol('AI_PROVIDER');
