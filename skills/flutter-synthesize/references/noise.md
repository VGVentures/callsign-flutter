> **Load when:** separating real brand values from noise.

## Rules
- Candidates with `noise` set (framework defaults, plugin or theme stylesheets, third-party copies) are excluded unless the brand clearly uses them in its own components: seen as `button-bg`, `heading-text` or a `:root` global on 2 or more pages.
- Exclude these too: pure grays that appear only in form controls, 1–2 count values seen only on one page, colors only inside embedded widgets (reviews, chat, maps, video players, cookie banners), and social-network brand colors in share icons.
- Logo colors that differ slightly from the web CSS (ΔE < 6) are the same intent. Use the web value for UI, and note the logo value in its `$description` (or as an extra `semantic.color.logo-accent` when the UI uses it).
- Near-identical neutrals across sources (ΔE < 3) are one value: keep the most-seen one and log a decision.
- Component crops are evidence too: a color seen only in a third-party widget (marked `noise` by the researcher) never becomes a role.

## Decision guide
- A value you can't place: keep it out of tokens and add an `evidence` gap only if it shows up in prominent UI.
