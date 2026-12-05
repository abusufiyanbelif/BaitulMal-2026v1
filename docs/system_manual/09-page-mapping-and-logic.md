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
- **Management View (`/campaign-members`, `/leads-members`)**:
  - Divided into **Published** and **Internal Hub** sections, sorted by **Priority Weight** (`Urgent=4`, `High=3`, `Medium=2`, `Low=1`).
  - Cards display `Case ID` (`DDMMYYYYXX`) without exposing raw Firestore document IDs, and use shared `InitiativeGoalMeta` (`src/components/initiative-goal-meta.tsx`) to show the **`allowedDonationTypes`** feeding the progress bar alongside **`Total Collected (All Types)`**, **`Apart From Goal`** (non-goal Zakat & excluded categories), and **`Separate Zakat Cash · Combined`** (`targetAmount + zakatAllocatedAmount`).
- **Summary Editor (`/summary`)**:
  - **Logic**: Uploaded images and documents store under `{module}/{caseId}_{docId}/...` with `Case ID + Document ID` filenames; editing a `Case ID` cascades updates across linked donations, Storage folders/files, and audit logs.
  - **Documents**: Multiple files can be attached. Each has an `isPublic` flag controlling visibility on guest-facing pages.
  - **Ration Kit vs. Separate Cash Zakat**: `People Getting Help` displays both `Kit Unit Amount` / `Kit Total` and separate `Zakat Cash Given` / `Combined Aid` per beneficiary tier (including uncategorized fallback), while `How much we've collected` separates Ration Goal funds, Separate Zakat cash disbursements, and excluded pools (such as `Interest`).
- **Item List Manager**:
  - **Master Price List**: A dedicated category where unit prices are defined.
  - **Category Sync**: When a unit price changes in the "Master", all family categories automatically update their total costs based on quantity multipliers.

## 3. Donation & Donor Logic
- **Identity Resolution & Deallocation**:
  - **Linking / Unlinking / Relinking**: Donations can be linked to one or multiple initiatives, deallocated back to the `unallocated` general pool, or relinked cleanly while updating Storage paths/filenames (`Case ID + Donation ID + Donor ID + Donor Name`), `collectedAmount`, `zakatAllocatedAmount`, and dashboards in sync.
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

---
[**◄ Back to Index**](./README.md)