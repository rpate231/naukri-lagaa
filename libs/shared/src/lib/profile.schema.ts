import { z } from 'zod';

// Page 1 output — the generalized master_resume.yaml: a truthful, per-role
// bullet superset plus a skills inventory. Tailoring (Page 3) only ever
// selects/reorders/rephrases from this set, never invents beyond it.
export const RoleBulletsSchema = z.object({
  company: z.string(),
  title: z.string(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  bullets: z.array(z.string()),
});

export const BulletStoreSchema = z.object({
  roles: z.array(RoleBulletsSchema),
  skills: z.array(z.string()),
});

export type RoleBullets = z.infer<typeof RoleBulletsSchema>;
export type BulletStore = z.infer<typeof BulletStoreSchema>;

export const ProfileResponseSchema = z.object({
  id: z.string(),
  version: z.number(),
  status: z.enum(['draft', 'confirmed']),
  profileMd: z.string(),
  bulletStore: BulletStoreSchema,
});

export type ProfileResponse = z.infer<typeof ProfileResponseSchema>;

export const UpdateProfileBodySchema = z.object({
  profileMd: z.string().min(1),
});

export type UpdateProfileBody = z.infer<typeof UpdateProfileBodySchema>;
