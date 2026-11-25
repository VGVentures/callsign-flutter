// CMS / framework adapters. Each knows how to tell its own defaults and plugin CSS apart from the brand's choices.
// An adapter: { id, detect(signals) -> score 0..1, noiseColors[], noiseFonts[], classifyStylesheet(href) ->
// 'framework'|'plugin'|'theme'|'authored', cookieSelectors[], componentSelectors{button,heading,header,footer,card,nav} }.
// signals: { html (string), generator (meta), stylesheets [href], classes Set<string> }.
import generic from './generic.mjs';
import wordpress from './wordpress.mjs';
import tailwind from './tailwind.mjs';
import shopify from './shopify.mjs';
import webflow from './webflow.mjs';

export const ADAPTERS = [wordpress, shopify, webflow, tailwind, generic];

export function pickAdapter(signals, forced) {
  if (forced) {
    const a = ADAPTERS.find((x) => x.id === forced);
    if (!a) throw new Error(`Unknown adapter ${forced}. Known: ${ADAPTERS.map((x) => x.id).join(', ')}`);
    return { adapter: a, score: 1 };
  }
  const scored = ADAPTERS.map((a) => ({ adapter: a, score: a.detect(signals) })).sort((p, q) => q.score - p.score);
  return scored[0].score > 0 ? scored[0] : { adapter: generic, score: 0 };
}

// Merge adapter selectors with the generic ones so every adapter covers the basics.
export const selectorsFor = (a) => ({ ...generic.componentSelectors, ...(a.componentSelectors ?? {}) });
export const cookieSelectorsFor = (a) => [...new Set([...(a.cookieSelectors ?? []), ...generic.cookieSelectors])];
export const GENERIC_NOISE_FONTS = generic.noiseFonts;
