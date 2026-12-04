import fontManifest from './fonts.json' with { type: 'json' };
import bidiFactory from 'bidi-js';
import PDFDocument from 'pdfkit';
import { create, type Font } from 'fontkit';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import QRCode from 'qrcode';
import { badgeConfig, badgeDimensions, badgeLayout, mm, type BadgeConfig } from './model';
export type BadgePerson = {
  id: string;
  nickname: string;
  username?: string | null;
  names?: string;
  team?: string;
  tournaments: string[];
  avatar?: Buffer;
  qrToken?: string;
};
export type BadgeEdition = { name: string; dates: string; logo?: Buffer };
type Face = { name: string; data: Buffer; face: Font };
let fontCache: Promise<Face[]> | undefined;
async function fonts() {
  return (fontCache ||= Promise.all(
    fontManifest
      .filter((entry) => /\.(ttf|otf)$/.test(entry.name))
      .map((entry) => entry.name)
      .map(async (name) => {
        const data = await readFile(
          path.resolve(process.env.BADGE_FONT_DIR || '.cache/badge-fonts', name),
        );
        const face = create(data);
        if (!('hasGlyphForCodePoint' in face)) throw Error('BADGE_FONT_INVALID');
        return { name, data, face };
      }),
  ).catch((error) => {
    fontCache = undefined;
    throw error;
  }));
}
const bidi = bidiFactory();
const ignorable = (c: string) => /[\u200c\u200d\ufe00-\ufe0f]/u.test(c);
const clean = (value: string) =>
  value
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
function runs(text: string, faces: Face[], warnings: Set<string>) {
  const whole = faces.find((f) =>
    [...text].every((c) => ignorable(c) || f.face.hasGlyphForCodePoint(c.codePointAt(0)!)),
  );
  const embedding = bidi.getEmbeddingLevels(text),
    mirrored = bidi.getMirroredCharactersMap(text, embedding.levels);
  const logical: { font: string; text: string; level: number }[] = [],
    owner: number[] = [];
  let offset = 0;
  for (const char of text) {
    const level = embedding.levels[offset],
      previous = logical.at(-1),
      content = mirrored.get(offset) || char;
    const priorFace =
      previous?.level === level ? faces.find((f) => f.name === previous.font) : undefined;
    const face =
      whole ||
      (priorFace &&
      (ignorable(content) || priorFace.face.hasGlyphForCodePoint(content.codePointAt(0)!))
        ? priorFace
        : faces.find((f) => f.face.hasGlyphForCodePoint(content.codePointAt(0)!)));
    if (!face) warnings.add('UNSUPPORTED_CHARACTERS');
    const font = face?.name || faces[0].name;
    if (previous?.font === font && previous.level === level) previous.text += face ? content : '?';
    else logical.push({ font, text: face ? content : '?', level });
    for (let i = 0; i < char.length; i++) owner[offset + i] = logical.length - 1;
    offset += char.length;
  }
  const order = Array.from({ length: text.length }, (_, i) => i);
  for (const [start, end] of bidi.getReorderSegments(text, embedding))
    order.splice(start, end - start + 1, ...order.slice(start, end + 1).reverse());
  const visual: typeof logical = [];
  const seen = new Set<number>();
  for (const index of order) {
    const part = owner[index];
    if (!seen.has(part)) {
      seen.add(part);
      visual.push(logical[part]);
    }
  }
  return visual;
}
function metrics(
  doc: PDFKit.PDFDocument,
  text: string,
  size: number,
  faces: Face[],
  warnings: Set<string>,
) {
  return runs(text, faces, warnings).reduce(
    (total, run) =>
      total + doc.font(run.font).fontSize(size).widthOfString(run.text, { features: [] }),
    0,
  );
}
function wrap(
  doc: PDFKit.PDFDocument,
  text: string,
  width: number,
  size: number,
  faces: Face[],
  warnings: Set<string>,
) {
  const chunks = [
    ...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(clean(text)),
  ].map((s) => s.segment);
  const lines: string[] = [];
  let current = '';
  for (const chunk of chunks) {
    if (current && metrics(doc, current + chunk, size, faces, warnings) > width) {
      const space = current.lastIndexOf(' ');
      if (space > 0) {
        lines.push(current.slice(0, space).trim());
        current = current.slice(space + 1) + chunk;
      } else {
        lines.push(current.trim());
        current = chunk.trimStart();
      }
    } else current += chunk;
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}
function block(
  doc: PDFKit.PDFDocument,
  text: string,
  x: number,
  y: number,
  width: number,
  height: number,
  size: number,
  min: number,
  faces: Face[],
  warnings: Set<string>,
  color: string,
) {
  text = clean(text);
  if (!text) return;
  let lines = wrap(doc, text, width, size, faces, warnings);
  while (
    (lines.length * size * 1.32 > height ||
      lines.some((line) => metrics(doc, line, size, faces, warnings) > width)) &&
    size > min
  ) {
    size -= 0.5;
    lines = wrap(doc, text, width, size, faces, warnings);
  }
  if (
    lines.length * size * 1.32 > height ||
    lines.some((line) => metrics(doc, line, size, faces, warnings) > width)
  )
    throw Error('BADGE_CONTENT_OVERFLOW');
  doc.fillColor(color);
  lines.forEach((line, index) => {
    let cursor = x;
    for (const run of runs(line, faces, warnings)) {
      doc
        .font(run.font)
        .fontSize(size)
        .text(run.text, cursor, y + index * size * 1.32, { lineBreak: false, features: [] });
      cursor += doc.widthOfString(run.text, { features: [] });
    }
  });
}
function cutMarks(doc: PDFKit.PDFDocument, x: number, y: number, w: number, h: number) {
  doc.save().strokeColor('#777777').lineWidth(0.3);
  for (const [cx, cy, sx, sy] of [
    [x, y, -1, -1],
    [x + w, y, 1, -1],
    [x, y + h, -1, 1],
    [x + w, y + h, 1, 1],
  ]) {
    doc
      .moveTo(cx + sx * mm(1), cy)
      .lineTo(cx + sx * mm(3), cy)
      .stroke();
    doc
      .moveTo(cx, cy + sy * mm(1))
      .lineTo(cx, cy + sy * mm(3))
      .stroke();
  }
  doc.restore();
}
export async function renderBadges(input: {
  config: BadgeConfig;
  edition: BadgeEdition;
  people: BadgePerson[];
  language: 'fr' | 'en';
  mode: 'sheet' | 'individual';
  sample?: boolean;
}) {
  const config = badgeConfig.parse(input.config),
    people = [...new Map(input.people.map((p) => [p.id, p])).values()];
  if (!people.length || people.length > 200) throw Error('BADGE_BATCH_LIMIT');
  const faces = await fonts(),
    warnings = new Set<string>(),
    layout = badgeLayout(config, people.length),
    dims = badgeDimensions(config);
  const doc = new PDFDocument({
    autoFirstPage: false,
    margin: 0,
    compress: true,
    info: {
      Title: 'GAME - ' + clean(input.edition.name),
      Author: 'Cercle Magellan',
      Subject: input.sample
        ? 'Sample badge - no admission right'
        : 'Visual badges - no admission right',
    },
  });
  faces.forEach((face) => doc.registerFont(face.name, face.data));
  const buffers: Buffer[] = [];
  let bytes = 0;
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (part: Buffer) => {
      bytes += part.length;
      if (bytes > 50 * 1024 * 1024) doc.destroy(Error('BADGE_BATCH_LIMIT'));
      else buffers.push(part);
    });
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);
  });
  // Attach a handler immediately, including when a content-fit error interrupts drawing.
  result.catch(() => {});
  try {
    let lastPage = -1;
    for (const [index, person] of people.entries()) {
      const slot = layout.positions[index],
        page = input.mode === 'individual' ? index : slot.page;
      if (page !== lastPage) {
        doc.addPage({
          size:
            input.mode === 'individual'
              ? [mm(dims.width + 2 * config.bleedMm), mm(dims.height + 2 * config.bleedMm)]
              : [mm(config.pageWidthMm), mm(config.pageHeightMm)],
          margin: 0,
        });
        lastPage = page;
      }
      const x = mm(input.mode === 'individual' ? config.bleedMm : slot.x),
        y = mm(input.mode === 'individual' ? config.bleedMm : slot.y),
        w = mm(dims.width),
        h = mm(dims.height),
        pad = mm(4),
        bleed = mm(config.bleedMm);
      doc
        .save()
        .rect(x - bleed, y - bleed, w + 2 * bleed, h + 2 * bleed)
        .clip();
      doc.rect(x - bleed, y - bleed, w + 2 * bleed, h + 2 * bleed).fill('#ffffff');
      doc.rect(x - bleed, y - bleed, w + 2 * bleed, mm(10) + bleed).fill(config.dark);
      if (input.edition.logo)
        doc.image(input.edition.logo, x + pad, y + mm(1), { fit: [mm(11), mm(8)] });
      const titleX = x + pad + (input.edition.logo ? mm(14) : 0),
        titleW = x + w - pad - titleX;
      block(
        doc,
        input.edition.name,
        titleX,
        y + mm(1),
        titleW,
        mm(5),
        11,
        6,
        faces,
        warnings,
        '#ffffff',
      );
      block(
        doc,
        input.edition.dates,
        titleX,
        y + mm(6),
        titleW,
        mm(3),
        6,
        5,
        faces,
        warnings,
        '#ffffff',
      );
      doc.rect(x, y + mm(10), w, mm(6)).fill(config.primary);
      block(
        doc,
        config.category[input.language],
        x + pad,
        y + mm(10.7),
        w - 2 * pad,
        mm(5),
        9,
        6,
        faces,
        warnings,
        config.dark,
      );
      const qrWidth = config.includeQr && person.qrToken ? mm(22) : 0,
        avatarWidth = config.includeAvatar ? mm(17) : 0;
      const nameX = x + pad + avatarWidth,
        nameWidth = w - 2 * pad - avatarWidth - qrWidth;
      if (config.includeAvatar) {
        if (person.avatar) doc.image(person.avatar, x + pad, y + mm(19), { fit: [mm(14), mm(14)] });
        else {
          doc.rect(x + pad, y + mm(19), mm(14), mm(14)).fill(config.primary);
          doc
            .fillColor(config.dark)
            .rect(x + mm(7), y + mm(23), mm(2), mm(2))
            .fill()
            .rect(x + mm(12), y + mm(23), mm(2), mm(2))
            .fill()
            .rect(x + mm(7), y + mm(29), mm(7), mm(1))
            .fill();
        }
      }
      block(
        doc,
        clean(person.nickname).replace(/\p{Default_Ignorable_Code_Point}/gu, '')
          ? person.nickname
          : person.username || 'GAME',
        nameX,
        y + mm(18),
        nameWidth,
        mm(12),
        16,
        7,
        faces,
        warnings,
        config.dark,
      );
      if (config.includeUsername && person.username)
        block(
          doc,
          '@' + person.username,
          nameX,
          y + mm(30),
          nameWidth,
          mm(4),
          8,
          6,
          faces,
          warnings,
          config.dark,
        );
      let lower = y + mm(35);
      if (config.includeNames && person.names) {
        block(
          doc,
          person.names,
          x + pad,
          lower,
          w - 2 * pad - qrWidth,
          mm(5),
          8,
          6,
          faces,
          warnings,
          config.dark,
        );
        lower += mm(5);
      }
      const lines = [
        ...(config.includeTeam && person.team ? [person.team] : []),
        ...(config.includeTournaments ? person.tournaments : []),
      ];
      block(
        doc,
        lines.join(' / '),
        x + pad,
        lower,
        w - 2 * pad - qrWidth,
        y + h - mm(4) - lower,
        8,
        6,
        faces,
        warnings,
        config.dark,
      );
      if (qrWidth) {
        const qr = await QRCode.toBuffer(person.qrToken!, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: 'M',
        });
        doc.image(qr, x + w - pad - mm(20), y + h - pad - mm(20), {
          width: mm(20),
          height: mm(20),
        });
      }
      if (input.sample) {
        doc.save().fillColor('#b91c1c').opacity(0.85);
        block(
          doc,
          'DEMO - NO ADMISSION',
          x + pad,
          y + h - mm(4),
          w - 2 * pad,
          mm(4),
          7,
          5,
          faces,
          warnings,
          '#b91c1c',
        );
        doc.restore();
      }
      doc.restore();
      if (config.cropMarks && input.mode === 'sheet') cutMarks(doc, x, y, w, h);
    }
    if (!input.sample && warnings.has('UNSUPPORTED_CHARACTERS'))
      throw Error('BADGE_UNSUPPORTED_CHARACTERS');
    doc.end();
    return {
      bytes: await result,
      pages: input.mode === 'individual' ? people.length : layout.pages,
      count: people.length,
      warnings: [...warnings],
    };
  } catch (error) {
    doc.destroy();
    throw error;
  }
}
