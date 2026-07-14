import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as path from 'path';
import {
  CriteriaResponse,
  InterviewPhase,
  InterviewState,
  TOTAL_INTERVIEW_QUESTIONS,
} from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceService } from '../workspace/workspace.service';
import { CriteriaInterviewService } from './criteria-interview.service';
import { CriteriaSynthesisService } from './criteria-synthesis.service';

const MOCK_PROFILE_MD = `# Alex Chen

## Summary

Full-stack software engineer with 4 years building TypeScript web applications. Strong in Angular, Node.js, and cloud-native APIs. Seeking a product-focused role where end-to-end ownership is valued.

## Experience

### Software Engineer — FinTech Startup (2022–Present)

- Built customer onboarding flows in Angular with NestJS microservices
- Reduced API latency 30% via query optimization and caching
- Led migration from REST to event-driven architecture using message queues

### Junior Developer — Digital Agency (2020–2022)

- Delivered client dashboards in React and Vue
- Wrote integration tests and CI pipelines for multi-tenant SaaS products

## Skills

TypeScript, Angular, NestJS, Node.js, PostgreSQL, Prisma, AWS, Docker, Jest, Playwright

## Education & Certifications

B.S. Computer Science — State University (2020)
`;

const LOCAL_USER_ID = 'local-user';

const MOCK_BULLET_STORE = {
  roles: [
    {
      company: 'FinTech Startup',
      title: 'Software Engineer',
      startDate: '2022',
      endDate: 'Present',
      bullets: [
        'Built customer onboarding flows in Angular with NestJS microservices',
        'Reduced API latency 30% via query optimization and caching',
      ],
    },
  ],
  skills: ['TypeScript', 'Angular', 'NestJS', 'Node.js', 'PostgreSQL'],
};

