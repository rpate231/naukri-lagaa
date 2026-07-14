import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ProfileResponse } from 'shared';

export interface AnalyzeProfilePayload {
  name: string;
  resume?: File;
  resumeText?: string;
  cv?: File;
  certificates: File[];
  history: File[];
}

@Injectable({ providedIn: 'root' })
export class ProfileApiService {
  private readonly http = inject(HttpClient);
  private readonly base = '/api/profile';

  async analyze(payload: AnalyzeProfilePayload): Promise<ProfileResponse> {
    const form = new FormData();
    form.set('name', payload.name);
    if (payload.resume) form.set('resume', payload.resume);
    if (payload.resumeText) form.set('resumeText', payload.resumeText);
    if (payload.cv) form.set('cv', payload.cv);
    for (const file of payload.certificates) form.append('certificates', file);
    for (const file of payload.history) form.append('history', file);

    return firstValueFrom(
      this.http.post<ProfileResponse>(`${this.base}/analyze`, form),
    );
  }

  async getLatest(): Promise<ProfileResponse> {
    return firstValueFrom(
      this.http.get<ProfileResponse>(`${this.base}/latest`),
    );
  }

  async updateDraft(id: string, profileMd: string): Promise<ProfileResponse> {
    return firstValueFrom(
      this.http.patch<ProfileResponse>(`${this.base}/${id}`, { profileMd }),
    );
  }

  async confirm(id: string): Promise<ProfileResponse> {
    return firstValueFrom(
      this.http.post<ProfileResponse>(`${this.base}/${id}/confirm`, {}),
    );
  }
}
