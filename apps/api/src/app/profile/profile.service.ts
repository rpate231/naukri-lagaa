import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import * as path from 'path';
import { BulletStore, ProfileResponse } from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { WorkspaceService } from '../workspace/workspace.service';
import {
  DocumentParserService,
  ScannedDocumentError,
  UnsupportedFileTypeError,
} from '../documents/document-parser.service';
import { ProfileSynthesisService } from './profile-synthesis.service';

// Single-user v1 — no auth, so there's exactly one local profile owner.
// Distinct from prisma/seed.ts's synthetic 'demo-user' (portfolio demo data).
const LOCAL_USER_ID = 'local-user';

type UploadedFile = Express.Multer.File;

interface ParsedDoc {
  filename: string;
  kind: string;
  text: string;
  storedPath: string;
}

@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly workspace: WorkspaceService,
    private readonly parser: DocumentParserService,
    private readonly synth: ProfileSynthesisService,
  ) {}

  async analyze(params: {
    name: string;
    resume?: UploadedFile;
    resumeText?: string;
    cv?: UploadedFile;
    certificates: UploadedFile[];
    history: UploadedFile[];
  }): Promise<ProfileResponse> {
    const { name, resume, resumeText, cv, certificates, history } = params;
    if (!name || name.trim().length === 0) {
      throw new BadRequestException('Name is required.');
    }
    if (!resume && !resumeText?.trim()) {
      throw new BadRequestException(
        'A resume file or pasted resume text is required.',
      );
    }

    const user = await this.prisma.user.upsert({
      where: { id: LOCAL_USER_ID },
      update: { name },
      create: { id: LOCAL_USER_ID, name },
    });
    await this.workspace.ensureUserDirs(user.id);

    const parsedDocs: ParsedDoc[] = [];

    if (resume) {
      parsedDocs.push(await this.parseAndStore(user.id, resume, 'resume'));
    } else if (resumeText) {
      const relPath = path.join(
        this.workspace.userDir(user.id),
        `resume-pasted-${Date.now()}.txt`,
      );
      await this.workspace.writeText(relPath, resumeText);
      parsedDocs.push({
        filename: 'resume-pasted.txt',
        kind: 'resume',
        text: resumeText,
        storedPath: relPath,
      });
    }

    if (cv) parsedDocs.push(await this.parseAndStore(user.id, cv, 'cv'));
    for (const file of certificates) {
      parsedDocs.push(await this.parseAndStore(user.id, file, 'certificate'));
    }
    for (const file of history) {
      parsedDocs.push(await this.parseAndStore(user.id, file, 'other'));
    }

    const existing = await this.prisma.profile.findFirst({
      where: { userId: user.id },
      orderBy: { version: 'desc' },
    });
    const nextVersion = existing ? existing.version + 1 : 1;

    // Re-synthesis merges prior uploads' extracted text into the corpus so
    // new material augments rather than replaces the profile.
    const priorDocs = existing
      ? await this.prisma.sourceDocument.findMany({
          where: { profile: { userId: user.id } },
        })
      : [];

    const corpusEntries = [
      ...priorDocs.map((d) => ({
        filename: d.filename,
        kind: d.kind,
        text: d.parsedText ?? '',
      })),
      ...parsedDocs,
    ];
    const corpus = corpusEntries
      .map((d) => `### ${d.filename} (${d.kind})\n${d.text}`)
      .join('\n\n');

    const [profileMd, bulletStore] = await Promise.all([
      this.synth.synthesizeProfileMd(corpus, name),
      this.synth.synthesizeBulletStore(corpus),
    ]);

    const profileMdPath = path.join(user.id, `profile.v${nextVersion}.md`);
    const bulletStorePath = path.join(
      user.id,
      `bullet-store.v${nextVersion}.json`,
    );
    await this.workspace.writeText(profileMdPath, profileMd);
    await this.workspace.writeText(
      bulletStorePath,
      JSON.stringify(bulletStore, null, 2),
    );

    const profile = await this.prisma.profile.create({
      data: {
        userId: user.id,
        version: nextVersion,
        status: 'draft',
        profileMdPath,
        bulletStorePath,
        documents: {
          create: parsedDocs.map((d) => ({
            filename: d.filename,
            kind: d.kind,
            storedPath: d.storedPath,
            parsedText: d.text,
          })),
        },
      },
    });

    return this.toResponse(profile.id, profile.version, profile.status, profileMd, bulletStore);
  }

  async getLatest(): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.findFirst({
      where: { userId: LOCAL_USER_ID },
      orderBy: { version: 'desc' },
    });
    if (!profile) {
      throw new NotFoundException('No profile found yet — run Analyze first.');
    }
    return this.loadResponse(profile.id);
  }

  async updateDraft(id: string, profileMd: string): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException(`Profile ${id} not found.`);

    await this.workspace.writeText(profile.profileMdPath, profileMd);
    return this.loadResponse(id);
  }

  async confirm(id: string): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException(`Profile ${id} not found.`);

    await this.prisma.profile.update({
      where: { id },
      data: { status: 'confirmed' },
    });
    return this.loadResponse(id);
  }

  private async loadResponse(id: string): Promise<ProfileResponse> {
    const profile = await this.prisma.profile.findUnique({ where: { id } });
    if (!profile) throw new NotFoundException(`Profile ${id} not found.`);

    const profileMd = await this.workspace.readText(profile.profileMdPath);
    const bulletStoreRaw = await this.workspace.readText(profile.bulletStorePath);
    const bulletStore = JSON.parse(bulletStoreRaw) as BulletStore;

    return this.toResponse(profile.id, profile.version, profile.status, profileMd, bulletStore);
  }

  private toResponse(
    id: string,
    version: number,
    status: string,
    profileMd: string,
    bulletStore: BulletStore,
  ): ProfileResponse {
    return {
      id,
      version,
      status: status === 'confirmed' ? 'confirmed' : 'draft',
      profileMd,
      bulletStore,
    };
  }

  private async parseAndStore(
    userId: string,
    file: UploadedFile,
    kind: string,
  ): Promise<ParsedDoc> {
    let text: string;
    try {
      text = await this.parser.parse(file.originalname, file.buffer);
    } catch (err) {
      if (err instanceof ScannedDocumentError) {
        throw new UnprocessableEntityException(err.message);
      }
      if (err instanceof UnsupportedFileTypeError) {
        throw new BadRequestException(err.message);
      }
      throw err;
    }
    const relPath = path.join(
      this.workspace.userDir(userId),
      `${Date.now()}-${file.originalname}`,
    );
    await this.workspace.writeBinary(relPath, file.buffer);
    return { filename: file.originalname, kind, text, storedPath: relPath };
  }
}
