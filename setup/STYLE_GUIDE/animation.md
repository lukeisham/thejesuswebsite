# Animation & Transitions

_Part of the [Style Guide](INDEX.md) — §6: animation & transitions._

Look up the duration and easing tokens and each component's motion before you animate anything. You leave knowing which token to use, so no stylesheet sets a literal duration.

---

## §6 Animation & Transitions

Philosophy: transitions aid perception, never slow the user down. Scholarly content feels stable and deliberate, never playful.

### §6.1 Tokens

Defined in `frontend/assets/css/base/variables.css`.

| Token | Value | Use for |
|---|---|---|
| `--duration-fast` | 150ms | Hover states, button feedback, zoom buttons, tooltips |
| `--duration-base` | 250ms | Sidebar, toasts in, collapsible panels |
| `--duration-slow` | 400ms | Skeleton → content fade |
| `--duration-gilt` | 700ms | The gilt light across a manuscript name |
| `--duration-spin` | 1s | Loading spinners |
| `--duration-shimmer` | 1.5s | Skeleton shimmer |
| `--ease-out` | `cubic-bezier(0.25, 0.46, 0.45, 0.94)` | Elements entering |
| `--ease-in-out` | `cubic-bezier(0.45, 0, 0.55, 1)` | Toggles, drawers (smooth both ways) |

Never use bouncy or spring easings. Never use `linear` for a one-shot transition. The infinite loading spinner (`spin`, `--duration-spin`) is the one `linear` animation.

Every time value in a `transition`, `transition-duration`, `animation` or `animation-duration` declaration is a `var(--…)` token. The reduced-motion rule in `animations.css` is the one exception. `api/tests/guide-style-animation.test.js` checks this.

### §6.2 Per-component motion

| Component | Motion |
|---|---|
| Card hover | `translateY(-2px)` and `--shadow-card-hover`, `--duration-fast` / `--ease-out` |
| Button hover | `translateY(-1px)` |
| Manuscript entry hover | A gilt light passes once through the name, `--duration-gilt` / `--ease-out`. It does not run back (§1.8) |
| Modal | Opens with the `fade-in-scale` keyframe (opacity `0 → 1`, scale `0.97 → 1`) over `--duration-base` |
| Skeleton → content | `fade-in` over `--duration-slow`. The skeleton itself shimmers for `--duration-shimmer` |
| Toast | Slides up `12px` while fading in (`--duration-base`). Fades out over `--duration-fast` |
| Wikipedia grid tooltip | `translateY(4px) → 0` with opacity `0 → 1`, `--duration-fast` / `--ease-out`. Pointer devices only (§9.14) |
| Timeline, Map and Arbor tooltips | No motion. They appear after a hover delay: 200ms (Timeline, Map) and 300ms (Arbor) |
| Diagram zoom buttons, Back to start, keys and Timeline era-chip jumps | The canvas moves with `--duration-fast` / `--ease-out`. Timeline era heading bars and headings follow a zoom with the same duration and easing |
| Drag, pinch and wheel pan or zoom, zoom stack regrouping | No transition while the gesture is live. Zoom stacks regroup in one step |
| Admin timeline titles | Glide to their new spot (`left` and `top`, `--duration-fast` / `--ease-out`) while a node is dragged, and their leader lines follow |

### §6.3 General rules

- Do not animate text. Animate `transform` and `opacity`.
- The sidebar's `margin-left` shift on `main` and the footer is the one layout transition.

### §6.4 Reduced motion

`animations.css` holds one global `@media (prefers-reduced-motion: reduce)` rule. It sets `animation-duration` and `transition-duration` to `0.01ms !important`.

- Components add no reduced-motion rule of their own.
- Every page that sets a duration must load `animations.css`.
- D-021 allows the `!important` (CSS-5).
- All animation specs in this guide fall under this rule.
- `!important` appears in no other rule. `api/tests/guide-style-animation.test.js` checks this.
