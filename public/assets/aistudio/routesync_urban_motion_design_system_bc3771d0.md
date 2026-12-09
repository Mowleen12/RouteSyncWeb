---
name: "RouteSync — Urban Motion"
description: "Swiss-editorial enterprise mobility design system pairing Graphite, Electric Lime, and Warm Ivory with Sora and DM Sans."
---

## Overview

RouteSync — Urban Motion is a precision-engineered enterprise transport operations design system built for institutions (schools, colleges, universities, and corporate campuses). It translates the visual language of the RouteSync mobile application to a high-density desktop administration platform.

Inspired by Swiss editorial typography, modern architectural minimalism, and Linear-style productivity tools, the interface balances calm Warm Ivory workspaces with crisp Pure White content cards and a commanding Graphite navigation rail. Electric Lime is reserved strictly for primary calls to action, active navigation indicators, and live fleet telemetry—never used decoratively across entire surfaces.

- **Audience:** Institution Owners, Super Admins, Transport Administrators, and Operations Staff.
- **Design Style:** Architectural Minimalism & Swiss Editorial SaaS.
- **Theme Polarity:** Light-mode workspace (`#F5F3EB` Warm Ivory) anchored by a persistent dark Graphite (`#171A19`) sidebar.

## Colors

The palette preserves the exact RouteSync mobile brand colors while providing contrast-verified tonal companions for text, hover states, and operational alerts.

- **Graphite (`#171A19`):** Persistent sidebar, primary headings, and high-authority panels.
- **Electric Lime (`#D4F36A`):** Selective emphasis—primary CTAs, active navigation state, and live route tracking markers.
- **Warm Ivory (`#F5F3EB`):** Main dashboard canvas background, reducing eye strain during long operational shifts.
- **Pure White (`#FFFFFF`):** Elevated content cards, data tables, and form containers.
- **Muted Sage (`#777F78`) & Sage Text (`#58605A`):** Secondary metadata, timestamps, and subtle labels.
- **Light Sage (`#E7EAE2`):** Tinted table headers, subtle hover fills, and secondary pill backgrounds.
- **Coral (`#E76B58`):** Emergency alerts, delayed trips, GPS failures, and destructive confirmations.
- **Border Grey (`#E4E5DE`):** Hairline structural dividers and card boundaries.

```yaml
colors:
  graphite: "#171A19"
  on-graphite: "#FFFFFF"
  graphite-hover: "#2E3130"
  electric-lime: "#D4F36A"
  on-electric-lime: "#171A19"
  lime-tint: "#FAFFE4"
  warm-ivory: "#F5F3EB"
  on-warm-ivory: "#171A19"
  pure-white: "#FFFFFF"
  on-pure-white: "#171A19"
  muted-sage: "#777F78"
  sage-text: "#58605A"
  light-sage: "#E7EAE2"
  on-light-sage: "#171A19"
  coral: "#E76B58"
  on-coral: "#171A19"
  coral-surface: "#FFEDEA"
  coral-text: "#852317"
  border-grey: "#E4E5DE"
  success-surface: "#EBF3EA"
  success-text: "#161D18"
  warning-surface: "#FEF3C7"
  warning-text: "#78350F"
  sidebar-muted: "#A9ACAA"
  sidebar-hover: "#2E3130"
```

## Typography

RouteSync pairs **Sora** for geometric authority in headings and telemetry figures with **DM Sans** for high-legibility operational tables, forms, and navigation. All numeric statistics, vehicle counts, arrival times, and trip durations use tabular numerals (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Sora"
    fontSize: 40px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Sora"
    fontSize: 30px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Sora"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Sora"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  headline-sm:
    fontFamily: "Sora"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.15px
  stat-lg:
    fontFamily: "Sora"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.5px
  title-md:
    fontFamily: "DM Sans"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "DM Sans"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "DM Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
```

## Layout & Spacing

A desktop-first 12-column fluid workspace anchored by a persistent `256px` Graphite sidebar (collapsible to `72px`) and a `64px` top navigation bar. Everything adheres strictly to an `8px` spatial grid (`4px` half-step for micro-alignments).

- **Desktop (`>= 1280px`):** Full persistent sidebar, multi-column operational grids, side-by-side map and telemetry panels.
- **Tablet (`768px – 1279px`):** Collapsible sidebar drawer, 2-column metric grids, stacked map/detail panels.
- **Mobile (`< 768px`):** Slide-over navigation drawer, single-column card stacks, horizontally scrollable data tables only where required.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

RouteSync relies on **tonal surface separation and crisp `1px` Border Grey (`#E4E5DE`) outlines** rather than heavy drop shadows. Depth is established by placing Pure White (`#FFFFFF`) cards on the Warm Ivory (`#F5F3EB`) canvas, and reserving subtle ambient elevation only for floating map popovers, dropdown menus, and modal dialogs. No glassmorphism or backdrop blur is used on operational cards.

## Shapes

Architectural precision with approachable `12px–16px` corner radii on containers and controls, stepping down cleanly when nested.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp, mechanical, and purposeful—reflecting real-time fleet telemetry without decorative bounce. Interactive hover and active states resolve in `120ms`, while drawers and map detail panels decelerate smoothly over `220ms`.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  panel-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  panel-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, operational, and calm. Convey status clearly without alarmist jargon or marketing fluff.
- **Capitalisation:** Sentence case for headings, form labels, and table headers; concise verb-object labels for actions (`Add Vehicle`, `View Full Fleet`, `Export CSV`).
- **Terminology:** Consistently use *Vehicle* (not bus/van generically in labels), *Driver*, *Route*, *Stop*, *Passenger*, *Trip*, and *Campus*.
- **Numbers & Dates:** Always apply `tabular-nums`. Format times as `08:15 AM`, dates as `05 Dec 2026`, and vehicle registrations with standard spacing (`DL 3C AB 1234`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`

## Do's and Don'ts

- **Do** use Warm Ivory (`#F5F3EB`) for the main workspace background and Pure White (`#FFFFFF`) for cards and tables.
- **Do** use Electric Lime (`#D4F36A`) selectively for primary CTAs, active sidebar items, and live route/vehicle markers.
- **Don't** turn every card, badge, or icon green, and never create a generic blue-and-white SaaS dashboard.
- **Don't** combine passenger self-reported attendance with driver-verified boarding into a single metric.
- **Don't** use excessive gradients, decorative illustrations, or heavy drop shadows.
