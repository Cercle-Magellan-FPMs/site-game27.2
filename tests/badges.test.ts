import { describe, it, expect } from 'vitest';
import {
  badgeConfig,
  badgeLayout,
  badgeDimensions,
  mm,
  templateData,
} from '../src/server/badges/model';
describe('badge print geometry and safe configuration', () => {
  it('fits eight default badges on A4 and starts a ninth on a new sheet', () => {
    const config = badgeConfig.parse({}),
      layout = badgeLayout(config, 9);
    expect(layout).toMatchObject({
      width: 85,
      height: 55,
      columns: 2,
      rows: 4,
      capacity: 8,
      pages: 2,
    });
    expect(layout.positions[8]).toEqual({ page: 1, x: 10, y: 10 });
    expect(mm(25.4)).toBeCloseTo(72, 10);
  });
  it('rotates the badge independently from the sheet', () => {
    const config = badgeConfig.parse({ orientation: 'portrait' });
    expect(badgeDimensions(config)).toEqual({ width: 55, height: 85 });
    expect(badgeLayout(config, 10).pages).toBe(2);
  });
  it('keeps bleed and crop marks inside margins without overlapping adjacent badges', () => {
    const config = badgeConfig.parse({ bleedMm: 2, marginMm: 10, gapMm: 4 }),
      layout = badgeLayout(config, 113);
    for (const [index, box] of layout.positions.entries()) {
      expect(box.x - config.bleedMm).toBeGreaterThanOrEqual(config.marginMm);
      expect(box.y - config.bleedMm).toBeGreaterThanOrEqual(config.marginMm);
      expect(box.x + layout.width + config.bleedMm).toBeLessThanOrEqual(
        config.pageWidthMm - config.marginMm,
      );
      expect(box.y + layout.height + config.bleedMm).toBeLessThanOrEqual(
        config.pageHeightMm - config.marginMm,
      );
      for (const other of layout.positions.slice(index + 1).filter((b) => b.page === box.page))
        expect(
          other.x >= box.x + layout.width + 2 * config.bleedMm ||
            box.x >= other.x + layout.width + 2 * config.bleedMm ||
            other.y >= box.y + layout.height + 2 * config.bleedMm ||
            box.y >= other.y + layout.height + 2 * config.bleedMm,
        ).toBe(true);
    }
  });
  it('rejects unusable geometry and extra active/financial configuration', () => {
    expect(() => badgeConfig.parse({ widthMm: 200, heightMm: 200 })).toThrow();
    expect(() => badgeConfig.parse({ marginMm: 3, bleedMm: 2 })).toThrow();
    expect(() => badgeConfig.parse({ widthMm: 45, heightMm: 40, includeQr: true })).toThrow();
    expect(() => badgeConfig.parse({ primary: 'red;url(https://example.invalid)' })).toThrow();
    expect(() => badgeConfig.parse({ html: '<script>bad()</script>' })).toThrow();
    expect(() => templateData.parse({ name: 'Test', config: {}, role: 'superadmin' })).toThrow();
    expect(() => badgeConfig.parse({ paid: true })).toThrow();
    expect(() => badgeConfig.parse({ dark: '#ffffff' })).toThrow();
  });
  it('keeps new templates operationally closed and personal names/QR opt-in', () => {
    const template = templateData.parse({ name: 'Fictional template', config: {} });
    expect(template.enabled).toBe(false);
    expect(template.config.includeNames).toBe(false);
    expect(template.config.includeQr).toBe(false);
  });
});
