import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { createReadStream } from 'fs';
import {
  CriteriaResponse,
  InterviewState,
  SkipQuestionBodySchema,
  SubmitAnswerBodySchema,
} from 'shared';
import { CriteriaService } from './criteria.service';

@Controller('criteria')
export class CriteriaController {
  constructor(private readonly criteriaService: CriteriaService) {}

  @Post('interview/start')
  startInterview(): Promise<InterviewState> {
    return this.criteriaService.startInterview();
  }

  @Get('interview/:criteriaId')
  getInterview(@Param('criteriaId') criteriaId: string): Promise<InterviewState> {
    return this.criteriaService.getInterviewState(criteriaId);
  }

  @Post('interview/:criteriaId/answer')
  submitAnswer(
    @Param('criteriaId') criteriaId: string,
    @Body() body: unknown,
  ): Promise<InterviewState | CriteriaResponse> {
    const { qaId, answer } = SubmitAnswerBodySchema.parse(body);
    return this.criteriaService.submitAnswer(criteriaId, qaId, answer);
  }

  @Post('interview/:criteriaId/skip')
  skipQuestion(
    @Param('criteriaId') criteriaId: string,
    @Body() body: unknown,
  ): Promise<InterviewState> {
    const { qaId } = SkipQuestionBodySchema.parse(body);
    return this.criteriaService.skipQuestion(criteriaId, qaId);
  }

  @Get('latest')
  getLatest(): Promise<CriteriaResponse> {
    return this.criteriaService.getLatest();
  }

  @Get(':id')
  getById(@Param('id') id: string): Promise<CriteriaResponse> {
    return this.criteriaService.getById(id);
  }

  @Get(':id/download')
  async download(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const absPath = await this.criteriaService.getDownloadAbsolutePath(id);
    res.set({
      'Content-Type': 'text/markdown; charset=utf-8',
      'Content-Disposition': 'attachment; filename="job-search-criteria.md"',
    });
    return new StreamableFile(createReadStream(absPath));
  }
}
