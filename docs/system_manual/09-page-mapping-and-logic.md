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
  - **Calculation**: Only `Verified` donations matching the initiative's `allowedDonationTypes` impact goal progress bars (`forFundraising !== false` required for `Zakat`).
  - **Zakat Surplus**: Family Zakat disbursements (`zakatAllocated`) draw from total received Zakat (`amountsByCategory.Zakat`) first before dipping into goal-flagged Zakat (`Math.min(zakatForGoal, Math.max(0, totalZakatReceived - zakatAllocated))`, only counted in Goal when `'Zakat'` is enabled in `allowedDonationTypes`).
  - **Organization Goal Summary (`/donations/summary`)**: Keeps `totalLinkedAmount` (Linked & Unlinked Board) separate from `totalRaisedForGoals` (computed per initiative via `computeInitiativeCollectedBreakdown` + `resolveInitiativeDisplayCollected`).

## 4. Beneficiary Vetting
- **Registry Filter**:
  - Advanced filtering by **Referral Source**, **Verification Status**, and **Date Range**.
- **Batch Sync**:
  - Staff can select multiple recipients and bulk-update statuses (e.g., marking 50 families as "Given" after a distribution event).

## 5. Public Home, Filtering & Visual Polish
- **Home Hero & Navigation (`src/app/page.tsx`)**: Highlights primary **Campaigns** and **Appeals** entry points with high-contrast bordered gradient CTAs and icon badges alongside `Donate Now`.
- **Searchable Multi-Select Filtering**: Shared `MultiSelectFilter` (`src/components/multi-select-filter.tsx`) paired with `cmdk` `data-[disabled=true]` rules (`src/components/ui/command.tsx`) supports mouse click, mobile touch tap, and keyboard `Enter` uniformly across Beneficiaries, Campaigns, Leads, and Donations filters.
- **Logo Motion (`animate-logo-flip`)**: Organization logos perform a 3D Y-axis flip every 3 seconds (`tailwind.config.js`, `globals.css`) across Header, Footer, Watermark, BrandedLoader, TempLogo, Organization Members, and on-screen Receipts (`print:animate-none`, honoring `prefers-reduced-motion`).

---
[**◄ Back to Index**](./README.md)