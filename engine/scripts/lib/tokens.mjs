// Reading tokens/tokens.json (D07) for synthesis and component specs: leaves, per-theme resolution, and the token
// group a path belongs to. The Dart emitter has its own copy of themed/follow; these re-export them.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { themed, follow } from '../tokens/dart.mjs';

export { themed, follow };
export const isLeaf = (v) => v && typeof v === 'object' && '$value' in v;
export const REF = /^\{([a-z0-9-]+(?:\.[a-z0-9-]+)+)\}$/;
export const getPath = (o, path) => path.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);

export async function loadTokens(root) {
  return JSON.parse(await readFile(join(root, 'tokens', 'tokens.json'), 'utf8'));
}

/** Every leaf under node as [pathParts, leaf], skipping $-keys. */
export function leaves(node, prefix = []) {
  if (isLeaf(node)) return [[prefix, node]];
  const out = [];
  if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) out.push(...leaves(v, [...prefix, k]));
  return out;
}

/** The theme ids a token file has: always light, plus dark when theme.dark exists. */
export const themeIds = (T) => ['light', ...(T.theme?.dark ? ['dark'] : [])];

/**
 * Resolve a value (a ref or a literal) in one theme. Type roles ({fontFamily: ref, ...}) resolve field by field.
 * Returns the final literal. Throws on a ref that does not resolve.
 */
export function makeResolver(T) {
  const trees = Object.fromEntries(themeIds(T).map((id) => [id, themed(T, id === 'light' ? null : id)]));
  const deep = (tree, v) => {
    if (Array.isArray(v)) return v.map((x) => (x && typeof x === 'object' ? deep(tree, x) : x)); // shadows: color may be a ref
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? follow(tree, x).value : x]));
    return v;
  };
  return (value, theme = 'light') => {
    const tree = trees[theme] ?? trees.light;
    return deep(tree, follow(tree, value).value);
  };
}

/** The value of the leaf at a dotted path, resolved in a theme. */
export function resolvePath(T, path, theme = 'light') {
  return makeResolver(T)(`{${path}}`, theme);
}
