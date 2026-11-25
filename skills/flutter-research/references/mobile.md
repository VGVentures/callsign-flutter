> **Load when:** a brand lists iOS or Android apps, or the requester supplies app screenshots or recordings.
> **Sources:** `scripts/collect/sample-image.mjs`, store listings, Mobbin (if connected), user captures.

The brand's existing app is the closest evidence to what callsign-flutter generates. Weigh it accordingly, but its values are estimates: screenshots have no computed styles.

## Rules
- Inputs, in order of value:
  1. the requester's own screenshots or screen-recording frames (`apps[].screenshotsDir`)
  2. Mobbin screens for the app, if the Mobbin connector is available
  3. App Store / Play listing screenshots (download the images from the listing URL)
- Store screenshots are marketing composites: device frames, captions and gradients. Prefer in-app captures. Label store-image candidates with `role: "store screenshot"`.
- Sample colors: `node scripts/collect/sample-image.mjs --brand <id> --source <id>:app:<platform> --out research/<id>/app-<platform> --role screen <dir>`.
- Then **read** each screenshot (Read tool) and write candidates you can see but not measure: primary button fill and text color, tab bar active color, card radius (estimate in pt), type hierarchy (relative sizes), icon style, and the platform system font when it is clearly the iOS or Android default. Sampled values use `sourceType: "vision"`. Read estimates also use `vision`, with `"where": "estimated from <file>"`.
- **Components.** For each control you can see (button, text field, switch, chip, card, list row, app bar, bottom nav, sheet, dialog, toast), write a `component` candidate in the hand-written shape (`references/components.md`): `default.styles` with estimated values, `why: "estimated from <file>"`, and the screenshot as `default.crop`. A screen that shows the same control in another state (a selected tab, a disabled button, an error field) becomes that state with `how: "observed"`. Platform-default controls (an unstyled iOS switch, a Material text field) are evidence that the brand didn't customize them: say so in `why`.
- Confidence is lower than for web sources. Never invent exact type sizes; record ratios and let synthesis log a gap.

## Decision guide
- Dark-mode-only captures: record surfaces as `role: "dark surface"`. Synthesis decides whether the brand is dark-first.
- iOS and Android captures that differ (a bottom nav on one, a tab bar on the other) are both evidence: keep both, labelled with the platform in `role`.
