---
name: flutter-research
description: Collect design evidence for a callsign-flutter run (tokens and UI components) from websites, logged-in web apps, mobile apps, Figma files, brand documents, packages of official files and web search, into research/evidence.json. Use in /callsign-flutter Phase 1, or when asked to add a source to an existing Flutter design-system repo.
---

# flutter-research

Output: one folder per source under `research/<brand>/<source>/`, each with a `candidates.json` partial. Then run `node scripts/collect/merge-evidence.mjs` to produce `research/evidence.json` (schema: `schema/evidence.schema.json`). Every command runs in the generated repo (`<out>`), which Phase 0 scaffolded, so `scripts/` exists before any tokens do. Run `node scripts/preflight.mjs` first; without Playwright, web sources fail with an install hint.

Two things are collected: **token evidence** (colors, type, spacing, radius, motion...) and **component evidence** (kind `component`: one candidate per visual variant of a button, text field, card..., with its states and cropped screenshots). Synthesis (M4) turns the first into `tokens/tokens.json` and the second into `components/components.json`.

## Rules
- **Collect, don't decide.** Record what you saw and where you saw it. Synthesis decides what becomes a token or a component spec. Keep noise in the evidence, flagged with `noise`.
- **Every candidate needs a source**: a URL plus selector, a file plus page or bbox, or a Figma node. Screenshots and crops live in the source folder and are cited from `sources[].screenshot` (component crops also in the value).
- **Logos and icons come as files, never as recreations.** Download them as published (SVG first), and record kind guesses in `role` only. Collect partner badges, certifications, client logos and app-store badges too, labelled in `role` (for example `footer badge`), so synthesis can reject them.
- **Respect access.** Use the requester's own signed-in browser only for apps they listed with `login: true`. Never enter credentials, never submit forms, never buy anything.
- **Report every source**, even when it failed: `source.status` is `ok`, `partial`, `failed` or `skipped`, with a `reason`.

## Per source type
Load only the reference you need:

| Source | Reference | Main tool |
|---|---|---|
| Public website | `references/web.md` | `node scripts/collect/web.mjs` + `node scripts/collect/components.mjs` |
| Components on a website (what the collector finds, how to check it) | `references/components.md` | `node scripts/collect/components.mjs` |
| Logged-in web app | `references/web-app.md` | Claude in Chrome |
| Mobile app (iOS/Android) | `references/mobile.md` | store screenshots, user captures, Mobbin, `scripts/collect/sample-image.mjs` |
| Figma file: variables and styles | `references/figma.md` | Figma MCP (`get_variable_defs`, `search_design_system`, `get_screenshot`) |
| Figma file: component sets | `references/figma-components.md` | Figma MCP (`get_metadata`, `get_design_context`, `get_screenshot`) |
| Brand book, deck, template | `references/docs.md` | pdf/pptx/docx skills, `sample-image.mjs` |
| Folder or zip of official files | `references/assets.md` | `node scripts/collect/assets.mjs` |
| Web search | `references/search.md` | WebSearch |

## Partial format (`candidates.json`)
```json
{ "source": { "id": "<brand>:<type>:<n>", "type": "computed-style|authored-css|figma|brand-doc|asset-package|vision|web-search|user", "brand": "<id>", "ref": "<url or path>", "status": "ok", "reason": "" },
  "candidates": [ { "kind": "color", "value": "#RRGGBB", "brand": "<id>", "role": "button-bg", "count": 3, "sourceType": "figma",
                    "sources": [ { "source": "<source id>", "where": "Variables / color/primary", "screenshot": "screens/x.png" } ] } ] }
```
Kinds are an open vocabulary (kebab-case). The baseline is color, font-family, font-size, font-weight, line-height, letter-spacing, radius, shadow, spacing, size, container, breakpoint, logo, icon, image, motif, voice, rule and **component**. It is a floor, not a limit: record anything systematic under a kind that names it, such as gradient, motion-duration, motion-easing, transition, animation, keyframes, filter, blend-mode, opacity, border-width, grid, z-index, illustration, photography, pattern, texture or haptics. Reuse an existing kind when one fits. Write `voice` candidates (tagline, headline, tone notes) and `rule` candidates (for example "button text uppercase", "honors prefers-reduced-motion") whenever you see them.

A `component` value has a fixed shape (`$defs.component` in the evidence schema, checked by `checkEvidence`): `id`, `type`, `default.styles`, `states.{hover,focus,pressed,disabled,selected,error}` with `how` and `changed`, crops as repo-relative PNG paths. Write it the same way by hand (Figma, app screenshots) as the collector does.

## Discover, don't fill a form
The goal is the most complete design system the sources support, for an app. While you collect, look for what makes this brand distinct and is used consistently: how things move, a signature shape or texture, iconography, density, illustration, photo treatment, haptics or sound in an app. If it repeats across pages or screens, it's a system: capture it with sources, even if no collector or baseline kind asks for it.

Web evidence is for a desktop browser; the output is a phone app. Don't translate while collecting (no px→pt, no dropping hover). Record what you saw, with the viewport; synthesis records each translation as a rule or decision.

## Gate
`merge-evidence.mjs` must show no unexplained `failed` sources (every website needs both a web and a components partial). Look at the top colors: if a value that is obviously the brand's (the logo color, the main button) is missing, collect more. Look at the component types found: if the site clearly has a button, text field or card the collector missed, collect it with `--paths` or by hand (`references/components.md`) before you move on.
