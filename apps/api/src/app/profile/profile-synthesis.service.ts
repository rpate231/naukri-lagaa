import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { BulletStore, BulletStoreSchema } from 'shared';
import {
  AI_PROVIDER,
  AIProvider,
  ChatMessage,
} from '../ai-provider/ai-provider.interface';

const NOT_A_CONVERSATION = `This is a one-shot document-transformation task, not a conversation. There is
no question to answer and no clarification to ask for. Some uploads may be
irrelevant to a career profile (immigration/visa paperwork, personal IDs,
unrelated files) — silently ignore those and use only the relevant ones.
Never respond with questions, options, or requests for clarification.`;

const PROFILE_MD_SYSTEM_PROMPT = `You are synthesizing a candidate's professional profile from their uploaded
documents (resume, CV, certificates, history). Write a clean, human-readable
profile in Markdown with these sections: Summary, Experience, Skills,
Education & Certifications.

${NOT_A_CONVERSATION}

Rules:
- Use ONLY information present in the source text. Never invent employers,
  titles, dates, numbers, or achievements.
- If a section has no source material, omit it rather than guessing.
- Be concise and well-organized; this is read by the candidate for review.
- Output ONLY the Markdown profile, starting with a heading. Do not add
  commentary, preambles like "Here is...", or anything before/after it.`;

const BULLET_STORE_SYSTEM_PROMPT = `You extract a structured, truthful "bullet store" from a candidate's
documents: a per-role superset of resume bullets plus a flat skills
inventory. This will later be used to select/reorder/rephrase bullets for
tailored resumes — it must never contain invented content.

${NOT_A_CONVERSATION}

Not every document describes a role. Certificates, education records, and
history notes often have no per-role bullets — pull any skills or
certification names they contain into "skills" and otherwise ignore them.
Never fabricate a role to attach unrelated content to.

Respond with ONLY the JSON object below. No markdown fences, no preamble, no
explanation, no text before or after it:
{
  "roles": [
    { "company": string, "title": string, "startDate": string, "endDate": string, "bullets": string[] }
  ],
  "skills": string[]
}`;

const JSON_RETRY_REMINDER =
  'Your previous response was not valid JSON. Respond again with ONLY the JSON object — no commentary, no markdown fences, nothing else.';

const PROFILE_RETRY_REMINDER =
  'Your previous response was conversational, not the requested document. Respond again with ONLY the Markdown profile, starting with a heading — no commentary, no questions, nothing else.';

@Injectable()
export class ProfileSynthesisService {
  private readonly logger = new Logger(ProfileSynthesisService.name);

  constructor(@Inject(AI_PROVIDER) private readonly ai: AIProvider) {}

  async synthesizeProfileMd(corpusText: string, name: string): Promise<string> {
    const messages: ChatMessage[] = [
      { role: 'system', content: PROFILE_MD_SYSTEM_PROMPT },
      {
        role: 'user',
        content: `Candidate name: ${name}\n\n--- Source documents ---\n${corpusText}`,
      },
    ];

    for (let attempt = 1; attempt <= 2; attempt++) {
      const raw = await this.ai.complete(messages, { temperature: 0.2 });
      const cleaned = this.stripPreamble(raw.trim());

      if (this.looksLikeProfile(cleaned)) return cleaned;

      this.logger.warn(
        `Profile.md synthesis looked conversational, not a document (attempt ${attempt}). Raw: ${raw}`,
      );
      if (attempt === 1) {
        messages.push(
          { role: 'assistant', content: raw },
          { role: 'user', content: PROFILE_RETRY_REMINDER },
        );
      }
    }

    throw new ServiceUnavailableException(
      "The AI provider couldn't produce a profile after two attempts. This can " +
        'happen with local models on large or varied uploads — try Analyze ' +
        'again, or remove a document and retry.',
    );
  }

  // Defensive cleanup: local models sometimes prepend conversational filler
  // ("Here is the candidate's profile:") despite being told not to.
  private stripPreamble(text: string): string {
    const lines = text.split('\n');
    if (
      lines.length > 1 &&
      /^(here (is|are)|here's|sure[,!]?|certainly|below is|i will|i've|i have|i'll)\b/i.test(
        lines[0].trim(),
      )
    ) {
      const bodyStart = lines.findIndex(
        (line, i) => i > 0 && /^(#|\*\*)/.test(line.trim()),
      );
      if (bodyStart > 0) return lines.slice(bodyStart).join('\n').trim();
    }
    return text;
  }

  // A real profile has structural markdown headings; a conversational punt
  // ("please let me know what you'd like...") does not.
  private looksLikeProfile(text: string): boolean {
    const hasHeading = /^(#{1,3}\s|\*\*[^*]{2,80}\*\*\s*$)/m.test(text);
    const isConversational =
      /\b(please let me know|would you like|i (can|could|'ll) (help|assist|provide)|there (is|are) no specific|it (appears|seems) that you|no specific (question|prompt))\b/i.test(
        text.slice(0, 400),
      );
    return hasHeading && !isConversational;
  }

  async synthesizeBulletStore(corpusText: string): Promise<BulletStore> {
    const messages: ChatMessage[] = [
      { role: 'system', content: BULLET_STORE_SYSTEM_PROMPT },
      { role: 'user', content: corpusText },
    ];

    for (let attempt = 1; attempt <= 2; attempt++) {
      const raw = await this.ai.complete(messages, { temperature: 0.1 });
      const parsed = this.tryExtractJson(raw);

      if (parsed !== undefined) {
        const result = BulletStoreSchema.safeParse(parsed);
        if (result.success) return result.data;
        this.logger.warn(
          `Bullet store schema validation failed (attempt ${attempt}): ${result.error.message}`,
        );
      } else {
        this.logger.warn(
          `Bullet store JSON parse failed (attempt ${attempt}). Raw: ${raw}`,
        );
      }

      if (attempt === 1) {
        messages.push(
          { role: 'assistant' as const, content: raw },
          { role: 'user' as const, content: JSON_RETRY_REMINDER },
        );
      }
    }

    throw new ServiceUnavailableException(
      "The AI provider couldn't produce a valid bullet store after two attempts. " +
        'This can happen with local models on larger uploads — try Analyze again, ' +
        'or remove a document and retry.',
    );
  }

  private tryExtractJson(text: string): unknown {
    const trimmed = text.trim();
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    const candidates = [
      fenceMatch?.[1],
      trimmed,
      // Fallback: some models wrap valid JSON in prose — grab the outermost braces.
      trimmed.slice(trimmed.indexOf('{'), trimmed.lastIndexOf('}') + 1),
    ].filter((c): c is string => !!c && c.length > 0);

    for (const candidate of candidates) {
      try {
        return JSON.parse(candidate);
      } catch {
        // try the next candidate
      }
    }
    return undefined;
  }
}
