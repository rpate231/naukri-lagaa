import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CriteriaResponse, InterviewState } from 'shared';

@Injectable({ providedIn: 'root' })
export class CriteriaApiService {
  private readonly http = inject(HttpClient);

  startInterview() {
    return this.http.post<InterviewState>('/api/criteria/interview/start', {});
  }

  getInterview(criteriaId: string) {
    return this.http.get<InterviewState>(`/api/criteria/interview/${criteriaId}`);
  }

  submitAnswer(criteriaId: string, qaId: string, answer: string) {
    return this.http.post<InterviewState | CriteriaResponse>(
      `/api/criteria/interview/${criteriaId}/answer`,
      { qaId, answer },
    );
  }

  skipQuestion(criteriaId: string, qaId: string) {
    return this.http.post<InterviewState>(
      `/api/criteria/interview/${criteriaId}/skip`,
      { qaId },
    );
  }

  getCriteria(id: string) {
    return this.http.get<CriteriaResponse>(`/api/criteria/${id}`);
  }
}
