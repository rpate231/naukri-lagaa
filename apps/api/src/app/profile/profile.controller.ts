import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ProfileResponse } from 'shared';
import { ProfileService } from './profile.service';

const ALLOWED_EXTENSIONS = /\.(pdf|docx|txt|md)$/i;
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

const uploadOptions = {
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (
    _req: unknown,
    file: Express.Multer.File,
    cb: (error: Error | null, accept: boolean) => void,
  ) => {
    if (!ALLOWED_EXTENSIONS.test(file.originalname)) {
      cb(
        new Error(
          `Unsupported file type: ${file.originalname} (only PDF, DOCX, TXT, MD)`,
        ),
        false,
      );
      return;
    }
    cb(null, true);
  },
};

type Files = {
  resume?: Express.Multer.File[];
  cv?: Express.Multer.File[];
  certificates?: Express.Multer.File[];
  history?: Express.Multer.File[];
};

@Controller('profile')
export class ProfileController {
  constructor(private readonly profileService: ProfileService) {}

  @Post('analyze')
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'resume', maxCount: 1 },
        { name: 'cv', maxCount: 1 },
        { name: 'certificates', maxCount: 5 },
        { name: 'history', maxCount: 3 },
      ],
      uploadOptions,
    ),
  )
  async analyze(
    @Body('name') name: string,
    @Body('resumeText') resumeText: string | undefined,
    @UploadedFiles() files: Files,
  ): Promise<ProfileResponse> {
    return this.profileService.analyze({
      name,
      resume: files.resume?.[0],
      resumeText,
      cv: files.cv?.[0],
      certificates: files.certificates ?? [],
      history: files.history ?? [],
    });
  }

  @Get('latest')
  async getLatest(): Promise<ProfileResponse> {
    return this.profileService.getLatest();
  }

  @Patch(':id')
  async updateDraft(
    @Param('id') id: string,
    @Body('profileMd') profileMd: string,
  ): Promise<ProfileResponse> {
    return this.profileService.updateDraft(id, profileMd);
  }

  @Post(':id/confirm')
  async confirm(@Param('id') id: string): Promise<ProfileResponse> {
    return this.profileService.confirm(id);
  }
}
