// Minimal JSON Schema validator (the subset callsign-flutter schemas use; ported from callsign-brand-forge). Zero dependencies.
// Supports: type (string or array), const, enum, required, properties, additionalProperties (bool|schema), items,
// minItems, minLength, minProperties, minimum, maximum, pattern, propertyNames, $ref (#/$defs/...).
// Returns an array of "path: message" strings; empty means valid.

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const typeOk = (want, v) => {
  const t = typeOf(v);
  return want === t || (want === 'number' && t === 'integer');
};

export function validate(schema, data) {
  const errors = [];
  const root = schema;
  const deref = (s) => {
    // Keywords next to a $ref apply too (draft 2020-12), so siblings are merged over the target.
    while (s && s.$ref) {
      if (!s.$ref.startsWith('#/')) throw new Error('Only local $ref supported: ' + s.$ref);
      const { $ref, ...siblings } = s;
      s = { ...$ref.slice(2).split('/').reduce((o, k) => o?.[k], root), ...siblings };
    }
    return s;
  };
  (function check(s, v, path) {
    s = deref(s);
    if (!s || s === true) return;
    const err = (m) => errors.push(`${path || '(root)'}: ${m}`);
    if ('const' in s && JSON.stringify(v) !== JSON.stringify(s.const)) return err(`must equal ${JSON.stringify(s.const)}`);
    if (s.enum && !s.enum.some((e) => JSON.stringify(e) === JSON.stringify(v))) return err(`must be one of ${s.enum.join(', ')}`);
    if (s.type && ![].concat(s.type).some((t) => typeOk(t, v))) return err(`must be ${[].concat(s.type).join(' or ')}, got ${typeOf(v)}`);
    const t = typeOf(v);
    if (t === 'string') {
      if (s.minLength != null && v.length < s.minLength) err(`must have length >= ${s.minLength}`);
      if (s.pattern && !new RegExp(s.pattern).test(v)) err(`must match ${s.pattern}`);
    }
    if (t === 'integer' || t === 'number') {
      if (s.minimum != null && v < s.minimum) err(`must be >= ${s.minimum}`);
      if (s.maximum != null && v > s.maximum) err(`must be <= ${s.maximum}`);
    }
    if (t === 'array') {
      if (s.minItems != null && v.length < s.minItems) err(`must have >= ${s.minItems} items`);
      if (s.items) v.forEach((x, i) => check(s.items, x, `${path}[${i}]`));
    }
    if (t === 'object') {
      for (const k of s.required ?? []) if (!(k in v)) err(`missing required "${k}"`);
      if (s.minProperties != null && Object.keys(v).length < s.minProperties) err(`must have >= ${s.minProperties} properties`);
      if (s.propertyNames) for (const k of Object.keys(v)) { const pn = deref(s.propertyNames); if (pn.pattern && !new RegExp(pn.pattern).test(k)) err(`property name "${k}" must match ${pn.pattern}`); }
      for (const [k, x] of Object.entries(v)) {
        const p = path ? `${path}.${k}` : k;
        if (s.properties && k in s.properties) check(s.properties[k], x, p);
        else if (s.additionalProperties === false) err(`unexpected property "${k}"`);
        else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(s.additionalProperties, x, p);
      }
    }
  })(schema, data, '');
  return errors;
}


