> **Load when:** building an `avatar` spec.

- **Anatomy:** a clipped container (circle or `radius` token), content: image, else initials, else a fallback icon.
- **API core:** `image` (`ImageProvider?`), `initials` (`String?`), `fallback` (`Widget?`), `size` enum, `semanticLabel`.
- **Build:** `ClipRRect`/`ClipOval` + `Image(image:, fit: BoxFit.cover, errorBuilder: → initials)`; initials use the size's text style and colors. Size side length comes from a `size` spacing token, never a literal.
- **Semantics:** `Semantics(image: true, label: semanticLabel)`; decorative avatars exclude semantics.
- **Goldens:** sizes × (initials, icon fallback) per theme; never load network images in tests (use `MemoryImage` of a tiny PNG or skip the image row).
