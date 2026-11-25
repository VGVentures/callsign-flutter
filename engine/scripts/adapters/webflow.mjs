export default {
  id: 'webflow',
  detect: (s) => (/Webflow/i.test(s.generator ?? '') || /website-files\.com|webflow\.js/.test(s.html) ? 0.9 : 0),
  noiseColors: ['#3898EC', '#333333', '#DDDDDD'],
  noiseFonts: [],
  classifyStylesheet: (href) => (/website-files\.com|webflow/.test(href ?? '') ? 'authored' : 'plugin'),
  cookieSelectors: [],
  componentSelectors: { button: '.w-button, .button, button, a[role="button"]' },
  globalVarPattern: /^--/,
};
