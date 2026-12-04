import { z } from 'zod';
const pair = z
  .object({ fr: z.string().trim().min(1).max(80), en: z.string().trim().min(1).max(80) })
  .strict();
const colour = z.string().regex(/^#[0-9a-f]{6}$/i);
function luminance(hex: string) {
  const channels = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}
function contrast(a: string, b: string) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
export const badgeConfig = z
  .object({
    widthMm: z.number().min(40).max(200).default(85),
    heightMm: z.number().min(35).max(250).default(55),
    orientation: z.enum(['landscape', 'portrait']).default('landscape'),
    pageWidthMm: z.number().min(100).max(420).default(210),
    pageHeightMm: z.number().min(100).max(594).default(297),
    marginMm: z.number().min(3).max(40).default(10),
    gapMm: z.number().min(0).max(20).default(4),
    bleedMm: z.number().min(0).max(5).default(0),
    cropMarks: z.boolean().default(true),
    primary: colour.default('#42E1DD'),
    dark: colour.default('#00040B'),
    category: pair.default({ fr: 'Joueur', en: 'Player' }),
    logoMediaId: z.uuid().nullable().default(null),
    includeUsername: z.boolean().default(true),
    includeAvatar: z.boolean().default(true),
    includeNames: z.boolean().default(false),
    includeTeam: z.boolean().default(true),
    includeTournaments: z.boolean().default(true),
    includeQr: z.boolean().default(false),
  })
  .strict()
  .superRefine((config, ctx) => {
    if (contrast(config.dark, '#ffffff') < 4.5 || contrast(config.dark, config.primary) < 4.5)
      ctx.addIssue({ code: 'custom', message: 'BADGE_CONTRAST' });
    const width =
      config.orientation === 'landscape'
        ? Math.max(config.widthMm, config.heightMm)
        : Math.min(config.widthMm, config.heightMm);
    const height =
      config.orientation === 'landscape'
        ? Math.min(config.widthMm, config.heightMm)
        : Math.max(config.widthMm, config.heightMm);
    if (
      width + 2 * (config.marginMm + config.bleedMm) > config.pageWidthMm ||
      height + 2 * (config.marginMm + config.bleedMm) > config.pageHeightMm
    )
      ctx.addIssue({ code: 'custom', message: 'BADGE_LAYOUT_INVALID' });
    if (config.cropMarks && config.marginMm < config.bleedMm + 3)
      ctx.addIssue({ code: 'custom', message: 'BADGE_CROP_MARGIN_REQUIRED' });
    if (config.includeQr && (width < 75 || height < 50))
      ctx.addIssue({ code: 'custom', message: 'BADGE_QR_SPACE_REQUIRED' });
  });
export type BadgeConfig = z.infer<typeof badgeConfig>;
export const templateData = z
  .object({
    name: z.string().trim().min(1).max(100),
    enabled: z.boolean().default(false),
    config: badgeConfig,
  })
  .strict();
export const selectionInput = z
  .object({
    editionId: z.uuid(),
    tournamentId: z.uuid().optional(),
    teamId: z.uuid().optional(),
    state: z.enum(['pending', 'accepted', 'rejected', 'cancelled']).optional(),
    q: z.string().trim().max(100).default(''),
    page: z.number().int().min(1).max(100000).default(1),
  })
  .strict();
export const exportInput = z
  .object({
    templateId: z.uuid(),
    userIds: z.array(z.uuid()).min(1).max(200),
    tournamentId: z.uuid().optional(),
    language: z.enum(['fr', 'en']),
    mode: z.enum(['sheet', 'individual']).default('sheet'),
  })
  .strict();
export const mm = (value: number) => (value * 72) / 25.4;
export function badgeDimensions(config: BadgeConfig) {
  const [small, large] = [
    Math.min(config.widthMm, config.heightMm),
    Math.max(config.widthMm, config.heightMm),
  ];
  return config.orientation === 'landscape'
    ? { width: large, height: small }
    : { width: small, height: large };
}
export function badgeLayout(config: BadgeConfig, count: number) {
  const { width, height } = badgeDimensions(config),
    cellWidth = width + 2 * config.bleedMm,
    cellHeight = height + 2 * config.bleedMm;
  const columns = Math.floor(
    (config.pageWidthMm - 2 * config.marginMm + config.gapMm) / (cellWidth + config.gapMm),
  );
  const rows = Math.floor(
    (config.pageHeightMm - 2 * config.marginMm + config.gapMm) / (cellHeight + config.gapMm),
  );
  if (columns < 1 || rows < 1) throw Error('BADGE_LAYOUT_INVALID');
  const capacity = columns * rows;
  return {
    width,
    height,
    columns,
    rows,
    capacity,
    pages: Math.ceil(count / capacity),
    positions: Array.from({ length: count }, (_, index) => ({
      page: Math.floor(index / capacity),
      x: config.marginMm + config.bleedMm + (index % columns) * (cellWidth + config.gapMm),
      y:
        config.marginMm +
        config.bleedMm +
        (Math.floor(index / columns) % rows) * (cellHeight + config.gapMm),
    })),
  };
}
