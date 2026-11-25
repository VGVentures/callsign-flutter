> **Load when:** collecting a public website.
> **Sources:** `scripts/collect/web.mjs`, `scripts/collect/components.mjs`, `scripts/adapters/*`.

## Rules
- Run both collectors for every URL. merge-evidence expects a `web-<host>` and a `components-<host>` partial per URL.
  - `node scripts/collect/web.mjs --brand <id> --url <url> --pages <caps.pagesPerSite>`: detects the CMS adapter, picks pages from the nav and footer, and records computed styles, authored CSS by stylesheet, `:root` variables, fonts, logos, and screenshots at 1440 and 390.
  - `node scripts/collect/components.mjs --brand <id> --url <url> --pages <caps.pagesPerSite>`: component variants with their states and crops. Load `references/components.md` to check its output.
- If the automatic page pick misses key templates (product detail, a form, sign-up, settings, an article), rerun both with `--paths /a,/b`. Forms and settings pages carry most of the inputs, checkboxes and switches.
- If the adapter guess is wrong (`pages.json` → `source.adapter`), rerun web.mjs with `--adapter <id>`. Adapters: wordpress, shopify, webflow, tailwind, generic.
- Look at the screenshots, using Read on `screens/*-390.png` first (the phone width is closest to the app). Write `motif` candidates for any recurring graphic device (shape, pattern, photo treatment), with the page and region. Write `voice` candidates from the headlines in `pages.json`.
- Sample the logo rasters for colors: `node scripts/collect/sample-image.mjs --brand <id> --source <id>:logo --out research/<id>/logo-colors --role logo <files>`. Logo colors often differ from the web CSS. Record both; synthesis decides.

## Decision guide
- When a collector reports a bot challenge, the source is `failed` with the reason in `candidates.json`, and nothing was collected. Don't rerun it, and never try to get past the challenge (no changed browser identity, no stealth settings, no proxies): the site has said no to automated browsing.
  - Tell the requester which site blocked collection, and offer the fallback: read-only capture in their own browser through Claude in Chrome, with their approval (see web-app.md). Mark that source `partial`.
  - If they decline, leave the source `failed`. The gap is recorded, and other sources carry the brand.
- For a single-page app with no nav links, pass `--paths` built from the routes you can see in the UI.

## Do / Don't
- Do trust a `failed` source over thin evidence: a challenge page has its own colors, fonts and logo, and none of them are the brand's.
- Do keep plugin and theme stylesheet values. They are flagged as noise, and synthesis may still need them.
- Don't edit `candidates.json` by hand except to add `motif`, `voice`, `rule` or hand-collected `component` candidates.
