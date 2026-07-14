import { z } from 'zod';

export const TOTAL_INTERVIEW_QUESTIONS = 15;

export const HardFiltersSchema = z.object({
  workAuthorization: z.string(),
  compFloorUsd: z.number().nullable(),
  titleInclude: z.array(z.string()),
  titleExclude: z.array(z.string()),
  locations: z.array(z.string()),
});

export const ScoringWeightsSchema = z.record(z.string(), z.number().min(0).max(100));

export const SearchSeedsSchema = z.object({
  titles: z.array(z.string()),
  keywords: z.array(z.string()),
  seedCompanies: z.array(z.string()),
});

export type HardFilters = z.infer<typeof HardFiltersSchema>;
export type ScoringWeights = z.infer<typeof ScoringWeightsSchema>;
export type SearchSeeds = z.infer<typeof SearchSeedsSchema>;

export const InterviewPhaseSchema = z.enum(['main', 'skipped_review']);
export type InterviewPhase = z.infer<typeof InterviewPhaseSchema>;

export const InterviewStatusSchema = z.enum(['in_progress', 'completed']);
export type InterviewStatus = z.infer<typeof InterviewStatusSchema>;

export const InterviewStateSchema = z.object({
  criteriaId: z.string(),
  status: InterviewStatusSchema,
  phase: InterviewPhaseSchema,
  questionNumber: z.number().min(1).max(TOTAL_INTERVIEW_QUESTIONS),
  totalQuestions: z.literal(TOTAL_INTERVIEW_QUESTIONS),
  question: z.string(),
  qaId: z.string(),
  answeredCount: z.number(),
  skippedPendingCount: z.number(),
  canSkip: z.boolean(),
});

export type InterviewState = z.infer<typeof InterviewStateSchema>;

export const CriteriaResponseSchema = z.object({
  id: z.string(),
  profileId: z.string(),
  status: InterviewStatusSchema,
  criteriaMd: z.string().optional(),
  hardFilters: HardFiltersSchema.optional(),
  scoringWeights: ScoringWeightsSchema.optional(),
  searchSeeds: SearchSeedsSchema.optional(),
  downloadPath: z.string().optional(),
});

export type CriteriaResponse = z.infer<typeof CriteriaResponseSchema>;

export const SubmitAnswerBodySchema = z.object({
  qaId: z.string(),
  answer: z.string().min(1),
});

export type SubmitAnswerBody = z.infer<typeof SubmitAnswerBodySchema>;

export const SkipQuestionBodySchema = z.object({
  qaId: z.string(),
});

export type SkipQuestionBody = z.infer<typeof SkipQuestionBodySchema>;
