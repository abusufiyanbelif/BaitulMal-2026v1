# 9. Page Mapping & Business Logic

This document details how UI components interact with the database and the logic governing automated calculations.

## 1. Membership & Dashboard
- **Login Page**:
  - Checks `user_lookups` to find the email associated with a Login ID or Phone.
  - Verifies `status === 'Active'` before allowing entry.
- **Admin Dashboard**:
  - Dynamic card grid filtered by user `permissions`.
  - Statistics cards use the `usePublicData` hook to show aggregate organizational impact.

## 2. The Campaign & Lead Hubs
- **Management & Public Views (`/campaign-members`, `/leads-members`, `/campaign-public`, `/leads-public`, `/donor-portal/causes`)**:
  - Divided into **Published** and **Internal Hub** sections (or **Critical**, **Ongoing**, and **Archived** sections on public/portal views), sorted by **Priority Weight** (`Urgent=4`, `High=3`, `Medium=2`, `Low=1`).
  - Completed/Archived initiatives are grouped by **Year** and **Month** via shared `InitiativeYearMonthGroups` (`src/components/initiative-year-month-groups.tsx`), defaulting the latest section, year, and month expanded with manual collapse support and showing both yearly and monthly `Goal Funded: ₹collected / ₹target` totals.
  - Cards display `Case ID` (`DDMMYYYYXX`) without exposing raw Firestore document IDs, and use shared `InitiativeGoalMeta` (`src/components/initiative-goal-meta.tsx`) to show the **`allowedDonationTypes`** feeding the progress bar alongside **`Total Collected (All Types)`**, **`Apart From Goal`** (non-goal Zakat & excluded categories), and **`Separate Zakat Cash · Combined`** (`targetAmount + zakatAllocatedAmount`).
- **Create & Summary Editor (`/create`, `/summary`)**:
  - Background selection combines purpose-matched registry defaults with the full global background gallery via `buildRegistryGalleryOptions` (`src/lib/default-images.ts`), with always-visible **Upload Custom Image** controls on desktop and mobile.
  - **Logic**: Uploaded images and documents store under `{module}/{caseId}_{docId}/...` with `Case ID + Document ID` filenames; editing a `Case ID` cascades updates across linked donations, Storage folders/files, and audit logs.
  - **Documents**: Multiple files can be attached. Each has an `isPublic` flag controlling visibility on guest-facing pages.
  - **Ration Kit vs. Separate Cash Zakat**: `People Getting Help` displays both `Kit Unit Amount` / `Kit Total` and separate `Zakat Cash Given` / `Combined Aid` per beneficiary tier (including uncategorized fallback), while `How much we've collected` separates Ration Goal funds, Separate Zakat cash disbursements, and excluded pools (such as `Interest`).
- **Item List Manager**:
  - **Master Price List**: A dedicated category where unit prices are defined.
  - **Category Sync**: When a unit price changes in the "Master", all family categories automatically update their total costs based on quantity multipliers.

## 3. Donation & Donor Logic
- **Identity Resolution, Batch Operations & Deallocation**:
  - **Linking / Unlinking / Relinking**: Donations can be linked to one or multiple initiatives, deallocated back to the `unallocated` general pool, or relinked cleanly while updating Storage paths/filenames (`Case ID + Donation ID + Donor ID + Donor Name`), `collectedAmount`, `zakatAllocatedAmount`, and dashboards in sync.
  - **Unified Batch Financial Operations (`DonationBatchBar`)**: Shared across `/donations` (Donation Registry), `/leads-members/[leadId]/donations`, and `/campaign-members/[campaignId]/donations`, providing multi-select **Donor Profiles** (Auto-Map, Manual Map, Unmap), **Allocate to Cause** (`BulkLinkInitiativeDialog`), **Deallocate / Unlink** (from current initiative or all causes), and **Authentication** (`Verified`, `Pending`, `Canceled`).
  - **Auto-Mirroring**: When a new Organization User is created, a mirrored profile is generated in the `donors` collection to ensure staff contributions are tracked.
