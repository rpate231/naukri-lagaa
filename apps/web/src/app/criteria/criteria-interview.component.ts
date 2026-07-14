import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CriteriaResponse, InterviewState } from 'shared';
import { CriteriaApiService } from './criteria-api.service';

@Component({
  selector: 'app-criteria-interview',
  imports: [FormsModule],
  templateUrl: './criteria-interview.component.html',
  styleUrl: './criteria-interview.component.scss',
})
export class CriteriaInterviewComponent {
  private readonly api = inject(CriteriaApiService);

  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly interview = signal<InterviewState | null>(null);
  readonly completed = signal<CriteriaResponse | null>(null);
  readonly answerText = signal('');

  readonly progressLabel = computed(() => {
    const state = this.interview();
    if (!state) return '';
    const suffix =
      state.phase === 'skipped_review' ? ' (returning skipped)' : '';
    return `Question ${state.questionNumber} of ${state.totalQuestions}${suffix}`;
  });

  readonly progressPercent = computed(() => {
    const state = this.interview();
    if (!state) return 0;
    return Math.round((state.answeredCount / state.totalQuestions) * 100);
  });

  constructor() {
    this.beginInterview();
  }

  beginInterview(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.startInterview().subscribe({
      next: (state) => {
        this.interview.set(state);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message ?? 'Failed to start interview.');
        this.loading.set(false);
      },
    });
  }

  submitAnswer(): void {
    const state = this.interview();
    const answer = this.answerText().trim();
    if (!state || !answer) return;

    this.loading.set(true);
    this.error.set(null);
    this.api.submitAnswer(state.criteriaId, state.qaId, answer).subscribe({
      next: (result) => this.handleStepResult(result),
      error: (err) => {
        this.error.set(err?.error?.message ?? 'Failed to submit answer.');
        this.loading.set(false);
      },
    });
  }

  skipQuestion(): void {
    const state = this.interview();
    if (!state?.canSkip) return;

    this.loading.set(true);
    this.error.set(null);
    this.api.skipQuestion(state.criteriaId, state.qaId).subscribe({
      next: (next) => {
        this.interview.set(next);
        this.answerText.set('');
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.message ?? 'Failed to skip question.');
        this.loading.set(false);
      },
    });
  }

  downloadCriteria(): void {
    const criteria = this.completed();
    if (!criteria) return;
    window.open(`/api/criteria/${criteria.id}/download`, '_blank');
  }

  private handleStepResult(result: InterviewState | CriteriaResponse): void {
    if ('question' in result) {
      this.interview.set(result);
      this.answerText.set('');
      this.loading.set(false);
      return;
    }

    this.completed.set(result);
    this.interview.set(null);
    this.loading.set(false);
  }
}
