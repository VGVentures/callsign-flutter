> **Load when:** the config lists a folder or zip of official brand files (`brands[].assets`).
> **Sources:** `node scripts/collect/assets.mjs`, Read (to look at files), the pdf skill, `scripts/collect/sample-image.mjs`.

## Rules
- Run the inventory first. It needs no browser:
  `node scripts/collect/assets.mjs --brand <id> --path <folder|zip> --n <index>`
- It writes `research/<brand>/assets-<n>/`: `inventory.json`, the `candidates.json` partial, and an unchanged copy of every artwork file under `files/`.
- v1 generates one brand per package, and every file in the package is attributed to that brand. If the package also holds other brands' files (a parent brand and its sub-brands), point `--path` at this brand's own folder; other brands' files are not evidence.
- Every trait in `guess` (ground, orientation, variant, colorway, year, status) comes from a file or folder name. Look at each logo artwork with Read before you rely on it, and correct the candidate's `role` when the name is wrong.
- The inventory reads exact colors only from SVG files. For artwork that exists only as EPS, AI, PDF or raster, render or open it and sample it with `sample-image.mjs --role logo`.
- Colors written in the artwork often differ from the values stated in the standards. Keep both: the artwork's as `asset-package` candidates, the stated ones as `brand-doc` candidates. Add a `rule` candidate that names the two values and their sources, so synthesis decides with the requester instead of silently picking one.
- `documents` in the inventory are standards, decks and templates found inside the package. Collect each as a brand document (`references/docs.md`), in its own `doc-<n>` folder. `pages` are exported pages of such a document, not artwork.
- Artwork marked `deprecated`, or filed under an older year when a newer set exists, stays in the evidence with that label. It is never a logo pick.
- Fonts: the inventory lists the families supplied, with each file's weight and style, and copies the files in beside the artwork. They are the brand's real typeface: synthesis lists them in `brand.config.json` `fonts[].files`, and the scaffold bundles them in the package (`packages/<pkg>/fonts/`, pubspec `fonts:`). Supplied font files are usually licensed: record the licence terms as a `rule` candidate if the package states them, and log a `decision` gap asking whether the files may be bundled in a shipped app.
- Icon files (a folder of SVG icons, an icon font) are `icon` evidence for `iconSet: "brand"`. The inventory lists SVGs as artwork; correct their candidates' `kind` to `icon` once you've looked at them.
- Marks that are not a brand's own logo (co-brand lockups with another organization, sponsor or partner marks, numbers, signatures) are collected and labelled in `role`. They are not logos of any brand in the config.
