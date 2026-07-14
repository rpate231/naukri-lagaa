import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  HardFilters,
  HardFiltersSchema,
  ScoringWeights,
  ScoringWeightsSchema,
  SearchSeeds,
  SearchSeedsSchema,
} from 'shared';
import { AI_PROVIDER, AIProvider } from '../ai-provider/ai-provider.interface';

interface QARecord {
  question: string;
  answer: string;
}

const SYNTHESIS_SYSTEM_PROMPT = `You synthesize job-search criteria from a candidate profile and
their interview answers. Respond with ONLY valid JSON (no markdown fences) matching:
{
  "hardFilters": {
    "workAuthorization": string,
    "compFloorUsd": number | null,
    "titleInclude": string[],
    "titleExclude": string[],
    "locations": string[]
  },
  "scoringWeights": { "<dimension>": number (0-100), ... },
  "searchSeeds": {
    "titles": string[],
    "keywords": string[],
    "seedCompanies": string[]
  }
}
Weights should sum to roughly 100 across dimensions. Be specific and machine-consumable.`;

@Injectable()
export class CriteriaSynthesisService {
  private readonly logger = new Logger(CriteriaSynthesisService.name);

  constructor(@Inject(AI_PROVIDER) private readonly ai: AIProvider) {}

  async synthesize(
    profileMd: string,
    qas: QARecord[],
  ): Promise<{
    criteriaMd: string;
    hardFilters: HardFilters;
    scoringWeights: ScoringWeights;
    searchSeeds: SearchSeeds;
  }> {
    try {
      const transcript = qas
        .map((qa, i) => `Q${i + 1}: ${qa.question}\nA${i + 1}: ${qa.answer}`)
        .join('\n\n');

      const raw = await this.ai.complete([
        { role: 'system', content: SYNTHESIS_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Profile:\n${profileMd}\n\nInterview:\n${transcript}`,
        },
      ]);

      const parsed = JSON.parse(this.stripCodeFence(raw));
      const hardFilters = HardFiltersSchema.parse(parsed.hardFilters);
      const scoringWeights = ScoringWeightsSchema.parse(parsed.scoringWeights);
      const searchSeeds = SearchSeedsSchema.parse(parsed.searchSeeds);

      return {
        criteriaMd: this.renderMarkdown(hardFilters, scoringWeights, searchSeeds),
        hardFilters,
        scoringWeights,
        searchSeeds,
      };
    } catch (err) {
      this.logger.warn(`AI criteria synthesis failed, using heuristic: ${err}`);
      return this.heuristicSynthesis(qas);
    }
  }

  private heuristicSynthesis(qas: QARecord[]): {
    criteriaMd: string;
    hardFilters: HardFilters;
    scoringWeights: ScoringWeights;
    searchSeeds: SearchSeeds;
  } {
    const text = qas.map((qa) => qa.answer.toLowerCase()).join(' ');

    const hardFilters: HardFilters = {
      workAuthorization: this.findAnswer(qas, /authorization|visa|sponsor|citizen/i) ??
        'Not specified',
      compFloorUsd: this.extractNumber(
        this.findAnswer(qas, /comp|salary|usd|\$/i) ?? '',
      ),
      titleInclude: this.extractList(
        this.findAnswer(qas, /title.*include|target.*title|job title/i) ?? '',
      ) || ['Software Engineer'],
      titleExclude: this.extractList(
        this.findAnswer(qas, /exclude|avoid.*title/i) ?? '',
      ),
      locations: this.extractList(
        this.findAnswer(qas, /location|remote|hybrid/i) ?? '',
      ) || ['Remote'],
    };

    const scoringWeights: ScoringWeights = {
      techStackMatch: text.includes('typescript') ? 25 : 20,
      compFit: 20,
      locationFit: 15,
      companyStage: 15,
      roleSeniority: 15,
      industryFit: 15,
    };

    const searchSeeds: SearchSeeds = {
      titles: hardFilters.titleInclude,
      keywords: this.extractList(
        this.findAnswer(qas, /keyword|stack|must-have/i) ?? '',
      ).concat(['TypeScript', 'Angular', 'Node.js']),
      seedCompanies: this.extractList(
        this.findAnswer(qas, /dream company|seed company|company/i) ?? '',
      ),
    };

    return {
      criteriaMd: this.renderMarkdown(hardFilters, scoringWeights, searchSeeds),
      hardFilters,
      scoringWeights,
      searchSeeds,
    };
  }

  renderMarkdown(
    hardFilters: HardFilters,
    scoringWeights: ScoringWeights,
    searchSeeds: SearchSeeds,
  ): string {
    const weightRows = Object.entries(scoringWeights)
      .map(([dim, weight]) => `| ${dim} | ${weight} |`)
      .join('\n');

    return `# Job Search Criteria

## Hard Filters

- **Work authorization:** ${hardFilters.workAuthorization}
- **Comp floor (USD):** ${hardFilters.compFloorUsd ?? 'Not set'}
- **Title include:** ${hardFilters.titleInclude.join(', ') || '—'}
- **Title exclude:** ${hardFilters.titleExclude.join(', ') || '—'}
- **Locations:** ${hardFilters.locations.join(', ') || '—'}

## Scoring Weights

| Dimension | Weight (0–100) |
| :-- | --: |
${weightRows}

## Search Query Seeds

### Target Titles

${searchSeeds.titles.map((t) => `- ${t}`).join('\n')}

### Keywords

${searchSeeds.keywords.map((k) => `- ${k}`).join('\n')}

### Seed Companies

${searchSeeds.seedCompanies.length ? searchSeeds.seedCompanies.map((c) => `- ${c}`).join('\n') : '- (none specified)'}
`;
  }

  private findAnswer(qas: QARecord[], pattern: RegExp): string | undefined {
    const match = qas.find((qa) => pattern.test(qa.question));
    return match?.answer;
  }

  private extractNumber(text: string): number | null {
    const m = text.replace(/,/g, '').match(/\d{2,7}/);
    return m ? Number(m[0]) : null;
  }

  private extractList(text: string): string[] {
    if (!text.trim()) return [];
    return text
      .split(/[,;\n]/)
      .map((s) => s.replace(/^[-*]\s*/, '').trim())
      .filter((s) => s.length > 0);
  }

  private stripCodeFence(text: string): string {
    const trimmed = text.trim();
    const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/);
    return fenceMatch ? fenceMatch[1] : trimmed;
  }
}
