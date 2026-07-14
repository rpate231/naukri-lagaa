import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ProfileResponse } from 'shared';
import { ProfileApiService } from './profile-api.service';

type View = 'intake' | 'review' | 'confirmed';

@Component({
  selector: 'app-profile-intake',
  imports: [FormsModule, RouterLink],
  templateUrl: './profile-intake.component.html',
  styleUrl: './profile-intake.component.scss',
})
export class ProfileIntakeComponent {
  private readonly api = inject(ProfileApiService);

  readonly loading = signal(false);
  readonly bootstrapping = signal(true);
  readonly error = signal<string | null>(null);
  readonly profile = signal<ProfileResponse | null>(null);
  readonly editedMd = signal('');

  readonly name = signal('');
  readonly resumeFile = signal<File | null>(null);
  readonly resumeFileName = computed(() => this.resumeFile()?.name ?? '');
  readonly resumeText = signal('');
  readonly needsPasteFallback = signal(false);
  readonly cvFile = signal<File | null>(null);
  readonly certificateFiles = signal<File[]>([]);
  readonly historyFiles = signal<File[]>([]);

  readonly view = computed<View>(() => {
    const p = this.profile();
    if (!p) return 'intake';
    return p.status === 'confirmed' ? 'confirmed' : 'review';
  });

  constructor() {
    this.loadExisting();
  }

  private async loadExisting(): Promise<void> {
    try {
      const p = await this.api.getLatest();
      this.profile.set(p);
      this.editedMd.set(p.profileMd);
    } catch {
      // No profile yet — stay on the intake form.
    } finally {
      this.bootstrapping.set(false);
    }
  }

  onResumeSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.resumeFile.set(file);
    if (file) this.needsPasteFallback.set(false);
  }

  onCvSelected(event: Event): void {
    this.cvFile.set((event.target as HTMLInputElement).files?.[0] ?? null);
  }

  onCertificatesSelected(event: Event): void {
    this.certificateFiles.set(
      Array.from((event.target as HTMLInputElement).files ?? []),
    );
  }

  onHistorySelected(event: Event): void {
    this.historyFiles.set(
      Array.from((event.target as HTMLInputElement).files ?? []),
    );
  }

  get canAnalyze(): boolean {
    const hasResumeInput = this.needsPasteFallback()
      ? this.resumeText().trim().length > 0
      : this.resumeFile() !== null;
    return this.name().trim().length > 0 && hasResumeInput && !this.loading();
  }

  async analyze(): Promise<void> {
    this.error.set(null);
    this.loading.set(true);
    try {
      const result = await this.api.analyze({
        name: this.name().trim(),
        resume: this.needsPasteFallback() ? undefined : this.resumeFile() ?? undefined,
        resumeText: this.needsPasteFallback() ? this.resumeText().trim() : undefined,
        cv: this.cvFile() ?? undefined,
        certificates: this.certificateFiles(),
        history: this.historyFiles(),
      });
      this.profile.set(result);
      this.editedMd.set(result.profileMd);
    } catch (err) {
      if (err instanceof HttpErrorResponse && err.status === 422) {
        this.needsPasteFallback.set(true);
        this.error.set(
          err.error?.message ??
            "Couldn't extract text from that file — paste your resume as text below and try again.",
        );
      } else if (err instanceof HttpErrorResponse) {
        this.error.set(err.error?.message ?? 'Analyze failed — try again.');
      } else {
        this.error.set('Analyze failed — try again.');
      }
    } finally {
      this.loading.set(false);
    }
  }

  async saveEdit(): Promise<void> {
    const p = this.profile();
    if (!p) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      const updated = await this.api.updateDraft(p.id, this.editedMd());
      this.profile.set(updated);
    } catch {
      this.error.set('Could not save your edits — try again.');
    } finally {
      this.loading.set(false);
    }
  }

  async confirm(): Promise<void> {
    const p = this.profile();
    if (!p) return;
    this.loading.set(true);
    this.error.set(null);
    try {
      await this.saveEditSilently(p.id);
      const confirmed = await this.api.confirm(p.id);
      this.profile.set(confirmed);
    } catch {
      this.error.set('Could not confirm your profile — try again.');
    } finally {
      this.loading.set(false);
    }
  }

  private async saveEditSilently(id: string): Promise<void> {
    const updated = await this.api.updateDraft(id, this.editedMd());
    this.profile.set(updated);
  }

  startOver(): void {
    this.profile.set(null);
    this.needsPasteFallback.set(false);
    this.resumeFile.set(null);
    this.resumeText.set('');
  }
}
