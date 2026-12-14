# Changelog

All notable changes to **VangaTypePanalam** will be documented in this file.

## [Unreleased]

### Changed

- **Instant, Monkeytype-style typing on the main page**: the home practice area no longer shows the "Tap or click to start typing" pill — it auto-focuses (desktop) as soon as the text is ready, pressing any key after losing focus refocuses and still registers that character, and the passage dims/blurs while unfocused. Lessons, tests, and races keep the previous click-to-focus pill.
- **Smoother per-keystroke rendering**: the caret reuses cached letter positions instead of re-measuring the DOM every key, letters change colour instantly (removed the ineffective pop/shake animations on inline letters), line scrolling is snappier, and the virtual keyboard now memoizes individual keys so typing no longer re-renders the whole keyboard.
- **Dependency updates**: Next.js `16.3.5` → `16.5.1` (with `eslint-config-next`), React/React DOM `19.3.0` → `19.3.1`, `@neondatabase/neon-js` `0.7.0-beta` → `0.9.0-beta` (same beta channel), plus in-range updates for Prisma `7.10.1`, ESLint `10.17.0`, lucide-react `1.91.0`, recharts `3.11.3`, vite `8.4.3`, vitest `5.1.2`, zustand `5.1.0`, and others via `npm update` / `npm audit fix` (audit findings dropped from 32 to 9; the rest sit in the neon-js beta subtree and only have breaking fixes).
- **TypeScript aligned to `^6.0.3`**: `typescript-eslint` (even its canary) only supports TypeScript `<6.1`, so the previous TypeScript 7 pin made `npm run lint` crash before checking any file. The lint toolchain now runs; it surfaces 127 pre-existing findings (85 errors / 42 warnings) that are tracked separately from this update.

### Intentionally not updated

- `prisma` stays on the `7.10.1` stable line (the `latest` tag currently points at an `8.0.0` release candidate), `next-auth` stays on `5.0.0-beta.32` (its newest beta; the `latest` tag is the older v4 line), and `@types/bcryptjs` / `@types/dompurify` stay put (their `latest` tags point at older versions than the ones already installed).

## [0.7.1] - 2026-10-11

### Added

- **Redesigned Test Page (`/test`)**:
  - Overhauled `TestHeader` with modernized duration pill selectors (15s Blitz, 30s Sprint, 60s Standard, 120s Endurance, 300s Marathon) featuring Lucide icons and active glow states.
  - Upgraded `LiveTestPhase` HUD with an SVG circular timer progress ring, critical time countdown pulsating effects (<10s), live WPM counter, and accuracy badge.
  - Enhanced `TestResults` scorecard with keyboard shortcut hints (`Enter` to retake, `Tab` to cycle), animated copy scorecard notification, and direct "Practice Weak Keys" quick action.
- **Redesigned Race Page (`/race`)**:
  - Implemented 7-tier difficulty pills selector with WPM targets (Beginner 25 WPM to Grandmaster 110 WPM).
  - Built an arcade cyberpunk asphalt race track with milestone distance markers (START, 25%, 50%, 75%, FINISH 🏁), lane dividers, real-time racer badges, and glowing progress indicators.
  - Added race starting gantry lights animation, live lane progress trackers, and an arcade Victory Podium with placement medals (🥇/🥈/🥉), XP rewards, and instant rematch controls.
- **Redesigned Lessons Pages (`/lessons` & `/lessons/[id]`)**:
  - Built Curriculum Overview Card featuring live progress percentage, lessons completed counter, total stars collected, top speed record, and a "Continue Next Lesson" direct launch button.
  - Multi-language curriculum selector tabs for English, Tamil, and Tanglish.
  - Visual 4-chapter roadmap with categorized modules, milestone markers, star ratings, and target key tags.
  - Upgraded `/lessons/[id]` Studio HUD with top navigation, goal badges (Accuracy & WPM targets), focused typing exercise card, and finger-color-coded virtual keyboard layout.
