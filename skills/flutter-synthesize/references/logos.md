> **Load when:** choosing logo files (Phase 2, step 10).

## Rules
- A real logo shows the brand's name or mark, sits in the header or a home link, or is named as the logo in a brand doc. Prefer SVG, then the largest raster. Look at each candidate with Read before you choose.
- Reject partner and certification badges, client logos, app-store badges, award seals, payment icons and social icons, even next to the logo.
- Record `on: "light"` or `"dark"` from the ground it was found on. A missing reversed version is a gap, never a recolor.
- Copy files byte for byte to `assets/logos/<kind>-<ground>.<ext>` and write one line per file to `assets/manifest.min.json`: `{"id","kind":"logo|mark","w","h","files":["assets/logos/..."],"on":"light|dark","source":"<evidence id>"}`.
- Figma exports outrank scraped files; an official asset package outranks both (current, primary artwork per ground; leave deprecated artwork out).
- v1 keeps logos at the repo root for the review, DESIGN.md and the Claude skill. They are not bundled into `packages/<pkg>` yet: a logo widget is not in the core component set (D03). Log that as a gap when the brand has a logo.
