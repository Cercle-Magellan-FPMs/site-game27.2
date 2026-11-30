import { z } from 'zod';
import { createHash } from 'node:crypto';
import { formSchema } from '../cms/model';
import { AccessError } from '../auth/context';
export const activeEntryStates = ['draft', 'pending', 'accepted', 'waitlisted'];
export const submittedEntryStates = ['pending', 'accepted', 'waitlisted'];
export const decisionReason = z.string().trim().min(10).max(500);
export const teamName = z
  .string()
  .normalize('NFKC')
  .trim()
  .min(2)
  .max(40)
  .regex(/^[\p{L}\p{N} _.'()\-]+$/u)
  .refine(
    (v) =>
      !['admin', 'administrator', 'administrateur', 'superadmin', 'comitee', 'magellan'].includes(
        v.toLocaleLowerCase('fr'),
      ),
  );
export const teamNameKey = (name: string) =>
  name.normalize('NFKC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
export function regulationSnapshot(kind: 'edition' | 'tournament', data: Record<string, any>) {
  return kind === 'edition'
    ? {
        rules: data.rules,
        participationConditions: data.participationConditions,
        minorsConditions: data.minorsConditions,
        visitorConditions: data.visitorConditions,
        cancellation: data.cancellation,
      }
    : {
        rules: data.rules,
        eligibility: data.eligibility,
        replacementConditions: data.replacementConditions,
      };
}
export function regulationHash(kind: 'edition' | 'tournament', data: Record<string, any>) {
  return createHash('sha256')
    .update(JSON.stringify(regulationSnapshot(kind, data)))
    .digest('hex');
}
export function validateAnswers(
  definition: unknown,
  scope: 'individual' | 'collective',
  input: unknown,
) {
  const definitionValue = formSchema.parse(definition);
  const data = z.record(z.uuid(), z.unknown()).parse(input);
  const fields = definitionValue.fields.filter((f) => f.scope === scope);
  if (Object.keys(data).some((id) => !fields.some((f) => f.id === id)))
    throw new AccessError('INVALID_FORM_ANSWERS', 400);
  const result: Record<string, unknown> = {};
  for (const f of fields) {
    let value = data[f.id];
    const empty =
      value === undefined ||
      value === null ||
      value === '' ||
      (Array.isArray(value) && !value.length);
    if (empty) {
      if (f.required) throw new AccessError('FORM_INCOMPLETE', 400);
      continue;
    }
    if (f.type === 'short-text' || f.type === 'long-text')
      value = z
        .string()
        .trim()
        .min(f.minLength ?? (f.required ? 1 : 0))
        .max(f.maxLength ?? (f.type === 'short-text' ? 300 : 3000))
        .parse(value);
    else if (f.type === 'number')
      value = z
        .number()
        .min(f.min ?? -Number.MAX_SAFE_INTEGER)
        .max(f.max ?? Number.MAX_SAFE_INTEGER)
        .parse(value);
    else if (f.type === 'url')
      value = z
        .url()
        .max(2048)
        .refine((v) => new URL(v).protocol === 'https:')
        .parse(value);
    else if (f.type === 'checkbox') {
      value = z.boolean().parse(value);
      if (f.required && !value) throw new AccessError('FORM_INCOMPLETE', 400);
    } else if (f.type === 'select')
      value = z
        .string()
        .refine((v) => f.options.some((o) => o.id === v))
        .parse(value);
    else
      value = z
        .array(z.string().refine((v) => f.options.some((o) => o.id === v)))
        .max(f.options.length)
        .refine((v) => new Set(v).size === v.length)
        .parse(value);
    result[f.id] = value;
  }
  return result;
}
export function inWindow(start: unknown, end: unknown, now = Date.now()) {
  return (
    typeof start === 'string' &&
    typeof end === 'string' &&
    Date.parse(start) <= now &&
    Date.parse(end) > now
  );
}
