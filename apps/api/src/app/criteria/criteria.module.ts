import { Module } from '@nestjs/common';
import { AiProviderModule } from '../ai-provider/ai-provider.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { CriteriaController } from './criteria.controller';
import { CriteriaInterviewService } from './criteria-interview.service';
import { CriteriaService } from './criteria.service';
import { CriteriaSynthesisService } from './criteria-synthesis.service';

@Module({
  imports: [AiProviderModule, WorkspaceModule],
  controllers: [CriteriaController],
  providers: [
    CriteriaService,
    CriteriaInterviewService,
    CriteriaSynthesisService,
  ],
})
export class CriteriaModule {}
