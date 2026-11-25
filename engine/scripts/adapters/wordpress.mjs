// WordPress, including common page builders. Builder default palettes and fonts are flagged as noise; the kit/global
// CSS a builder generates from the site's own settings counts as authored.
export default {
  id: 'wordpress',
  detect: (s) => (/wp-content|wp-includes/.test(s.html) ? 0.6 : 0) + (/WordPress/i.test(s.generator ?? '') ? 0.3 : 0) + (/elementor|et_pb_|wp-block-/.test(s.html) ? 0.1 : 0),
  // Page-builder factory defaults that ship on sites that never changed them.
  noiseColors: ['#6EC1E4', '#54595F', '#7A7A7A', '#61CE70', '#4054B2', '#23A455', '#0073AA', '#32373C', '#CF2E2E', '#FF6900', '#FCB900', '#7BDCB5', '#00D084', '#8ED1FC', '#0693E3', '#ABB8C3', '#EB144C', '#F78DA7', '#9B51E0'],
  noiseFonts: ['Roboto', 'Roboto Slab', 'Open Sans'],
  classifyStylesheet: (href, origin) => {
    if (!href) return 'authored';
    if (/uploads\/.*(elementor|css)\/(post|global|kit)-\d+\.css/.test(href)) return 'authored';
    if (/wp-content\/themes\/[^/]+-child\//.test(href)) return 'authored';
    if (/wp-content\/themes\//.test(href)) return 'theme';
    if (/wp-content\/plugins\/|wp-includes\//.test(href)) return 'plugin';
    try { return new URL(href).origin === origin ? 'authored' : 'plugin'; } catch { return 'authored'; }
  },
  cookieSelectors: ['.cmplz-accept', '.cky-btn-accept', '#cookie_action_close_header', '.cc-allow', '#wt-cli-accept-all-btn'],
  componentSelectors: {
    button: '.elementor-button, .wp-block-button__link, .et_pb_button, .gem-button, button, .btn, a[role="button"], input[type="submit"]',
    heading: 'h1, h2, h3, h4, .elementor-heading-title',
    header: 'header, .elementor-location-header, .site-header, #masthead',
    footer: 'footer, .elementor-location-footer, .site-footer, #colophon',
  },
  // Page-builder "global" custom properties hold the site's configured palette and fonts.
  globalVarPattern: /^--(e-global-color|e-global-typography|wp--preset--color|wp--preset--font-family)/,
};
