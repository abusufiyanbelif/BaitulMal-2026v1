# 7. Storage & File Management

This guide explains how files are organized in Firebase Storage for the DocuExtract application. Understanding this structure is important for managing files manually and for debugging any storage-related issues.

## Table of Contents

-   [Folder Structure Philosophy](#folder-structure-philosophy)
-   [Detailed Folder Layout](#detailed-folder-layout)
-   [A Note on Migration](#a-note-on-migration)

## Folder Structure Philosophy

The storage bucket is organized hierarchically, following a simple principle: **all files related to a specific document in Firestore are stored in a folder named after that document's ID.**

This approach provides several key benefits:

*   **Security**: It allows us to write clear and efficient Firebase Storage Security Rules. For example, we can easily write a rule that says "a user can only access files inside the `users/{userId}` folder that matches their own user ID".
*   **Organization**: It keeps the storage bucket clean and makes it easy to find files related to a specific campaign, lead, or user.
*   **Data Integrity**: When a campaign or user is deleted, it's straightforward to locate and delete their associated folder in Storage, preventing orphaned files.

## Detailed Folder Layout

Here is a breakdown of the folder structure used by the application:

### `/settings/`

*   `/settings/logo`: Stores the main application logo uploaded in the App Settings.
*   `/settings/payment_qr`: Stores the UPI/Payment QR code.
    *   **Permissions**: Publicly readable, but only writable by Admins.

### `/users/{userId}/`

This folder contains all files specific to a single user.

*   `/users/{userId}/id_proof.png`: Stores the ID proof document for the user profile.
    *   **Permissions**: Only readable and writable by the user with the matching `{userId}` or an Admin.

### `/backgrounds/{purposeFolder}/` (Shared Purpose Background Gallery)

*   `/backgrounds/{purposeFolder}/{purposeFolder}_{timestamp}_{slug}.png`: Shared, reusable header background images organized by normalized **Purpose / Category** (`Medical`, `Education`, `Ration`, `Relief`, `Wedding`, `Loan`, `Masjid`, `Dargah`, `General`, etc.).
*   **Deduplication & Reuse**: Client uploads via `uploadPurposeBackgroundAsset` (`src/lib/background-gallery.ts`) and legacy migrations in `src/app/settings/data-health/actions.ts` hash image bytes (SHA-256) and index each shared image in the Firestore `purpose_backgrounds` collection so multiple Appeals or Campaigns link to the exact same shared background URL instead of storing duplicate copies.
    *   **Permissions**: Publicly readable (`allow read: if true;`), writable by active staff (`isStaff()`), and protected from case-ID folder renames (`renameStorageFolderAction` preserves shared `/backgrounds/...` assets).

### `/campaigns/{caseId}_{campaignId}/` (with legacy fallback `/campaigns/{campaignId}/`)

*   `/campaigns/{caseId}_{campaignId}/documents/{caseId}_{campaignId}_{documentName}`: Stores supporting documents uploaded for the campaign, embedding `Case ID + Document ID`.
*   **Header Background**: Campaigns now link to local registry images (`/defaults/images/...`) or shared `/backgrounds/{Purpose}/...` images indexed in `purpose_backgrounds` (legacy per-record `{caseId}_{campaignId}_background.png` files are automatically moved and deduplicated into `/backgrounds/{Purpose}/...` by Data Health).
    *   **Permissions**: Read access is granted if the campaign is "Published" or if the user has read permissions. Write access is for Admins or users with update permissions for campaigns.

### `/leads/{caseId}_{leadId}/` (with legacy fallback `/leads/{leadId}/`)

*   `/leads/{caseId}_{leadId}/documents/{caseId}_{leadId}_{documentName}`: Stores supporting documents uploaded for the lead, embedding `Case ID + Document ID`.
*   **Header Background**: Leads/Appeals now link to local registry images (`/defaults/images/...`) or shared `/backgrounds/{Purpose}/...` images indexed in `purpose_backgrounds` (legacy per-record `{caseId}_{leadId}_background.png` files are automatically moved and deduplicated into `/backgrounds/{Purpose}/...` by Data Health).
    *   **Permissions**: Similar to campaigns, access is tied to the lead's visibility and user permissions.

### `/beneficiaries/{beneficiaryId}/`

*   `/beneficiaries/{beneficiaryId}/{timestamp}.png`: Stores the ID proof document for a beneficiary from the master list. The timestamp ensures file name uniqueness if it's re-uploaded.
    *   **Permissions**: Writable by any signed-in user (when adding a beneficiary), but read access is restricted to users with beneficiary read permissions.

### `/donations/{caseIdsTag}_{donationId}/` (or `unallocated_{donationId}`)

*   Managed centrally via `src/lib/storage-path.ts` (`buildDonationStoragePath` & `buildDonationFilePrefixToken`) and server-side rename helpers in `src/lib/storage-server.ts` / `src/app/donations/actions.ts`.
*   **Filenames**: Embed **`Case ID(s) + Donation ID + Donor ID + Donor Name`** (`{caseIdsTag}_{donationId}_{donorId}_{donorName}_{filename}`), using `unallocated` when unlinked and `unmapped` when no donor profile is linked.
*   **Automatic Sync on Changes**: Whenever a donation is linked, unlinked, relinked to another initiative/donor, or an initiative's `Case ID` changes, Storage objects are automatically moved/renamed and transaction `screenshotUrl` / `documents` URLs in Firestore are updated in lockstep.
    *   **Permissions**: Writable by the user who uploaded it. Read access is restricted to users with donation read permissions.

## Storage & Case ID Synchronization Migration

Because historical uploads used `{docId}/...` or raw timestamps without `Case ID` / `Donor` identity tokens, run:

```bash
npm run db:migrate-storage
```

(`scripts/migrate-case-ids-and-storage.ts`) or use **Settings -> Data Health** (**Migrate Storage Folders (Case ID)** or **Run Health Scan -> Auto-Fix**) to migrate/rename legacy Storage folders and filenames, move & SHA-256 deduplicate legacy per-record cover images into `/backgrounds/{Purpose}/...` (`purpose_backgrounds`), and reconcile all Firestore URLs.

---

[**◄ Back to Index**](../README.md)
