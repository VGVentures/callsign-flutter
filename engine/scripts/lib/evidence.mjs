// Evidence candidate ids and the redirect map that keeps old citations working.
// An id is the candidate's kind plus a short hash of what it is (kind, normalized value, brand), so merging again
// after a late source never renumbers it. research/evidence-redirects.json maps ids that did change (the old
// sequential ids, or a value that became shared across brands) to their current id.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const evidenceKey = (kind, value, brand = '*') => `${kind}|${JSON.stringify(value)}|${brand}`;
export const evidenceId = (kind, value, brand = '*') => `${kind}-${createHash('sha1').update(evidenceKey(kind, value, brand)).digest('hex').slice(0, 8)}`;

export async function loadRedirects(root) {
  try { return JSON.parse(await readFile(join(root, 'research', 'evidence-redirects.json'), 'utf8')).redirects ?? {}; } catch { return {}; }
}

/** Follow redirects (at most a few hops) to the id a citation points at today. */
export function resolveId(id, redirects) {
  let cur = id;
  for (let i = 0; i < 8 && redirects[cur] && redirects[cur] !== cur; i++) cur = redirects[cur];
  return cur;
}
