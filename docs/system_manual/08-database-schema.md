# 8. Database Schema & Data Structure

This document provides a detailed technical breakdown of the Firestore database structure used by the Organization.

## 1. Core Collections

### `users`
Stores all staff and volunteer profiles.
- **Fields**:
  - `id`: (string) Firebase Auth UID.
  - `name`: (string) Full legal name.
  - `email`: (string) Primary contact email.
  - `phone`: (string) 10-digit mobile number.
  - `loginId`: (string) Unique ID for sign-in.
  - `userKey`: (string) System-generated ID.
  - `role`: (string) `'Super Admin'`, `'Admin'`, `'User'`, `'Donor'`, or `'Beneficiary'` (`Admin` grants full access to Campaigns, Leads, Donations, Donors, and Beneficiaries, with optional User Creation & System Settings toggles).
  - `status`: (string) 'Active' or 'Inactive'.
  - `permissions`: (object) Granular module access flags.
  - `organizationGroup`: (string) 'founder', 'finance', 'member', etc.
  - `organizationRole`: (string) Institutional title (e.g., 'Treasurer').
  - `idProofUrl`: (string) Link to ID document in Storage.

### `donors`
The primary registry of community contributors.
- **Fields**:
  - `name`: (string) Donor's full name.
  - `phone`: (string) Primary identifier for linking.
  - `upiIds`: (array) Known digital payment handles.
  - `bankDetails`: (array) Verified account info for transfers.
  - `status`: (string) 'Active' or 'Inactive'.
  - `notes`: (string) Internal history or preferences.

### `donations`
Financial records for every contribution.
- **Fields**:
  - `donorName`: (string) Recorded name.
  - `donorPhone`: (string) Recorded phone.
  - `donorId`: (string|null) Reference to a verified `donors` document.
  - `amount`: (number) Total value of the donation.
  - `typeSplit`: (array) Breakdown by category (Zakat, Sadaqah, etc.).
    - `category`: (string) Type of fund.
    - `amount`: (number) Value for this category.
    - `forFundraising`: (boolean) Does this count toward project goals?
  - `linkSplit`: (array) Allocation to specific initiatives (or `unallocated` pool when deallocated).
    - `linkId`: (string) Document ID of Campaign or Lead (or `'unallocated'`).
    - `caseId` / `linkCaseId`: (string, optional) Denormalized `Case ID` (`DDMMYYYYXX`) synced when links or Case IDs change.
    - `linkType`: (string) `'campaign'`, `'lead'`, or `'general'` (auto-inferred from `campaign_` / `lead_` prefixes on legacy rows).
    - `amount`: (number) Value allocated.
  - `status`: (string) `'Verified'`, `'Pending'`, or `'Canceled'`.
  - `transactions`: (array) Individual payment events with proof.

### `beneficiaries` (Master Registry)
The definitive list of verified aid recipients.
- **Fields**:
  - `name`: (string) Full name.
  - `isEligibleForZakat`: (boolean) Shariah-compliant eligibility flag.
  - `status`: (string) Master verification status (Verified, Hold, etc.).
  - `members`: (number) Total family size.
  - `idNumber`: (string) Aadhaar or government ID.

## 2. Initiative Collections

### `campaigns` & `leads`
Shared structure for community projects and individual cases.
- **Key Fields**:
  - `caseId`: (string) Globally unique 10-digit identifier in `DDMMYYYYXX` format (auto-sequenced across both `campaigns` and `leads`; editable with cascading updates).
  - `name`: (string) Project title.
  - `targetAmount`: (number) Ration Kit / direct initiative financial goal.
  - `collectedAmount`: (number) Reconciled goal-eligible collected total synced via `syncInitiativeCollectedTotals`.
  - `zakatAllocatedAmount`: (number) Sum of separate cash Zakat allocated across eligible beneficiaries in the initiative's sub-collection.
  - `allowedDonationTypes`: (array) Donation categories allowed to contribute toward the fundraising goal progress bar.
  - `status`: (string) `'Active'`, `'Upcoming'`, `'Completed'` (legacy `'Archived'` / `'Closed'` read-only aliases are normalized to `'Completed'` via Data Health).
  - `priority`: (string) `'Urgent'`, `'High'`, `'Medium'`, `'Low'`.
  - `publicVisibility`: (string) `'Published'`, `'Hold'`, `'Ready'`.
  - `itemCategories`: (array) Breakdown of required items and costs.
- **Sub-collections**:
  - `beneficiaries`: Specific list of recipients for this project. Includes `kitAmount`, `isEligibleForZakat`, `zakatAllocation` (separate cash Zakat), and `status` (`Given` / `Pending`).

### `purpose_backgrounds`
Shared registry of deduplicated header background images stored in Firebase Storage under `backgrounds/{Purpose}/...`.
- **Fields**:
  - `purpose`: (string) Normalized folder/purpose name (`Medical`, `Education`, `Ration`, `Relief`, `Wedding`, `Loan`, `Masjid`, `Dargah`, `General`).
  - `category`: (string|null) Optional campaign category mapping.
  - `label`: (string) Display label in the background selector.
  - `filename`: (string) Stored filename in `backgrounds/{Purpose}/`.
  - `storagePath`: (string) Full Cloud Storage object path.
  - `imageUrl`: (string) Reusable download URL linked by Campaigns & Appeals (`leads`).
  - `fileHash`: (string) SHA-256 hex digest used to avoid duplicate uploads of identical images.
  - `sourceType`: (string) `'upload'` or `'migration'`.
  - `migratedFromPaths`: (array, optional) Legacy per-record paths consolidated into this shared asset.
  - `usageCount`: (number) Reference counter incremented when linked or deduplicated.

## 3. Configuration & Metadata

### `settings`
- `branding`: Name, Logo URL, Hero content, component visibility.
- `payment`: Bank details, UPI ID, QR Code URL, registration info.
- `guidance`: Directory of external hospitals and NGOs.
- `donationInfo`: Educational content for charity types.

---
[**◄ Back to Index**](./README.md)