- **Layout & Spacing Overhaul (`/test` & `/race`)**:
  - Eliminated redundant outer page header wrappers and excessive top/bottom margins, unifying hero titles with their dedicated page components.
  - Constrained test and race page widths to a focused, responsive `900px` container for optimal visual symmetry and reading comfort.
  - Suppressed duplicate metric strips inside the typing field during Test and Race modes, making the top HUD and race track the single authoritative telemetry views.
  - Tightened vertical rhythm across headers, duration/difficulty pills, progress rings, asphalt lanes, and typing fields.

### Fixed

- **Turbopack Build Failure (`@tailwindcss/postcss`)**: Removed stray untracked `postcss.config.mjs` that called uninstalled `@tailwindcss/postcss`, restoring clean Next.js/Turbopack evaluation of `globals.css`.
- **SideNav Dependency Conflict**: Removed dependency on `framer-motion` in `SideNav.tsx`, converting layout and modal components to native HTML elements with CSS transitions and type-safe mouse event handlers.
- **TypeScript Test Config Scope**: Updated `tsconfig.json` exclude list to ignore `vitest.config.ts` and test files during application compilation.

## [0.7.0] - 2026-06-17

### Added

- **Recharts-Powered Typing Analytics**: Integrated Recharts to provide detailed, interactive visualizations of typing performance.
  - **WPM Progress Chart**: A dual area chart (`WpmAreaChart`) showing Net WPM vs. Raw WPM trends over sessions, with built-in filters for `7D`, `30D`, and `All`.
  - **5-Axis Skill Profile**: A radar chart (`SkillRadarChart`) visual representation across Speed, Accuracy, Consistency, Endurance, and Mastery.
  - **Accuracy Trend Bar Chart**: A custom bar chart (`AccuracyBarChart`) displaying session accuracy over the last 20 sessions, color-coded by performance thresholds.
- **GitHub-Style Personal Bests & Streaks**: Added a central contribution/streak card (`PersonalBests`) featuring total contributions, circular streak progress rings (with a fire animation), and a personal records grid (best WPM, accuracy, raw speed, and longest session).
- **Animated Stat Counters**: Introduced a lightweight, high-performance counter component (`AnimatedCounter`) to count up statistics dynamically on page load.
- **Redesigned Activity Heatmap**: Overhauled the practice activity calendar grid with month labels along the top, day-of-week labels (Mon/Wed/Fri) on the left, and a color legend scale (Less to More) at the bottom.

## [0.6.1] - 2026-06-12

## Added

- **Google OAuth Integration**: Added Google authentication support alongside GitHub OAuth. Users can now sign in with their Google accounts, expanding accessibility and convenience.
- **Admin Dev View Bypass**: Introduced a new environment variable `NEXT_PUBLIC_ADMIN_DEV_VIEW` that allows developers to bypass Neon DB role checks when accessing the admin dashboard locally. This enables faster UI testing and development without needing to set up database permissions.

## [0.6.1] - 2026-05-27

### Added

- **Client-Side EPUB/TXT Parser & Interactive Chapter Selector**: Implemented browser-based `.epub` ZIP structure unpacking using JSZip. Developed an interactive preview checklist that parses titles and word lengths for each chapter file. Created a custom ignore heuristic matching keywords (toc, cover, copyright, etc.) to automatically deselect preamble pages before final book compilation.
- **TypeScript Type-Safety Engine**: Created a centralized type definition file `src/types/admin.ts` wrapping all user profiles, IndexedDB telemetry sync models, system aggregates, and dynamic CRUD form states.
- **Admin Dev View Bypass**: Added `NEXT_PUBLIC_ADMIN_DEV_VIEW` variable to the environment configs, enabling instant development bypass of Neon DB role check requirements for local UI testing.

### Fixed

