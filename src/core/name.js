export const MAX_NAME_LENGTH = 60;

/** @returns {{ok: true, value: string} | {ok: false, error: 'empty' | 'too_large'}} */
export function parseName(text) {
  const value = text.trim();
  if (value === '') return { ok: false, error: 'empty' };
  return value.length > MAX_NAME_LENGTH ? { ok: false, error: 'too_large' } : { ok: true, value };
}
