---
paths:
  - "frontend/**/*"
  - "src/components/**/*"
  - "components/**/*"
  - "app/**/*.{tsx,jsx,vue,svelte,css}"
---
<!-- /bootstrap-project adjusts these globs to the real layout. -->
Follow existing design tokens and components before adding new ones. Every screen handles loading, empty, error and long-content states. Keyboard accessible with visible focus and labelled inputs. Works at mobile and desktop widths. Keep business logic and data fetching out of presentational components.