- **Next-Auth Role Typing**: Augmented the `next-auth` module session structures in `next-auth.d.ts` to include the user `role` field.
- **Concurrent Render Safe Guards**: Optional-chained unauthenticated sessions to prevent direct null access crashes on `/admin` during initial hydration.
- **Form Data Type Conflicts**: Cast union forms dynamically to ensure 100% clean compilation under `npx tsc` checks.

## [0.6.0] - 2026-05-27

## [0.5.0] - 2026-05-01

### Added

- **Dynamic Gamification Engine**: Full migration of gamification data (Ranks, Badges, Events) from static files to a Neon PostgreSQL database.
- **Admin Central Dashboard**: New internal tools at `/admin` for managing gamification assets with real-time SVG artwork injection and CRUD operations.
- **Badge Modal View**: Implemented a "Show Big" feature where clicking a badge expands it into a high-fidelity modal with 3D flip animation.
- **Achievement Quotes**: Added custom motivational quotes to the back of all achievement cards, revealed during the flip interaction.
- **Premium Asset Refresh**: Updated core badges (`First Steps`, `Speed Demon`, `Sharpshooter`) with custom, premium SVG artwork from the `NewBages` series.
- **Offline Mode Toggle**: Added `NEXT_PUBLIC_OFFLINE_MODE` environment variable to bypass database syncing, enabling faster local development and offline testing.

### Changed

- **Badge Data Source**: The application now prioritizes real-time data from the database over hardcoded constants, allowing for instant game balance updates without code redeploys.
- **Profile UI Interactions**: Replaced simple hover tooltips on badges with the new interactive modal "Big View."

### Fixed

- **Hydration Warnings**: Resolved empty `src` attribute warnings in `BadgeCard` and `SeasonChallenge` by ensuring fallback icons are always provided.
- **Next.js 15 Compatibility**: Hardened API routes by adopting `await params` for dynamic segments.

## [0.4.0] - 2026-04-25

### Added

- **LeetCode-Style Profile Page**: Redesigned `/stats` with a 2-column layout — sticky profile card on the left, stats/badges/activity on the right.
- **15 SVG Badge Icons**: Admin-defined badge assets in `public/badges/` replacing emoji icons. Dark-theme optimized, 64×64 vector graphics.
- **5 New Badges**: Tamil Typist (5 Tamil sessions), Word Machine (5,000 chars), Comeback King (7-day gap return), Speed Breaker (75 WPM), Iron Fingers (30-day streak).
- **Season Challenge System**: Monthly rotating challenges with SVG progress ring. Auto-selects challenge based on current month (speed, accuracy, streak, or sessions targets).
- **Mastery Donut Chart**: SVG donut showing key confidence distribution (mastered/learning/weak) inspired by LeetCode's solved-count chart.
- **Profile Card Component**: Sticky left-column card with avatar (GitHub OAuth or placeholder), rank, XP bar, quick stats grid (3×2), and prominent streak display (current + longest ever).
- **Compact Badge Cards**: Redesigned from ~140px to ~88px cards with SVG icons, mini progress bars for locked badges, and hover tooltips for full details.
- **Streak Stats Bar**: Replaced "submissions in past year" label with "Longest Streak · Current Streak · Active Days" stats bar above the activity heatmap.

### Changed

- **Badge Icon Format**: Migrated all badge icons from emoji strings to SVG file paths (`/badges/*.svg`).
- **Badge Interface**: Removed `custom` flag from `Badge` type — all badges are now admin-defined.
- **Profile Layout**: Replaced `ProfileHeader` + `ProfileSidebar` top-bar layout with unified 2-column grid (`ProfileCard` + right content area).
- **Activity Heatmap Colors**: Updated from yellow-green palette to darker green palette matching LeetCode's contribution graph style.

### Improved

- **Architecture Documentation**: Added sections 7 (Gamification Engine) and 8 (Profile Page Components) to `ARCHITECTURE.md`. Fixed duplicate section numbering.

## [0.3.3] - 2026-04-22

### Fixed

- **Tamil99 Layout**: Added missing `Backspace` key and fixed incorrect row index comments.
- **Syntax Error**: Fixed a syntax error in `tamil99.ts` where the file ended with a colon instead of a semicolon.

