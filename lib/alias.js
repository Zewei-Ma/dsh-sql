export const ALIAS_MAX_LENGTH = 48;

const aliasPattern = /^\p{L}[\p{L}\p{N}_-]*$/u;

/** A connection alias starts with a Unicode letter and is at most 48 code points. */
export function isValidAlias(value) {
  return typeof value === 'string' &&
    Array.from(value).length <= ALIAS_MAX_LENGTH &&
    aliasPattern.exec(value)?.[0].length === value.length;
}
