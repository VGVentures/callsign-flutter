> **Load when:** a brand lists brand books, decks, templates or other documents.
> **Sources:** the pdf, pptx, docx and xlsx skills; `scripts/collect/sample-image.mjs`.

## Rules
- Brand documents are the most authoritative evidence after the requester's own statements. Record their values with `sourceType: "brand-doc"` and `where: "<file> p.<n>"`.
- Extract the text, then look for: color specs (HEX, RGB, CMYK, Pantone; keep all of them and put the print values in `role`), typefaces and weights, logo rules (clear space, minimum size, misuse), tone of voice, and photography and graphic rules. Each stated rule becomes a `rule` candidate, quoted.
- Office templates: read theme colors and fonts from the theme XML (the pptx/docx skills cover this). They are strong evidence for the brand's own fonts and palette.
- Render pages that carry logos or palettes, then sample them with `sample-image.mjs --role doc`. Use this to check that stated HEX values match the artwork.
- UI kits and app style guides inside a document (screens of buttons, fields, cards with their states) are component evidence: write `component` candidates as `references/components.md` describes for hand-written ones, with `sourceType: "brand-doc"` and the page render as the crop.
- Extract any embedded vector logos (SVG or EPS from PDFs) into `research/<brand>/doc-<n>/assets/` without modifying them.