### Improved

- **Keyboard Data Ergonomics**: Unified the lookup pattern across `qwerty.ts` and `tamil99.ts` by adding `KEY_DATA_BY_KEY` and `KEY_TO_FINGER` maps. This allows components to look up both typeable and modifier key metadata efficiently.
- **Performance Optimization**: Refactored `getFingerColor` in `qwerty.ts` to use a precomputed map lookup instead of a switch statement, reducing overhead during high-frequency renders.
- **Code Quality**: Unified map population logic in keyboard data files into a single loop pass.

## [0.3.2] - 2026-04-20

### Changed

- **Navigation Restructure**: Removed hamburger menu and mobile dropdown. Nav items now display icons only on very small screens (<640px), matching the style of other control icons.
- **Header Theme Response**: Header now responds to theme toggle (dark/light mode) instead of being hardcoded to dark theme.
- **License Update**: Changed license from MIT to **GNU General Public License v3.0**.

### Added

- **CONTRIBUTING.md**: Created contribution guide with development setup, coding conventions, and PR checklist.
- **Documentation Reference**: Updated to reference AGENTS.md and ARCHITECTURE.md for AI agents and developers.

## [0.3.1] - 2026-04-20

### Improved

- **Monkeytype-Style Navigation**: Redesigned the top header from icon+text pill-style nav to a clean, minimalist text-only navigation with a gold underline active indicator.
- **Hybrid Controls**: Moved sound, keyboard visibility, caret settings, and auth into a unified Settings dropdown. Kept language and theme toggle visible on the header.
- **Reduced Header Height**: Slimmed the header from 80px to 56px for a sleeker, more focused typing experience.

### Fixed

- **CSS Bug**: Removed orphan `background-clip: text;` rule that sat outside any selector in TopHeader.tsx.

## [0.3.0] - 2026-04-19

### Added

- **Authentication (Auth.js)**: Integrated GitHub OAuth support with a new "Sign In" pill in the header.
- **Cloud Synchronization**: Implemented a hybrid background sync engine that securely mirrors local `IndexedDB` progress to a Neon PostgreSQL database.
- **Serverless Data API**: Added Prisma 7 with a scalable serverless adapter for managing cloud backups.
- **Project Documentation**: Added a comprehensive `DEPLOYMENT.md` guide for Vercel and a `CHECKLIST.md` for launch readiness.

### Updated

- **Hybrid Architecture**: Transitioned project from purely offline-first to an **Offline-First Hybrid** model.
- **Next.js Infrastructure**: Optimized build settings for Vercel compatibility with automated Prisma Client generation.

### Fixed

- **Practice Mode Live Analytics**: Changed practice mode segment completion logic so "Live Analytics" statistics correctly accumulate and carry over continuously and no longer reset on new paragraph generation.
- **Console Warnings**: Resolved `scroll-behavior: smooth` hydration warnings on document element, and generated placeholder manifest icons for PWA configuration to prevent 404 console errors.
- **Practice Segment Auto-Advance**: Ensured endless practice immediately publishes the next generated paragraph after a segment completes, so practice no longer appears to stop at the paragraph boundary.
- **Timed Test Segment Auto-Advance**: Updated timed test mode to roll into the next generated chunk instead of stalling at the end of a paragraph, while keeping the overall timer session intact.
- **Typing Handler Stale Closures**: Fixed memo dependencies in `TypingArea` keyboard/input handlers so error mode and keystroke validation update reliably after state changes.
- **Word Count Tracking**: Fixed `SessionTracker.totalWordsTyped` so it increments on each completed word.
- **Tamil99 Virtual Keyboard Coverage**: Added missing number row and shift labels in Tamil99 layout data to prevent incomplete keyboard rendering.
- **Consistency Metric Styling**: Added the missing `.metric-consistency` style used by `TypingArea` metrics panel.
- **Text Generator Cleanup**: Removed leftover typo alias (`WeI`) and wired `MAX_WEAK_KEYS_FOCUS` into weak digraph selection.

