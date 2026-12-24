import z from 'zod';

export const profileValidation = {
  switchProfileInput: z.object({
    profileId: z.coerce.number().int().positive(),
  }),
  createProfileInput: z.object({
    name: z.string(),
    avatar: z.string().optional(),
    isDefault: z.boolean().default(false),
  }),
  updateProfileInput: z.object({
    id: z.coerce.number().int().positive(),
    input: z.object({
      name: z.string(),
      avatar: z.string().optional(),
    }),
  }),
  setDefaultProfileInput: z.object({
    id: z.coerce.number().int().positive(),
  }),
  getProfileInput: z.object({
    id: z.coerce.number().int().positive(),
  }),
  deleteProfileInput: z.object({
    id: z.coerce.number().int().positive(),
  }),
};
