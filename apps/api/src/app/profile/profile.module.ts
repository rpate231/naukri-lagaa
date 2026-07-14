import { Module } from '@nestjs/common';
import { AiProviderModule } from '../ai-provider/ai-provider.module';
import { DocumentsModule } from '../documents/documents.module';
import { WorkspaceModule } from '../workspace/workspace.module';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';
import { ProfileSynthesisService } from './profile-synthesis.service';

@Module({
  imports: [DocumentsModule, WorkspaceModule, AiProviderModule],
  controllers: [ProfileController],
  providers: [ProfileService, ProfileSynthesisService],
  exports: [ProfileService],
})
export class ProfileModule {}
