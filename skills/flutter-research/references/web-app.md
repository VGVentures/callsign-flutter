> **Load when:** a brand lists `apps[].platform = web-app`, especially with `login: true`.
> **Sources:** Claude in Chrome (load the chrome-browser skill first).

## Rules
- Work in a new tab in the requester's Chrome. Ask them to sign in themselves if needed. Never type credentials.
- Visit 4–8 representative screens: dashboard or home, a list or table, a detail page, a form, settings, and empty or error states if they're reachable without changing data.
- On each screen, run a read-only script in the page that returns the computed styles of buttons, inputs, headings, nav, cards and tables. A logged-in app is often the closest thing to the brand's product UI: record its controls as `component` candidates (`references/components.md`, hand-written shape), reading hover and focus only by moving the pointer or tabbing, never by clicking. Use the same fields as `scripts/collect/web.mjs`: color, background, border, font family, size and weight, radius, shadow, text transform. Also read the `:root` custom properties.
- Save screenshots to `research/<brand>/app-web-<n>/screens/` and write `candidates.json` with `sourceType: "computed-style"`.
- Don't click anything that changes data (save, delete, send, pay). Read-only navigation only.

## Decision guide
- Design-system class prefixes (for example `mui-`, `chakra-`, `ant-`) mean the app is built on a component library. Record the library as a `rule` candidate so synthesis can map its tokens.
