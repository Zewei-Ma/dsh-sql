const readBlocked = new Set([
  'INTO', 'UPDATE', 'INSERT', 'DELETE', 'REPLACE', 'CALL', 'ALTER', 'DROP', 'CREATE', 'TRUNCATE',
  'LOCK', 'UNLOCK', 'OUTFILE', 'DUMPFILE', 'LOAD_FILE', 'LOAD_EXTENSION', 'WRITEFILE', 'READFILE',
  'ATTACH', 'DETACH', 'EXECUTE', 'GRANT', 'REVOKE', 'NEXTVAL', 'SETVAL', 'GET_LOCK', 'RELEASE_LOCK',
  'RELEASE_ALL_LOCKS', 'FOR', 'PG_TERMINATE_BACKEND', 'PG_CANCEL_BACKEND', 'SET_CONFIG',
]);
const writeStatements = new Set(['INSERT', 'UPDATE', 'DELETE']);

// Deliberately small common SQL subset. Native prepared statements and engine access controls are independent layers.
export function validateSql(input, mode, engine) {
  if (typeof input !== 'string' || !input.trim() || input.length > 8192 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(input)) {
    throw new Error('SQL must contain 1–8192 characters without control characters.');
  }
  const text = input.trim();
  const tokens = [];
  const identifiers = [];
  let end = text.length;
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    if (/\s/u.test(ch)) { i++; continue; }
    if (ch === ';') {
      if (i !== text.length - 1) throw new Error('Only one SQL statement is allowed.');
      end = i;
      break;
    }
    if (text.startsWith('--', i) || text.startsWith('/*', i) || ch === '#' || ch === '\\' || ch === '@') {
      throw new Error('SQL comments, backslash escapes and session variables are not supported.');
    }
    if (ch === '$') {
      const match = engine === 'postgresql' && /^\$[1-9][0-9]*/.exec(text.slice(i));
      if (!match) throw new Error('Only PostgreSQL numbered placeholders may start with $.');
      i += match[0].length;
      continue;
    }
    if (ch === "'" || ch === '"' || (ch === '`' && engine !== 'postgresql') || (ch === '[' && engine === 'sqlite')) {
      const close = ch === '[' ? ']' : ch;
      if (ch === "'" && engine === 'postgresql' && /[Ee]/.test(text[i - 1] ?? '')) throw new Error('Escape strings are not supported.');
      let value = '';
      let closed = false;
      for (++i; i < text.length; ++i) {
        if (text[i] === '\\') throw new Error('Use bound parameters for text with backslashes.');
        if (text[i] !== close) { value += text[i]; continue; }
        if (ch !== '[' && text[i + 1] === close) { value += close; i++; continue; }
        closed = true; i++; break;
      }
      if (!closed) throw new Error('Unterminated SQL quote.');
      if (ch !== "'") identifiers.push(value.toUpperCase());
      continue;
    }
    const word = /^[A-Za-z_][A-Za-z_0-9]*/.exec(text.slice(i));
    if (word) { tokens.push(word[0].toUpperCase()); i += word[0].length; continue; }
    if ('`[]'.includes(ch)) throw new Error('Unsupported SQL quoting.');
    i++;
  }
  const first = /^([A-Za-z_][A-Za-z_0-9]*)\b/.exec(text)?.[1]?.toUpperCase();
  if (mode === 'read') {
    if (first !== 'SELECT' || [...tokens, ...identifiers].some((token) => readBlocked.has(token) || /^(PG_ADVISORY_|PG_TRY_ADVISORY_|PG_READ_|PG_LS_|LO_|DBLINK)/.test(token))) {
      throw new Error('Read tools accept only plain SELECT statements without write, locking or external-access clauses.');
    }
  } else if (mode !== 'write' || !writeStatements.has(first)) {
    throw new Error('Write tools accept only a single INSERT, UPDATE or DELETE statement.');
  } else if (tokens.includes('RETURNING') || (tokens.includes('INTO') && first !== 'INSERT')) {
    throw new Error('Write tools do not accept result-returning statements.');
  }
  return { sql: text.slice(0, end).trimEnd(), operation: first };
}