// Cross-field checks for brand.config that JSON Schema can't express.
export function checkConfig(cfg) {
  const errors = [];
  if (cfg.brands.length !== 1) errors.push(`brands: v1 generates one brand per package, got ${cfg.brands.length}`);
  const ids = cfg.brands.map((b) => b.id);
  for (const a of cfg.authoritative ?? []) if (a.brand && !ids.includes(a.brand)) errors.push(`authoritative: unknown brand "${a.brand}"`);
  for (const b of cfg.brands) {
    const n = (b.urls?.length ?? 0) + (b.apps?.length ?? 0) + (b.figma?.length ?? 0) + (b.docs?.length ?? 0) + (b.assets?.length ?? 0);
    if (!n && b.search === false) errors.push(`brands.${b.id}: no sources and search disabled`);
  }
  const dupPlatforms = cfg.platforms.filter((p, i) => cfg.platforms.indexOf(p) !== i);
  if (dupPlatforms.length) errors.push(`platforms: duplicates ${[...new Set(dupPlatforms)].join(', ')}`);
  if (DART_RESERVED.has(cfg.packageName)) errors.push(`packageName: "${cfg.packageName}" is a reserved Dart word`);
  return errors;
}
const DART_RESERVED = new Set(['abstract', 'as', 'assert', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'default', 'do', 'dynamic', 'else', 'enum', 'export', 'extends', 'external', 'factory', 'false', 'final', 'finally', 'for', 'get', 'if', 'implements', 'import', 'in', 'interface', 'is', 'library', 'mixin', 'new', 'null', 'operator', 'part', 'rethrow', 'return', 'set', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typedef', 'var', 'void', 'while', 'with', 'yield', 'flutter', 'dart']);

// Cross-field checks for research/evidence.json: a "component" candidate's value must match $defs.component in the
// evidence schema (the validator has no if/then), and every crop it names must be a repo-relative .png path.
export function checkEvidence(evidence, schema) {
  const errors = [];
  const sub = { $defs: schema.$defs, $ref: '#/$defs/component' };
  (evidence.candidates ?? []).forEach((c, i) => {
    if (c.kind !== 'component') return;
    const at = `candidates[${i}] (${c.id ?? 'component'})`;
    for (const e of validate(sub, c.value)) errors.push(`${at}.value${e.startsWith('(root)') ? e.slice(6) : '.' + e}`);
    const crops = [c.value?.default?.crop, ...Object.values(c.value?.states ?? {}).map((s) => s?.crop)].filter(Boolean);
    for (const f of crops) if (!/^[^/][^:]*\.png$/.test(f) || f.split('/').includes('..')) errors.push(`${at}: crop "${f}" must be a repo-relative .png path`);
  });
  return errors;
}

// Cross-field checks for tokens.json. Only core holds literals; semantic and theme values must be
// {core.…} or {semantic.…} references that resolve. Returns "path: message" strings.
const REF = /^\{([a-z0-9-]+(?:\.[a-z0-9-]+)+)\}$/;
export function checkTokens(tokens) {
  const errors = [];
  const get = (path) => path.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tokens);
  const isLeaf = (v) => v && typeof v === 'object' && '$value' in v;
  const walk = (node, path, fn) => {
    if (isLeaf(node)) return fn(node, path);
    if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) if (!k.startsWith('$')) walk(v, `${path}.${k}`, fn);
  };
  const resolves = (ref, seen = new Set()) => {
    const m = REF.exec(ref);
    if (!m || seen.has(m[1])) return false;
    const target = get(m[1]);
    if (!isLeaf(target)) return false;
    if (typeof target.$value === 'string' && REF.test(target.$value)) return resolves(target.$value, new Set([...seen, m[1]]));
    return true;
  };
  const checkRefs = (node, path) => {
    const vals = node.$value && typeof node.$value === 'object' ? Object.entries(node.$value) : [['', node.$value]];
    for (const [k, v] of vals) {
      const at = k ? `${path}.${k}` : path;
      if (typeof v !== 'string' || !REF.test(v)) errors.push(`${at}: must be a {core.…} or {semantic.…} reference, got ${JSON.stringify(v)}`);
      else if (!resolves(v)) errors.push(`${at}: reference ${v} does not resolve`);
    }
  };
  walk(tokens.semantic, 'semantic', checkRefs);
  for (const [id, theme] of Object.entries(tokens.theme ?? {})) walk(theme.semantic, `theme.${id}.semantic`, checkRefs);
  // Flutter has FontWeight.w100 … w900 only.
  for (const [k, leaf] of Object.entries(tokens.core?.font?.weight ?? {})) if (isLeaf(leaf) && typeof leaf.$value === 'number' && leaf.$value % 100 !== 0) errors.push(`core.font.weight.${k}: ${leaf.$value} is not a multiple of 100 (Flutter has FontWeight.w100 to w900)`);
  walk(tokens.core, 'core', (node, path) => {
    if (typeof node.$value === 'string' && REF.test(node.$value) && !resolves(node.$value)) errors.push(`${path}: reference ${node.$value} does not resolve`);
  });
  return errors;
}

