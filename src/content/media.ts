import { z } from 'zod';
export const photoSchema = z.object({
  id: z.string(),
  editionId: z.string(),
  src: z.string().regex(/^\/images\//),
  alt: z.object({ fr: z.string().min(1), en: z.string().min(1) }),
  publicationPermission: z.object({ status: z.literal('approved'), reference: z.string().min(1) }),
});
export type ApprovedPhoto = z.infer<typeof photoSchema>;
// Empty until explicit publication evidence is available. Never put personal release documents here.
export const approvedPhotos: ApprovedPhoto[] = [];
