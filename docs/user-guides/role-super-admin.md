# Simple User Guide for Super Admins

**Who This Guide Is For:** Super Admins (`Super Admin` role)  
**App Version:** `2026.10.10.1`

---

## 1. Unrestricted Pages & Controls
Super Admins access every operational page above PLUS full administrative control over:
- **User & Role Management (`/users`, `/users/create`, `/users/[userId]`):**
  - *Mandatory User Fields:* Full Name, Email OR 10-Digit Phone, Login ID, User Key, Password (min 6 chars on create), Access Role, Account Status.
  - *Admin Role Popup:* Choosing **Admin** prompts checkboxes to grant/restrict optional **User Creation (`/users`)** and **System Settings (`/settings`)**.
  - *Expandable Permissions Matrix:* Expand Campaigns / Leads / Settings sub-modules cleanly for Standard Users.
- **All System Settings (`/settings/*`):** Branding (`/settings/app`), Official UPI/QR/Bank (`/settings/payment-gateways`), Themes (`/settings/viewport`), Mandatory Fields & Verification Modes (`/settings/campaign`, `lead`, `donation`, `beneficiary`, `donor`, `user`), Info/Guidance Pages, Notification Teams, Logs, and Migrations.
- **Data Health & Cloud Usage (`/settings/data-health`, `/settings/usage`):** Run scans, deduplicate shared Cover Images into Purpose folders, normalize legacy statuses to **Completed**, recalculate Campaign/Appeal totals, and monitor 5 GB Storage & quotas.

## 2. What Happens After Editing, Approval & How to Bypass
- **Per-Record Bypass:** Click **Bypass & Apply** inside Verification Request popups on Campaigns, Appeals, or any module set to **Optional** verification mode (automatically clears stale pending requests on Campaigns, Appeals & Donors).
- **System-Wide Bypass Policy (Settings):** In `/settings/campaign`, `lead`, `donation`, `beneficiary`, or `donor`, set **Verification Mode**:
  - **Mandatory:** Requires Quorum approval in `/verifications` (with Campaigns/Appeals becoming bypassable for Admins and on Active/Completed status).
  - **Optional:** Always enables **Bypass & Apply** alongside **Dispatch Request**.
  - **Disabled:** Saves edits immediately without opening the Verification Request dialog.
- **Post-Approval Cascade:** Approving Case Number changes renames Storage document folders (keeping shared `/backgrounds/{Purpose}/` covers intact), updates linked Donations, and recalculates Goal/Zakat totals automatically.

## 3. How Image & PDF AI Scan Works Across the Platform
- Powered across **Donations**, **Public Donate**, **Users**, **Donors**, **Beneficiaries**, and **AI Document Reader (`/extractor`)** for both **Images (PNG/JPG/WebP)** and **PDFs** (including previously stored Cloud Storage attachments).
- Automatically repairs missing PDF MIME types, compresses oversized (>2 MB) images, handles partial/front-only ID cards safely, displays real server errors in toasts on failure, and bypasses image resizing on `.pdf` uploads so documents stay intact.
