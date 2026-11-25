> **Load when:** a brand has `search: true` (the default), to fill gaps the configured sources can't.
> **Sources:** WebSearch (standard first, extended only if thin), WebFetch.

## Rules
- Search for: `<brand> press kit`, `<brand> brand guidelines`, `<brand> logo svg`, `<brand> media kit`, plus the official social profiles (avatar and banner colors).
- Only accept assets from the brand's own domains or official profiles. Third-party logo sites are `noise: "third-party copy"`.
- Record each finding with `sourceType: "web-search"` and the URL in `where`.
- Never use search results to override brand documents or Figma. They only fill gaps or corroborate.
