export default {
  id: 'shopify',
  detect: (s) => (/cdn\.shopify\.com|Shopify\.theme/.test(s.html) ? 0.9 : 0),
  noiseColors: [],
  noiseFonts: ['Assistant'],
  classifyStylesheet: (href) => (/cdn\.shopify\.com\/.*\/assets\//.test(href ?? '') ? 'theme' : /shopifycloud|apps\.shopify/.test(href ?? '') ? 'plugin' : 'authored'),
  cookieSelectors: ['#shopify-pc__banner__btn-accept'],
  componentSelectors: { button: '.button, .btn, button, .shopify-payment-button__button, [type="submit"]' },
  globalVarPattern: /^--(color|font|buttons|inputs|card)-/,
};
