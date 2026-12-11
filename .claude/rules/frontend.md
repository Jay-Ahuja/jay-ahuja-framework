---
paths:
  - "frontend/**/*"
  - "src/components/**/*"
  - "components/**/*"
  - "app/**/*.{tsx,jsx,vue,svelte,css}"
---

<!-- /bootstrap-project adjusts these globs to the real layout. -->

Follow existing design tokens and components before adding new ones. Every screen handles loading, empty, error and long-content states. An error state offers a way forward (retry, skip or go back) and keeps what the user already did; a retry needs a test where the second try succeeds. Errors mark only the field that's wrong (`aria-invalid` and `aria-describedby` on that input). Anything that opens (confirm rows, dialogs, menus) moves focus into itself, closes on Escape, and returns focus to the control that opened it, with an e2e test using `toBeFocused()`. Keyboard accessible with visible focus and labelled inputs. Works at mobile and desktop widths. Keep business logic and data fetching out of presentational components.