// Cross-field checks for components/components.json (D25, D26). Every token map value is "none" or a
// {semantic.…} reference that resolves in tokens.json and belongs to the token group its property takes; token keys
// name a part in the anatomy; state maps only use declared states; defaults name a real variant and size.
// Optional evidence: every cited id must exist (after redirects). Returns { errors, warnings }.
export const COMPONENT_PROPERTIES = {
  background: 'color', foreground: 'color', 'border-color': 'color', 'overlay-color': 'color', 'icon-color': 'color',
  'cursor-color': 'color', 'selection-color': 'color', 'placeholder-color': 'color', 'track-color': 'color', 'thumb-color': 'color', 'indicator-color': 'color',
  'text-style': 'type',
  padding: 'spacing', 'padding-x': 'spacing', 'padding-y': 'spacing', gap: 'spacing', 'min-height': 'spacing', 'min-width': 'spacing', size: 'spacing',
  radius: 'radius', 'border-width': 'border-width', elevation: 'elevation', opacity: 'state',
  duration: 'motion', easing: 'motion',
};
// The structured constructor (D39). Builders write exactly this; scripts/checks/api.mjs compares it with the widget.
export const pascal = (id) => String(id).split(/[-_\s]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('');
export const enumDefault = (type, value) => (/^[a-z]\w*$/.test(value) && /^[A-Z]\w*$/.test(type) && !['true', 'false', 'null'].includes(value) ? `${type}.${value}` : value.replace(/^\.(?=[a-z])/, `${type}.`));
function checkApi(c, at, brand, errors) {
  const api = c.api ?? [];
  const seen = new Set();
  for (const [i, p] of api.entries()) {
    const pat = `${at}.api[${i}]`;
    if (seen.has(p.name)) errors.push(`${pat}: duplicate parameter "${p.name}"`);
    seen.add(p.name);
    if (p.name === 'key') errors.push(`${pat}: key is implied (super.key comes last); leave it out`);
    if (p.required && p.default !== undefined) errors.push(`${pat}: "${p.name}" is required and has a default`);
    if (!p.required && p.default === undefined && !/\?$/.test(p.type ?? '')) errors.push(`${pat}: "${p.name}" is optional, not nullable (${p.type}) and has no default`);
  }
  const param = (n) => api.find((p) => p.name === n);
  const cls = `${pascal(brand)}${c.name}`;
  const expect = (name, type, value) => {
    const p = param(name);
    if (!p) { errors.push(`${at}.api: needs a "${name}" parameter (${type}, default ${value})`); return; }
    if (p.type !== type) errors.push(`${at}.api.${name}: type must be ${type}, got ${p.type}`);
    if (p.default === undefined || enumDefault(type, p.default) !== `${type}.${value}`) errors.push(`${at}.api.${name}: default must be ${value} (defaults.${name})`);
  };
  if (Object.keys(c.variants ?? {}).length > 1 && c.defaults?.variant) expect('variant', `${cls}Variant`, c.defaults.variant);
  if (Object.keys(c.sizes ?? {}).length > 1 && c.defaults?.size) expect('size', `${cls}Size`, c.defaults.size);
  if ((c.states ?? []).some((s) => ['hover', 'focus', 'pressed'].includes(s))) {
    const p = param('statesController');
    if (!p) errors.push(`${at}.api: a control with hover, focus or pressed states needs a statesController parameter (WidgetStatesController?), which goldens use to force states`);
    else if (p.type !== 'WidgetStatesController?') errors.push(`${at}.api.statesController: type must be WidgetStatesController?, got ${p.type}`);
  }
}

export function checkComponents(spec, tokens, { evidence = null, redirects = {} } = {}) {
  const errors = [], warnings = [];
  const get = (path) => path.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), tokens);
  const isLeaf = (v) => v && typeof v === 'object' && '$value' in v;
  const brand = tokens?.$extensions?.forge?.brand;
  if (brand && spec.brand !== brand) errors.push(`brand: "${spec.brand}" is not the tokens brand ("${brand}")`);
  const byId = evidence ? new Map((evidence.candidates ?? []).map((c) => [c.id, c])) : null;
  const own = (o, k) => o != null && typeof o === 'object' && Object.hasOwn(o, k);
  const follow = (id) => { let cur = id; for (let i = 0; i < 8 && redirects[cur] && redirects[cur] !== cur; i++) cur = redirects[cur]; return cur; };
  // A spec cites component evidence of its own type (token evidence may be cited too, but not another component type).
  const cites = (list, at, type) => {
    if (!byId) return;
    for (const id of list ?? []) {
      const c = byId.get(follow(id));
      if (!c) warnings.push(`${at}: evidence id ${id} not found in research/evidence.json`);
      else if (c.kind === 'component' && type && c.value?.type !== type) warnings.push(`${at}: evidence id ${id} is a ${c.value?.type}, not a ${type}`);
    }
  };
  const checkMap = (map, at, parts) => {
    for (const [key, val] of Object.entries(map ?? {})) {
      const [part, prop] = key.split('.');
      if (!parts.has(part)) errors.push(`${at}.${key}: part "${part}" is not in the anatomy`);
      const group = own(COMPONENT_PROPERTIES, prop) ? COMPONENT_PROPERTIES[prop] : null;
      if (!group) { errors.push(`${at}.${key}: unknown property "${prop}" (known: ${Object.keys(COMPONENT_PROPERTIES).join(', ')})`); continue; }
      if (val === 'none') continue;
      const m = /^\{(semantic\.[a-z0-9-]+(?:\.[a-z0-9-]+)+)\}$/.exec(val);
      if (!m) { errors.push(`${at}.${key}: must be a {semantic.…} reference or none, got ${JSON.stringify(val)}`); continue; }
      if (!isLeaf(get(m[1]))) { errors.push(`${at}.${key}: ${val} does not resolve in tokens.json`); continue; }
      const g = m[1].split('.')[1];
      if (g !== group) errors.push(`${at}.${key}: ${prop} takes a semantic.${group} token, got ${val}`);
      else if (group === 'motion' && (prop === 'easing') !== Array.isArray(resolveLeaf(m[1]))) errors.push(`${at}.${key}: ${prop} needs a ${prop === 'easing' ? 'curve' : 'duration'}, ${val} is not one`);
    }
  };
  const resolveLeaf = (path) => { let v = get(path)?.$value; for (let i = 0; i < 8 && typeof v === 'string' && /^\{.+\}$/.test(v); i++) v = get(v.slice(1, -1))?.$value; return v; };
  for (const [id, c] of Object.entries(spec.components ?? {})) {
    const at = `components.${id}`;
    if (!/^[a-z][a-z0-9-]*$/.test(id)) errors.push(`${at}: id must be kebab-case`);
    const parts = new Set((c.anatomy ?? []).map((p) => p.part));
    if (parts.size !== (c.anatomy ?? []).length) errors.push(`${at}.anatomy: duplicate part`);
    const states = new Set(c.states ?? []);
    cites(c.evidence, at, c.type);
    if (byId && !(c.evidence ?? []).some((id) => byId.get(follow(id))?.kind === 'component')) warnings.push(`${at}: cites no component evidence`);
    checkMap(c.tokens, `${at}.tokens`, parts);
    if (c.foundation?.stateLayer && c.foundation.stateLayer !== 'none') {
      const [part, prop] = c.foundation.stateLayer.split('.');
      if (!parts.has(part)) errors.push(`${at}.foundation.stateLayer: part "${part}" is not in the anatomy`);
      if (!own(COMPONENT_PROPERTIES, prop) || COMPONENT_PROPERTIES[prop] !== 'color') errors.push(`${at}.foundation.stateLayer: "${prop}" is not a color property`);
    }
    if (c.foundation?.disabled === 'none' && states.has('disabled')) errors.push(`${at}.foundation.disabled: "none" but "disabled" is in states`);
    if (c.foundation?.focus === 'ring' && !states.has('focus')) errors.push(`${at}.foundation.focus: a focus ring needs "focus" in states`);
    if (c.foundation?.disabled !== 'none' && !states.has('disabled')) errors.push(`${at}.foundation.disabled: "${c.foundation?.disabled}" needs "disabled" in states`);
    for (const [vid, v] of Object.entries(c.variants ?? {})) {
      cites(v.evidence, `${at}.variants.${vid}`, c.type);
      checkMap(v.tokens, `${at}.variants.${vid}.tokens`, parts);
      for (const [st, map] of Object.entries(v.states ?? {})) {
        if (!states.has(st)) errors.push(`${at}.variants.${vid}.states.${st}: "${st}" is not in the component's states`);
        checkMap(map, `${at}.variants.${vid}.states.${st}`, parts);
      }
    }
    for (const [sid, s] of Object.entries(c.sizes ?? {})) { cites(s.evidence, `${at}.sizes.${sid}`, c.type); checkMap(s.tokens, `${at}.sizes.${sid}.tokens`, parts); }
    if (c.defaults && !own(c.variants, c.defaults.variant)) errors.push(`${at}.defaults.variant: "${c.defaults.variant}" is not a variant`);
    if (c.defaults?.size && !own(c.sizes, c.defaults.size)) errors.push(`${at}.defaults.size: "${c.defaults.size}" is not a size`);
    if (c.sizes && Object.keys(c.sizes).length && !c.defaults?.size) errors.push(`${at}.defaults.size: required when the component has sizes`);
    checkApi(c, at, spec.brand, errors);
  }
  const gapTypes = new Set((spec.gaps ?? []).map((g) => g.type));
  for (const c of Object.values(spec.components ?? {})) if (gapTypes.has(c.type) && !(spec.gaps ?? []).find((g) => g.type === c.type)?.rejected) warnings.push(`gaps: "${c.type}" is both a spec and a gap`);
  return { errors, warnings };
}
