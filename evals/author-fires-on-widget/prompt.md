---
description: "Rebuilding a widget from its changed spec (widget, use-cases, goldens) must load flutter-author."
tags: [trigger, author]
max_turns: 4
allowed_tools: [Read, Glob, Grep, Skill]
---

The card spec in components/components.json gained a filled variant. Rebuild the card widget in our callsign-flutter design-system package from its spec, with its Widgetbook use-cases and golden tests.
