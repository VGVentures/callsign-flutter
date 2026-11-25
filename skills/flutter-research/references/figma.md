> **Load when:** a brand lists Figma files.
> **Sources:** Figma MCP. Call `create_session` first, then `get_variable_defs`, `search_design_system`, `get_metadata` and `get_screenshot`.

## Rules
- Figma variables and styles outrank anything scraped from the web. Record them with `sourceType: "figma"` and `where` set to the collection/mode/variable name.
- Collect color variables (all modes; record the mode in `role`, so light and dark become two token sets), text styles (family, size, weight, line height, letter spacing), effect styles (shadows, as elevation evidence), and radius, spacing, size and opacity variables. Number variables named for states (hover, pressed, disabled) are state-layer evidence: record them as `opacity` candidates with the name in `role`.
- Take screenshots of 2–4 key frames (cover, a components page, one or two app screens) into `research/<brand>/figma-<n>/screens/`.
- Component sets are collected separately: load `references/figma-components.md`.
- **Vector logos and icons from design files.** A design file is often the only place a clean vector exists. Find the logo layers or components (search the design system for "logo", then check the cover and components pages), and export each one as SVG exactly as drawn: paths and fills untouched, nothing retyped, redrawn or recolored.
  - Save it to `research/<brand>/figma-<n>/assets/` and write a `logo` (or `icon`) candidate with `sourceType: "figma"` and `where` set to the file key and node id, so the file can be traced.
  - Record which ground each logo variant was made for in `role` (for example `logo on dark`). A logo exported from a design file outranks one scraped from a web page.
  - If the layer is a flattened image, or text set in a font instead of outlines, say so in the candidate and keep looking: it is a reference, not a logo file.
- **Who collects.** Figma tools belong to the session that has the Figma connector. The source-researcher agent is not given them, so the orchestrator collects each Figma source itself, in the main session, and writes the same `research/<brand>/figma-<n>/candidates.json` partial a researcher would.
- If the MCP isn't connected or access is denied, mark the source `failed` with the reason and ask the requester to export variables (JSON) or share access.
