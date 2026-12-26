# AccessFlow / Reception

The visual identity pairs warm mineral surfaces with a forest-green reception rail. It is intended to feel calm, precise and welcoming. Geist is the existing self-hosted variable font; no external font service or paid asset is needed. The doorway mark is original SVG artwork.

## Tokens

`src/design-system.css` is the theme and treatment layer over the existing structural stylesheet. Components consume semantic tokens; legacy `blue-*` names remain compatibility aliases for the forest accent, so existing forms, notices and operations screens share the new palette.

| Role | Light | Dark |
| --- | --- | --- |
| Canvas | `#f6f5ef` warm ivory | `#151c19` charcoal |
| Surface | `#fffefa` | `#1c2520` |
| Raised surface | `#eeeee6` | `#263129` |
| Text | `#202b27` | `#e5e9df` |
| Secondary text | `#606b63` | `#a5b0a5` |
| Action | `#235846` forest | `#bcd49b` pale olive |
| Border | `#dddfd5` | `#354239` |
| Reception rail | `#20372b` | `#20372b` |

Status colors include amber for pending, forest for approval, muted olive for secondary activity and terracotta for errors. Text labels accompany colors. Controls use 8px corners; panels 16px; feature surfaces 24px. Spacing follows a 4px scale. Public content has a 1280px maximum width. Responsive boundaries are 390, 625, 720, 800 and 1100px; the existing 910px metric breakpoint is retained.

Headlines use Geist at weights 500–560 with tight tracking. Body copy uses 400–500; functional labels use 550–650. Counts use tabular numerals. Large numbers sit on an open, divided surface rather than four repeated cards. Traffic and activity form an asymmetric lower dashboard where space allows.

## Research and selection

Reviewed on 26 December 2026. No third-party component source was copied; the components are original implementations informed by the patterns below. Only Motion was added to the production dependencies. Playwright accessibility tooling is development-only.

| Source / pattern | Evaluation and decision |
| --- | --- |
| [21st.dev community components](https://21st.dev/community/components) | Useful editorial hero and sign-in references. Community item licensing varies; no unverified source imported. Avoided ornamental glass dashboards. |
| [React Bits](https://reactbits.dev/get-started/introduction) | Free commercial use under MIT + Commons Clause, with redistribution restrictions. Animated backgrounds were considered but omitted to avoid WebGL/canvas cost and visual distraction. |
| [Aceternity free components](https://ui.aceternity.com/components) / [licensing](https://ui.aceternity.com/pricing) | Spotlight, sidebar and card-hover treatments considered. Its own license restricts source redistribution. Used original CSS lighting and a persistent rail instead of importing source or paid blocks. |
| [Magic UI Number Ticker](https://magicui.design/docs/components/number-ticker) | Animated numeric changes are useful for actual visit counts. Implemented a small original Motion counter; no artificial zero-to-total animation on every refresh. |
| [Motion Primitives Text Effect](https://motion-primitives.com/docs/text-effect) | Stagger and disclosure patterns informed reveals. Per-character headline motion was rejected as unnecessary. Native details/dialog controls retain browser semantics. |
| [shadcn blocks](https://ui.shadcn.com/blocks), [Command](https://ui.shadcn.com/docs/components/command), [MIT license](https://github.com/shadcn-ui/ui/blob/main/LICENSE.md) | Keyboard command and split authentication patterns fit the task. Built an original native-dialog command menu to avoid adding Tailwind, cmdk and an additional component framework. |
| [Motion](https://github.com/motiondivision/motion/blob/main/LICENSE.md) | MIT dependency for React reveals, counters, layout changes and success drawing. Existing dependency license notices remain intact. |

## Motion contracts

`src/components/Motion.jsx` exposes `Reveal`, `AnimatedNumber`, `SuccessMark`, shared timings and easing. CSS durations mirror these values: micro 160ms, navigation 240ms, page 320ms, approval 550ms, credential 600ms. Motion's reduced-motion hook and the global CSS reduced-motion rule remove nonessential motion. The signature ring/check uses transform, opacity and SVG path drawing; QR codes are never tilted, animated or overlaid.

Manager approval awaits the existing `changeVisitStatus` transaction. Only its resolved success changes the confirmation button to a check. The modal then closes after 550ms and the existing live query supplies the new table and analytics state. Errors leave the dialog open with its retry action.

The visitor observer requires an observed pending-to-approved transition, `fromCache === false` and no pending writes. Initial snapshots, loading/error states and reconnect baselines never celebrate. A session-storage key containing only user/visit IDs plus an in-memory set prevents duplicate celebrations. A dismissed message does not change database data. If several approvals arrive together, dismissing the first exposes the next. A pass always rechecks existing availability rules and disappears when the visit no longer qualifies.

Journey stages use real record timestamps. No predicted check-in/out time or fabricated event is displayed. The expanded audit details retain the existing audit reader and error fallback. A rejected, cancelled or expired visit gets explicit terminal feedback.

## Accessibility and functional scope

- Native dialogs retain focus containment, Escape and accessible titles. The command menu restores its trigger, supports Tab, Arrow Up/Down, Enter and Ctrl/Cmd+K, and does not steal focus from another modal.
- Search only filters records already available to the current authorized page. It does not widen a Firestore query. Archive search remains on the existing archive screen.
- Tables preserve header/cell semantics when arranged as mobile records. Status includes readable text. Chart bars expose real values through keyboard-focusable tooltips and accessible text.
- Theme defaults to the device setting, with persisted manual selection and a system option in Settings.
- Landing walkthrough uses a clearly labelled sample visitor and performs no Firebase operation. All signed-in statistics remain derived from Firestore. Existing notification/profile pages remain functional; no decorative notification drawer or unsupported onboarding was added.
- Backend services, schema, authentication restrictions, onboarding and security rules are preserved.

## Maintaining the system

Add new semantic states to both token palettes. Reuse the shared buttons, badges, headers and feedback rather than creating page-specific versions. Do not add permanent animation loops, success before confirmation, live marketing metrics or motion to a QR code. Run `npm run lint`, `npm run test:unit`, `npm run test:e2e`, `npm run build` and `npm run test:ui` after interaction changes. Rules and audit-load suites remain required for release.
