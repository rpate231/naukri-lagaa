import { ServiceUnavailableException } from '@nestjs/common';
import { AIProvider } from '../ai-provider/ai-provider.interface';
import { ProfileSynthesisService } from './profile-synthesis.service';

function fakeProvider(responses: string[]): AIProvider {
  let call = 0;
  return {
    name: 'fake',
    complete: jest.fn(async () => responses[Math.min(call++, responses.length - 1)]),
  };
}

describe('ProfileSynthesisService', () => {
  describe('synthesizeProfileMd', () => {
    it('retries once and succeeds when the model goes conversational then recovers', async () => {
      const conversational =
        "It appears that you have provided several documents. Please let me know what you'd like me to do.";
      const valid = '### Summary\n\nBackend engineer.';
      const service = new ProfileSynthesisService(
        fakeProvider([conversational, valid]),
      );

      const result = await service.synthesizeProfileMd('corpus', 'Jane Doe');
      expect(result).toBe(valid);
    });

    it('throws ServiceUnavailableException when the model stays conversational', async () => {
      const conversational =
        'I can help with that — would you like a summary or a formatting pass?';
      const service = new ProfileSynthesisService(
        fakeProvider([conversational, conversational]),
      );

      await expect(
        service.synthesizeProfileMd('corpus', 'Jane Doe'),
      ).rejects.toThrow(ServiceUnavailableException);
    });

    it('accepts a well-formed profile on the first try', async () => {
      const valid = '# Jane Doe\n\n### Summary\n\nBackend engineer.';
      const service = new ProfileSynthesisService(fakeProvider([valid]));

      const result = await service.synthesizeProfileMd('corpus', 'Jane Doe');
      expect(result).toBe(valid);
    });
  });

  describe('synthesizeBulletStore', () => {
    it('retries once and succeeds when the first response is not JSON', async () => {
      const conversational = 'It seems like you provided project reports.';
      const valid = JSON.stringify({ roles: [], skills: ['Python'] });
      const service = new ProfileSynthesisService(
        fakeProvider([conversational, valid]),
      );

      const result = await service.synthesizeBulletStore('corpus');
      expect(result).toEqual({ roles: [], skills: ['Python'] });
    });

    it('extracts JSON wrapped in prose or code fences', async () => {
      const wrapped =
        'Here you go:\n```json\n{"roles":[],"skills":["Go"]}\n```\nLet me know if you need changes.';
      const service = new ProfileSynthesisService(fakeProvider([wrapped]));

      const result = await service.synthesizeBulletStore('corpus');
      expect(result).toEqual({ roles: [], skills: ['Go'] });
    });

    it('throws ServiceUnavailableException after two malformed attempts', async () => {
      const conversational = 'There is no specific question here.';
      const service = new ProfileSynthesisService(
        fakeProvider([conversational, conversational]),
      );

      await expect(service.synthesizeBulletStore('corpus')).rejects.toThrow(
        ServiceUnavailableException,
      );
    });
  });
});