### Improved

- **Global Rename**: Performed global codebase replacement renaming the application properly to `VangaTypePanalam`.
- **Header Button UI**: Upgraded top navigation links to gamified pill designs with clear icon/text spacing, distinct backgrounds, and responsive hover transitions for a cleaner premium feel.

### Improved

- **Metrics UI Refresh**: Replaced dense metrics text wall with card-based metrics (WPM ring, accuracy progress, consistency, streak) and a compact secondary strip for current key, daily goal, and key hints.
- **Sidebar Settings Drawer**: Added interactive sidebar settings controls for error mode, caret style, caret speed, sound, and virtual keyboard visibility.
- **Typing Readability**: Increased typing text scale and line-height for easier scanning during high-speed practice.
- **Theme Token Coverage**: Added `--overlay-scrim` token and applied it to results overlay for better dark/light consistency.
- **Practice View Fit**: Tightened practice page spacing and keyboard scaling so top metrics, typing area, and virtual keyboard fit in a single viewport more like Keybr.
- **Settings Simplification**: Removed Keys strip box from metrics HUD, removed Error Mode control from sidebar settings, and limited caret style options to Line/Outline.
- **Sidebar Scrollability**: Enabled vertical scrolling in the expanded sidebar so settings and links remain reachable on shorter screens.

## [0.2.1] - 2026-04-15

### Fixed

- **Calibration Confidence Display**: Corrected confidence percentage math in `TypingArea` so calibrated confidence now renders accurately (e.g., 84% instead of 0%-1% misreports).
- **Timer Cleanup Safety**: Added cleanup for idle and segment-flash timers on unmount/effect teardown to avoid stale timeout callbacks.
- **Focus Prompt Accuracy**: Updated idle overlay prompt copy to match actual interaction behavior.

### Improved

- **Idle Metrics Query Efficiency**: Added an indexed sessions query helper (`getSessionsSince`) and switched idle daily-goal refreshes to query only today's sessions, while keeping global averages refreshed on first load and session completion.
- **Segment Completion Feedback**: Wired `segmentFlash` state to the metrics panel visual style so segment completion feedback is now visible.

## [0.2.0] - 2026-04-13

### Added

- **Calibration Engine**: Implemented real-time per-key calibration tracking. Keys now require 10 samples to be considered "calibrated."
- **Current Error Highlighting**: Corrected immediate feedback loop where characters now turn red instantly upon an incorrect keystroke.
- **Documentation Center**: Added an in-app docs section covering Architecture and Changelog.
- **Local Date Sensitivity**: Replaced UTC date tracking with local date strings for 100% accurate daily activity heatmaps across timezones.

### Fixed

- **High-Speed Input Race Condition**: Optimized event handling for >120 WPM typists by deduplicating `keydown` and `onInput` events.
- **Dueling Event Handlers**: Implemented a processing lock to prevent "double-hit" errors.
- **Sound Engine Lag**: Eliminated `async/await` micro-delays in the typing loop by pre-loading procedural audio.
- **Daily Goal Refresh**: Fixed progress bar in endless practice mode to update after every segment completion.

### Improved

- **Metrics Precision**: Upped accuracy display to 1 decimal place (e.g., 99.8%).
- **UI Metrics**: Replaced redundant metrics in parentheses with compare-to-global-average stats.

## [0.1.0] - 2026-04-12

### Added

- **Initial Core**: English (QWERTY), Tamil (Tamil99), and Tanglish typing support.
- **Adaptive Text Generator**: Weighted words based on individual character confidence.
- **Offline Storage**: Full IndexedDB integration for sessions, keys, and profiles.
- **Daily Activity Heatmap**: GitHub-style grid for tracking practice streaks.
- **Virtual Keyboard**: Finger-coded mappings and visual press feedback.
- **Lessons System**: 30 levels of progressive touch typing mastery.
