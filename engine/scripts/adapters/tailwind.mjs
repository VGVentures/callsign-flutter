// Tailwind sites: the default palette is noise unless the site uses it consistently; theme vars hold real choices.
export default {
  id: 'tailwind',
  detect: (s) => {
    const tw = [...(s.classes ?? [])].filter((c) => /^(bg|text|border|ring|from|to)-[a-z]+-\d{2,3}$|^(px|py|mx|my|gap|rounded)-/.test(c)).length;
    return Math.min(0.7, tw / 60) + (/--tw-/.test(s.html) ? 0.2 : 0);
  },
  noiseColors: [],
  noiseFonts: ['ui-sans-serif', 'ui-serif', 'ui-monospace'],
  classifyStylesheet: (href, origin) => { try { return new URL(href).origin === origin ? 'authored' : 'plugin'; } catch { return 'authored'; } },
  cookieSelectors: [],
  componentSelectors: {},
  globalVarPattern: /^--(color|font|radius|spacing|text)-/,
};
