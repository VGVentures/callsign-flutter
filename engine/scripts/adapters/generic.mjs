// Fallback adapter: no framework assumptions. Treats first-party stylesheets as authored and known CDNs as third party.
const THIRD_PARTY = /(googleapis|gstatic|cloudflare|jsdelivr|unpkg|fontawesome|typekit|use\.typekit|hubspot|hs-scripts|intercom|zendesk|cookiebot|onetrust|recaptcha|youtube|vimeo|googletagmanager|doubleclick)/i;
export default {
  id: 'generic',
  detect: () => 0.01,
  noiseColors: [],
  noiseFonts: ['Arial', 'Helvetica', 'sans-serif', 'serif', 'system-ui', 'Times New Roman', '-apple-system', 'BlinkMacSystemFont'],
  classifyStylesheet: (href, origin) => {
    if (!href) return 'authored';
    if (THIRD_PARTY.test(href)) return 'plugin';
    try { return new URL(href).origin === origin ? 'authored' : 'plugin'; } catch { return 'authored'; }
  },
  cookieSelectors: ['#onetrust-accept-btn-handler', '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll', '[id*="cookie"] button', '[class*="cookie"] button', '[aria-label*="Accept"]', 'button[id*="accept"]'],
  componentSelectors: {
    button: 'button, .btn, .button, a[role="button"], input[type="submit"], [class*="btn-"], [class*="button"]',
    heading: 'h1, h2, h3, h4',
    body: 'p, li',
    link: 'main a:not([class*="btn"]):not([class*="button"])',
    header: 'header, [role="banner"], .site-header',
    nav: 'nav, [role="navigation"]',
    footer: 'footer, [role="contentinfo"], .site-footer',
    card: '[class*="card"], article',
    input: 'input[type="text"], input[type="email"], select, textarea',
  },
};
