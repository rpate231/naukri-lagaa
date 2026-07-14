import { Inject, Injectable, Logger } from '@nestjs/common';
import { TOTAL_INTERVIEW_QUESTIONS } from 'shared';
import { AI_PROVIDER, AIProvider } from '../ai-provider/ai-provider.interface';

interface PriorQA {
  question: string;
  answer: string | null;
  skipped: boolean;
}

const QUESTION_SYSTEM_PROMPT = `You conduct a job-search criteria interview for a candidate.
Ask ONE clear, specific question at a time to learn their job preferences.
Each question must build on prior answers and the candidate profile.
Focus on: work authorization, compensation, titles, locations, company size/stage,
tech stack, industry, remote policy, deal-breakers, and search keywords.
Respond with ONLY the question text — no numbering, no preamble.`;

const MOCK_QUESTIONS = [
  'What work authorization do you need from an employer (e.g., US citizen, H1B sponsorship, OPT)?',
  'What is your minimum total compensation floor in USD (base + bonus, annualized)?',
  'Which job titles should we actively include in searches?',
  'Which job titles or keywords should we exclude as poor fits?',
  'What locations or remote/hybrid policies work for you?',
  'What company stage or size do you prefer (startup, mid-size, enterprise)?',
  'Which industries or domains are you most interested in?',
  'Which industries or company types should we avoid?',
  'What tech stack or engineering practices are must-haves?',
  'What factors would make you instantly reject a role?',
  'How important is equity vs. base salary in your decision (0–100)?',
  'What seniority level are you targeting?',
  'Name 3–5 dream companies you would like us to seed the search with.',
  'What keywords should appear in job descriptions for a strong match?',
  'Anything else about your ideal next role we should weight heavily?',
];

@Injectable()
export class CriteriaInterviewService {
  private readonly logger = new Logger(CriteriaInterviewService.name);

  constructor(@Inject(AI_PROVIDER) private readonly ai: AIProvider) {}

  async generateQuestion(
    profileMd: string,
    priorQAs: PriorQA[],
    questionNumber: number,
  ): Promise<string> {
    try {
      const history = priorQAs
        .filter((qa) => qa.answer)
        .map(
          (qa, i) =>
            `Q${i + 1}: ${qa.question}\nA${i + 1}: ${qa.answer}`,
        )
        .join('\n\n');

      const content = await this.ai.complete([
        { role: 'system', content: QUESTION_SYSTEM_PROMPT },
        {
          role: 'user',
          content: `Candidate profile:\n${profileMd}\n\nPrior Q&A:\n${history || '(none yet)'}\n\nGenerate question ${questionNumber} of ${TOTAL_INTERVIEW_QUESTIONS}.`,
        },
      ]);
      const question = content.trim();
      if (question.length > 0) return question;
    } catch (err) {
      this.logger.warn(`AI question generation failed, using mock: ${err}`);
    }

    return MOCK_QUESTIONS[questionNumber - 1] ?? MOCK_QUESTIONS.at(-1)!;
  }
}