- **Zakat Goal Progress & Surplus Reconciliation**:
  - **Calculation**: Only `Verified` donations matching the initiative's `allowedDonationTypes` impact goal progress bars.
  - **Zakat Surplus**: Family Zakat disbursements (`zakatAllocatedSum`) are deducted from allowed Zakat contributions (`Math.max(0, zakatSumForGoal - zakatAllocatedSum)`) uniformly across `computeInitiativeCollectedBreakdown` (`src/lib/utils.ts`), `syncInitiativeCollectedTotals` (`src/lib/financial-sync.ts`, `src/app/donations/actions.ts`), and `bulkRecalculateInitiativeTotalsAction` (updating both `collectedAmount` and `zakatAllocatedAmount`).
  - **Organization Goal Summary (`/donations/summary`)**: Keeps `totalLinkedAmount` (Linked & Unlinked Board) separate from `totalRaisedForGoals` (computed per initiative via `computeInitiativeCollectedBreakdown` + `resolveInitiativeDisplayCollected`).

## 4. Beneficiary, Donor, Users & Verification Pipeline Tables
- **Registry Tables (`/beneficiaries`, `/donors`, `/users`, `/donations`, Campaign & Lead Sub-Tables)**:
  - Use unified `overflow-x-auto overflow-y-auto` scroll containers with `sticky top-0` high-contrast column headers (`--table-header-bg` / `--table-header-fg` in light mode, `slate-900` / `slate-100` in dark mode) without sticky `CardHeader` overlaps or transform/backdrop-blur stacking traps.
  - Dark-surface tables (`src/components/session-table.tsx`) and light portal cards (`src/app/donor-portal/donations/page.tsx`) explicitly set contrasting `TableHead` backgrounds and foregrounds.
- **Beneficiary Vetting & Batch Sync**:
  - Advanced filtering by **Referral Source**, **Verification Status**, and **Date Range**, plus bulk verification and distribution status updates.
- **Verification Pipeline (`/verifications`)**:
  - Keeps **My Tasks** and **Global Pipeline** as quick action cards while presenting **Audit History** as a compact table (`AuditHistoryTable`) with module icon, summary, requester, date, quorum progress bar, status badge, and **Review Audit** action opening the full Audit Report modal.
  - Approving `campaigns` or `leads` changes syncs linked donation metadata, renames Cloud Storage folders (`renameStorageFolderAction`) when `caseId` changed, and reconciles `collectedAmount` / `zakatAllocatedAmount`; approving `donations` triggers `bulkRecalculateInitiativeTotalsAction`.

## 5. Site Map & Doc Mode (`/registry-index`)
- **Navigation Access**: Accessible via Admin Dashboard / Footer; the top-right header profile dropdown (`src/components/docu-extract-header.tsx`) keeps **Admin Dashboard**, **My Profile**, **System Settings**, and **Logout** without the **All Website Pages** entry.
- **Collapsible Hierarchy**: The main **Site Map** heading banner, top-level sections (**System Info & Data Maps**, **All Website Pages**, **Operational User Guides**), and individual module sub-content cards expand and collapse individually or via global **Expand All / Collapse All** controls.
- **Doc Mode Reader (`src/components/markdown-doc-viewer.tsx`, `src/app/registry-index/actions.ts`)**: Clicking any **Operational User Guide**, **System Info & Data Maps** spec, or module **Read Guide** button reads the corresponding Markdown file from `docs/` via `readRegistryDocAction` (traced into standalone builds via `outputFileTracingIncludes` in `next.config.js`) and displays it in a formatted **Doc Mode / Raw Markdown** reader with Copy, Prev/Next Doc navigation, and direct route links.

## 6. Public Home, Filtering & Visual Polish
- **Home Hero & Navigation (`src/app/page.tsx`)**: Highlights primary **Campaigns** and **Appeals** entry points with high-contrast bordered gradient CTAs and icon badges alongside `Donate Now`.
- **Searchable Multi-Select Filtering**: Shared `MultiSelectFilter` (`src/components/multi-select-filter.tsx`) paired with `cmdk` `data-[disabled=true]` rules (`src/components/ui/command.tsx`) supports mouse click, mobile touch tap, and keyboard `Enter` uniformly across Beneficiaries, Campaigns, Leads, and Donations filters.
- **Logo Motion (`animate-logo-flip`)**: Organization logos perform a 3D Y-axis flip every 3 seconds (`tailwind.config.js`, `globals.css`) across Header, Footer, Watermark, BrandedLoader, TempLogo, Organization Members, and on-screen Receipts (`print:animate-none`, honoring `prefers-reduced-motion`).

---
[**◄ Back to Index**](./README.md)