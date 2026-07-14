import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { promises as fs } from 'fs';
import * as path from 'path';

// User-facing artifacts (profile.md, criteria.md, tailored PDFs) live here as
// real files, not blobs in SQLite — the DB only stores the relative path.
// Every path in/out of this service is relative to WORKSPACE_DIR and is
// bounds-checked so an uploaded filename or userId can't escape it.
@Injectable()
export class WorkspaceService {
  private readonly baseDir: string;

  constructor(private readonly config: ConfigService) {
    this.baseDir = path.resolve(
      process.cwd(),
      this.config.get<string>('WORKSPACE_DIR', './workspace'),
    );
  }

  userDir(userId: string): string {
    return path.join(userId, 'documents');
  }

  private resolve(relativePath: string): string {
    const resolved = path.resolve(this.baseDir, relativePath);
    if (
      resolved !== this.baseDir &&
      !resolved.startsWith(this.baseDir + path.sep)
    ) {
      throw new Error(`Path escapes workspace: ${relativePath}`);
    }
    return resolved;
  }

  async ensureUserDirs(userId: string): Promise<void> {
    await fs.mkdir(this.resolve(path.join(userId, 'documents')), {
      recursive: true,
    });
    await fs.mkdir(this.resolve(path.join(userId, 'resumes')), {
      recursive: true,
    });
  }

  async writeText(relativePath: string, content: string): Promise<string> {
    const abs = this.resolve(relativePath);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, content, 'utf-8');
    return relativePath;
  }

  async writeBinary(relativePath: string, data: Buffer): Promise<string> {
    const abs = this.resolve(relativePath);
    await fs.mkdir(path.dirname(abs), { recursive: true });
    await fs.writeFile(abs, data);
    return relativePath;
  }

  async readText(relativePath: string): Promise<string> {
    return fs.readFile(this.resolve(relativePath), 'utf-8');
  }

  absolutePath(relativePath: string): string {
    return this.resolve(relativePath);
  }
}
