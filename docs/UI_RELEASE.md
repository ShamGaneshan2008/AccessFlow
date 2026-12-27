# AccessFlow UI release

Open [the visual review](ui-review/index.html) locally for actual before-and-after screenshots, desktop and mobile themes, and the visitor and manager recordings. See [the design system](DESIGN_SYSTEM.md) for palette, type, licensing research and motion contracts.

The baseline was main at 295bd8d. The release branch is feat/luxury-ui. Each changed file was individually staged and committed. Review its history with git log main..feat/luxury-ui.

Local validation passed 21 unit tests, 35 Firestore rules tests, 6 load suite checks through 1,000 records, 23 browser suite checks, lint and the production build. Browser tests exercised real Auth and Firestore emulators, approval, QR verification, access restrictions, rejection, cancellation, check-in, checkout and password recovery. Production asset tests covered seven public routes, five widths and both themes with zero automated WCAG violations. Chromium measured local LCP of 400 ms, CLS of 0.076 and a mean animation frame interval of 16.4 ms across 60 samples. These measurements apply to the local unthrottled run.

The dependency audit passed its high-severity threshold and reported 14 moderate findings. Screen-reader usability and animation timing on physical devices have not been independently assessed.

Hosting site: acessflow-7474b. Previous live version: b527c29cf285f5bb, released 24 December 2026. To roll back, open Firebase Console > Hosting > Release history, select that release and choose Roll back. Verify both login portals and the landing page afterward. Hosting rollback preserves Firestore data and Authentication configuration.
