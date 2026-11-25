> **Load when:** building a `search-field` spec.

- Reuse the brand text field's internals (same file conventions, `EditableText` setup from `text-field.md`) rather than wrapping the public text field, unless the spec says the search field *is* a text field variant.
- **Anatomy:** field box, a leading search icon slot, the input, a trailing clear button that shows only when there is text (it clears the controller and keeps focus), optional placeholder.
- **API core:** `controller`, `focusNode`, `placeholder`, `onChanged`, `onSubmitted`, `onClear`, `autofocus`, `enabled`, `statesController`. `textInputAction: TextInputAction.search`.
- **Semantics:** the field has `textField` semantics with the placeholder as hint; the clear button is a button labelled from the spec (`semantics.label`) and meets the tap-target size.
- **Goldens:** states × (empty, filled) per theme; text scale 2.0.
