# 13. Technical Standards & Patterns

This guide codifies the development standards and UI patterns used to maintain the Organization's professional digital presence.

## 1. Typography: The Title Case Standard
To maintain a sober and institutional look, we avoid all-caps text.
- **Rule**: All headings, labels, and buttons must use **Title Case**.
- **Correct**: "Save Contribution Record", "Identity Verification"
- **Incorrect**: "SAVE RECORD", "IDENTITY VERIFICATION"

## 2. Language: Simple Charitable English
We replace complex clinical or technical terms with community-focused language.
- **Procurement** -> "Purchasing" or "Item Lists"
- **Artifacts** -> "ID Documents" or "Evidence"
- **Vetting** -> "Verification"
- **Institutional** -> "Organization" or "Team"

## 3. The "Non-Blocking" Pattern
To ensure the app feels fast, we avoid using `await` on simple Firestore writes.
- **Pattern**: Initiate the write (`setDoc`, `updateDoc`) and immediately proceed. Use `.catch()` to handle errors asynchronously.
- **Benefit**: The user sees the change instantly due to Firestore's local cache.

## 4. Error Emitter System
We use a centralized `errorEmitter` to catch and surface security denials.
- **How it works**: If a Security Rule blocks an action, the `.catch()` block emits a `FirestorePermissionError`.
- **UI Feedback**: A global listener catches these and throws a Next.js error, ensuring the developer (or agent) can see the exact path and method that was denied.

## 5. Responsive Tables & Sticky Column Headers
Tables and wide data grids must use a single unified `overflow-x-auto overflow-y-auto` scroll container with `sticky top-0 z-20` headers and crisp theme contrast (`bg-[hsl(var(--table-header-bg))] dark:bg-slate-900 text-[hsl(var(--table-header-fg))] dark:text-slate-100`).
- **Standard**: Avoid wrapping sticky tables inside nested Radix `<ScrollArea>` viewports, `backdrop-blur-md` / `animate-fade-in-zoom` `Card` transforms, or sticky `CardHeader` bars that can overlap or clip column headers. When using `<Table>`, pass `containerClassName="overflow-visible"` (`src/components/ui/table.tsx`) so sticky `<TableHeader>` binds directly to the outer scroll container.

## 6. Accessible Touch, Pointer & Shared UI Patterns
- **Filter & Command Lists**: Use the shared `MultiSelectFilter` (`src/components/multi-select-filter.tsx`) backed by `data-[disabled=true]` rules in `src/components/ui/command.tsx` with `onSelect` handlers only so mouse click, mobile touch tap, and keyboard `Enter` behave identically without double-toggling.
- **No Hover-Only Primary Actions**: Critical actions (such as custom background upload triggers on create/edit forms) must remain visible without requiring pointer hover so touch devices have full discoverability.
- **Motion Accessibility & Print**: Logo flip animations (`animate-logo-flip`) respect `@media (prefers-reduced-motion: reduce)` and disable cleanly on print (`print:animate-none`).
- **Service Worker & Doc Tracing Hygiene**: Keep legacy `public/sw.js` disabled/self-unregistering so stale `CacheFirst` Workbox rules never override live Next.js chunks (while keeping `public/firebase-messaging-sw.js` active for push notifications), and keep runtime `docs/` reads backed by `outputFileTracingIncludes` in `next.config.js`.

## 7. Interactive Tabs, Menus & Hover/Selection Contrast
- **Active Tabs (`src/components/ui/tabs.tsx` & Route `<Link>` Nav Tabs)**: Never place generic `hover:bg-muted/50` over active `bg-primary text-primary-foreground` styles without explicit active-hover states (`data-[state=active]:hover:bg-primary/90 data-[state=active]:hover:text-primary-foreground`). When overriding active tab backgrounds with `bg-card` or `bg-white` (e.g., `/settings/usage`, `/extractor`, `/portal-login`), always set explicit `data-[state=active]:text-primary` and `data-[state=active]:hover:text-primary`.
- **Menus, Selects & Combobox Items (`dropdown-menu.tsx`, `select.tsx`, `command.tsx`, `menubar.tsx`, `button.tsx`)**: All interactive items use `hover:bg-primary/10 hover:text-primary` / `focus:bg-primary/10 focus:text-primary` (and `data-[state=checked]:bg-primary/15..20 data-[state=checked]:text-primary`), while destructive actions (`Logout`, `Delete`, `Unmap`, `Unlink`, `Canceled`) must explicitly pair `hover:bg-destructive/10 hover:text-destructive` and `focus:bg-destructive/10 focus:text-destructive`.
- **Shared Asset Collections**: Client views load `purpose_backgrounds` via server action `getPurposeBackgroundsAction()` and upload via `uploadPurposeBackgroundAction()` (`src/lib/background-gallery-actions.ts`) before client fallbacks so new shared collections do not raise client rule errors if rules deployment lags behind app code.

---
[**◄ Back to Index**](./README.md)