@Injectable()
export class CriteriaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: WorkspaceService,
    private readonly interview: CriteriaInterviewService,
    private readonly synthesis: CriteriaSynthesisService,
  ) {}

  async startInterview(): Promise<InterviewState> {
    const profile = await this.ensureProfile();
    const inProgress = await this.prisma.criteria.findFirst({
      where: {
        userId: LOCAL_USER_ID,
        criteriaMdPath: '',
      },
      include: { interview: { orderBy: { askedOrder: 'asc' } } },
    });

    if (inProgress?.interview.length) {
      return this.buildState(inProgress.id, inProgress.interview);
    }

    const criteria = await this.prisma.criteria.create({
      data: {
        userId: LOCAL_USER_ID,
        profileId: profile.id,
        builtFromVersion: profile.version,
        criteriaMdPath: '',
        hardFiltersJson: '{}',
        scoringWeightsJson: '{}',
        searchSeedsJson: '{}',
      },
    });

    const profileMd = await this.workspace.readText(profile.profileMdPath);
    const question = await this.interview.generateQuestion(profileMd, [], 1);

    await this.prisma.interviewQA.create({
      data: {
        criteriaId: criteria.id,
        askedOrder: 1,
        question,
      },
    });

    const qas = await this.loadQAs(criteria.id);
    return this.buildState(criteria.id, qas);
  }

  async getInterviewState(criteriaId: string): Promise<InterviewState> {
    await this.assertCriteria(criteriaId);
    const qas = await this.loadQAs(criteriaId);
    if (!qas.length) {
      throw new NotFoundException('Interview not started.');
    }
    return this.buildState(criteriaId, qas);
  }

  async submitAnswer(
    criteriaId: string,
    qaId: string,
    answer: string,
  ): Promise<InterviewState | CriteriaResponse> {
    const criteria = await this.assertCriteria(criteriaId);
    if (criteria.criteriaMdPath) {
      throw new BadRequestException('Interview already completed.');
    }

    const qas = await this.loadQAs(criteriaId);
    const current = this.resolveCurrentQA(qas);
    if (!current || current.id !== qaId) {
      throw new BadRequestException('Question is stale — refresh and try again.');
    }

    await this.prisma.interviewQA.update({
      where: { id: qaId },
      data: { answer: answer.trim(), skipped: false, answeredAt: new Date() },
    });

    const updated = await this.loadQAs(criteriaId);
    const phase = this.resolvePhase(updated);

    if (phase === 'main' && updated.length < TOTAL_INTERVIEW_QUESTIONS) {
      await this.appendNextQuestion(criteriaId, updated);
      return this.buildState(criteriaId, await this.loadQAs(criteriaId));
    }

    if (this.hasPendingSkipped(await this.loadQAs(criteriaId))) {
      return this.buildState(criteriaId, await this.loadQAs(criteriaId));
    }

    return this.completeInterview(criteriaId);
  }

  async skipQuestion(criteriaId: string, qaId: string): Promise<InterviewState> {
    const criteria = await this.assertCriteria(criteriaId);
    if (criteria.criteriaMdPath) {
      throw new BadRequestException('Interview already completed.');
    }

    const qas = await this.loadQAs(criteriaId);
    const current = this.resolveCurrentQA(qas);
    if (!current || current.id !== qaId) {
      throw new BadRequestException('Question is stale — refresh and try again.');
    }

    const phase = this.resolvePhase(qas);
    if (phase === 'skipped_review') {
      throw new BadRequestException(
        'Skipped questions must be answered before completing the interview.',
      );
    }

    await this.prisma.interviewQA.update({
      where: { id: qaId },
      data: { skipped: true, answer: null, answeredAt: null },
    });

    const updated = await this.loadQAs(criteriaId);
    if (updated.length < TOTAL_INTERVIEW_QUESTIONS) {
      await this.appendNextQuestion(criteriaId, updated);
    }

    return this.buildState(criteriaId, await this.loadQAs(criteriaId));
  }

  async getLatest(): Promise<CriteriaResponse> {
    const criteria = await this.prisma.criteria.findFirst({
      where: { userId: LOCAL_USER_ID },
      orderBy: { createdAt: 'desc' },
    });
    if (!criteria) {
      throw new NotFoundException('No criteria interview found.');
    }
    return this.toResponse(criteria);
  }

  async getById(id: string): Promise<CriteriaResponse> {
    const criteria = await this.prisma.criteria.findUnique({ where: { id } });
    if (!criteria) throw new NotFoundException(`Criteria ${id} not found.`);
    return this.toResponse(criteria);
  }

  getDownloadAbsolutePath(criteriaId: string): Promise<string> {
    return this.assertCriteria(criteriaId).then((c) => {
      if (!c.criteriaMdPath) {
        throw new BadRequestException('Criteria not synthesized yet.');
      }
      return this.workspace.absolutePath(c.criteriaMdPath);
    });
  }

  private async completeInterview(criteriaId: string): Promise<CriteriaResponse> {
    const criteria = await this.assertCriteria(criteriaId);
    const profile = await this.prisma.profile.findUnique({
      where: { id: criteria.profileId },
    });
    if (!profile) throw new NotFoundException('Profile not found.');

    const qas = await this.loadQAs(criteriaId);
    const unanswered = qas.filter((qa) => !qa.answer?.trim());
    if (unanswered.length) {
      throw new BadRequestException(
        `${unanswered.length} question(s) still need answers.`,
      );
    }

    const profileMd = await this.workspace.readText(profile.profileMdPath);
    const result = await this.synthesis.synthesize(
      profileMd,
      qas.map((qa) => ({ question: qa.question, answer: qa.answer! })),
    );

    const criteriaMdPath = path.join(
      LOCAL_USER_ID,
      `job-search-criteria.v${profile.version}.md`,
    );
    await this.workspace.writeText(criteriaMdPath, result.criteriaMd);

    const updated = await this.prisma.criteria.update({
      where: { id: criteriaId },
      data: {
        criteriaMdPath,
        hardFiltersJson: JSON.stringify(result.hardFilters),
        scoringWeightsJson: JSON.stringify(result.scoringWeights),
        searchSeedsJson: JSON.stringify(result.searchSeeds),
      },
    });

    return this.toResponse(updated);
  }

  private async appendNextQuestion(
    criteriaId: string,
    qas: Awaited<ReturnType<typeof this.loadQAs>>,
  ): Promise<void> {
    const criteria = await this.assertCriteria(criteriaId);
    const profile = await this.prisma.profile.findUnique({
      where: { id: criteria.profileId },
    });
    if (!profile) throw new NotFoundException('Profile not found.');

    const profileMd = await this.workspace.readText(profile.profileMdPath);
    const nextOrder = qas.length + 1;
    const question = await this.interview.generateQuestion(
      profileMd,
      qas.map((qa) => ({
        question: qa.question,
        answer: qa.answer,
        skipped: qa.skipped,
      })),
      nextOrder,
    );

    await this.prisma.interviewQA.create({
      data: { criteriaId, askedOrder: nextOrder, question },
    });
  }

  private resolvePhase(
    qas: Awaited<ReturnType<typeof this.loadQAs>>,
  ): InterviewPhase {
    if (
      qas.length >= TOTAL_INTERVIEW_QUESTIONS &&
      qas.some((qa) => qa.skipped && !qa.answer?.trim())
    ) {
      return 'skipped_review';
    }
    return 'main';
  }

  private resolveCurrentQA(
    qas: Awaited<ReturnType<typeof this.loadQAs>>,
  ) {
    const phase = this.resolvePhase(qas);
    if (phase === 'skipped_review') {
      return qas.find((qa) => qa.skipped && !qa.answer?.trim()) ?? null;
    }
    const open = qas.filter((qa) => !qa.answer?.trim());
    return open.at(-1) ?? null;
  }

  private hasPendingSkipped(
    qas: Awaited<ReturnType<typeof this.loadQAs>>,
  ): boolean {
    return qas.some((qa) => qa.skipped && !qa.answer?.trim());
  }

  private buildState(
    criteriaId: string,
    qas: Awaited<ReturnType<typeof this.loadQAs>>,
  ): InterviewState {
    const current = this.resolveCurrentQA(qas);
    if (!current) {
      throw new BadRequestException('Interview has no pending question.');
    }

    const phase = this.resolvePhase(qas);
    const answeredCount = qas.filter((qa) => qa.answer?.trim()).length;
    const skippedPendingCount = qas.filter(
      (qa) => qa.skipped && !qa.answer?.trim(),
    ).length;

    return {
      criteriaId,
      status: 'in_progress',
      phase,
      questionNumber: current.askedOrder,
      totalQuestions: TOTAL_INTERVIEW_QUESTIONS,
      question: current.question,
      qaId: current.id,
      answeredCount,
      skippedPendingCount,
      canSkip: phase === 'main',
    };
  }

  private async loadQAs(criteriaId: string) {
    return this.prisma.interviewQA.findMany({
      where: { criteriaId },
      orderBy: { askedOrder: 'asc' },
    });
  }

  private async assertCriteria(criteriaId: string) {
    const criteria = await this.prisma.criteria.findUnique({
      where: { id: criteriaId },
    });
    if (!criteria || criteria.userId !== LOCAL_USER_ID) {
      throw new NotFoundException(`Criteria ${criteriaId} not found.`);
    }
    return criteria;
  }

  private async ensureProfile() {
    let profile = await this.prisma.profile.findFirst({
      where: { userId: LOCAL_USER_ID, status: 'confirmed' },
      orderBy: { version: 'desc' },
    });

    if (!profile) {
      profile = await this.prisma.profile.findFirst({
        where: { userId: LOCAL_USER_ID },
        orderBy: { version: 'desc' },
      });
    }

    if (!profile) {
      profile = await this.seedMockProfile();
    }

    return profile;
  }

  private async seedMockProfile() {
    await this.prisma.user.upsert({
      where: { id: LOCAL_USER_ID },
      update: { name: 'Alex Chen' },
      create: { id: LOCAL_USER_ID, name: 'Alex Chen' },
    });
    await this.workspace.ensureUserDirs(LOCAL_USER_ID);

    const profileMd = MOCK_PROFILE_MD;
    const profileMdPath = path.join(LOCAL_USER_ID, 'profile.v1.md');
    const bulletStorePath = path.join(LOCAL_USER_ID, 'bullet-store.v1.json');

    await this.workspace.writeText(profileMdPath, profileMd);
    await this.workspace.writeText(
      bulletStorePath,
      JSON.stringify(MOCK_BULLET_STORE, null, 2),
    );

    return this.prisma.profile.create({
      data: {
        userId: LOCAL_USER_ID,
        version: 1,
        status: 'confirmed',
        profileMdPath,
        bulletStorePath,
      },
    });
  }

  private async toResponse(criteria: {
    id: string;
    profileId: string;
    criteriaMdPath: string;
    hardFiltersJson: string;
    scoringWeightsJson: string;
    searchSeedsJson: string;
  }): Promise<CriteriaResponse> {
    const completed = Boolean(criteria.criteriaMdPath);
    const response: CriteriaResponse = {
      id: criteria.id,
      profileId: criteria.profileId,
      status: completed ? 'completed' : 'in_progress',
    };

    if (completed) {
      response.criteriaMd = await this.workspace.readText(
        criteria.criteriaMdPath,
      );
      response.hardFilters = JSON.parse(criteria.hardFiltersJson);
      response.scoringWeights = JSON.parse(criteria.scoringWeightsJson);
      response.searchSeeds = JSON.parse(criteria.searchSeedsJson);
      response.downloadPath = `/api/criteria/${criteria.id}/download`;
    }

    return response;
  }
}
