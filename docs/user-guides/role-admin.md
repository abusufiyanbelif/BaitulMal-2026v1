# Simple User Guide for Normal Admins

**Who This Guide Is For:** Organization Admins (`Admin` role)  
**App Version:** `2026.10.10.1`

---

## 1. Accessible Pages & Core Fields
Normal Admins have full operational access across **Campaigns**, **Appeals/Leads**, **Donations**, **Donors**, **Beneficiaries**, **Verifications**, and **Analytics** (plus **Users** or **Settings** if those optional checkboxes were enabled for your profile):
- **Campaigns (`/campaign-members`):** Title, Case Number, Category (`Ration/Relief/General/Medical/Education`), Target (₹), Dates, Progress Status, Authenticity, Show on Website, Allowed Charity Categories, Cover Gallery (below Visibility), Ration Tiers, and Beneficiaries/Zakat Cash.
- **Appeals / Leads (`/leads-members`):** Same core fields plus Purpose/Sub-Category, Medical Disease & Seriousness, Education Degree/Year/Semester, and Private/Public Proof Documents.
- **Donations (`/donations`):** Donor Name/Phone, Date, Amount (₹), Method/App, UTR, Image/PDF Evidence, Category Split, Cause Allocation Split, and Pending/Verified/Canceled status + Batch Multi-Select Bar.
- **Donors (`/donors`):** Name, Phone, Status, PAN, UPI IDs, Bank Details, and AI-scanned ID/Aadhaar KYC.
- **Beneficiaries (`/beneficiaries`):** Name, Phone, Address, Family Counts, Referral Source, KYC Status, Zakat Eligibility, Bank Details, and Repeat Beneficiaries oversight.
- **Verifications (`/verifications`):** Review pending edits in **My Tasks / Global Pipeline** and inspect **Audit History** table via **Review Audit**.

## 2. What Happens After Editing, Approval & How to Bypass
- **On Campaign Summary & Appeal Summary (`/summary`):** Admins ALWAYS see **Bypass & Apply** in the Verification Request popup (as well as whenever a Campaign/Appeal is Active or Completed unless Verification is Disabled). Clicking **Bypass & Apply** saves immediately and cleans up older pending approval requests on that item!
- **On Donations, Donors & Beneficiaries:**
  - If that module Verification Mode is **Disabled** -> saves immediately.
  - If **Optional** -> choose between **Dispatch Request** (multi-verifier review) or **Bypass & Apply** (immediate save).
  - If **Mandatory** -> you must pick Verifiers and click **Dispatch Request** so changes go through `/verifications`.
- **When Approved in `/verifications`:** Once required Quorum votes approve, edits commit, Case Number changes rename linked Donation tags & document folders automatically, Goal totals recalculate, and the record logs permanently in **Audit History**. When Rejected, the live record stays unchanged.

## 3. How Image & PDF AI Scan Works
- **Donation Receipt Scan:** Works on newly attached screenshots/PDFs OR already-stored proofs. Auto-populates controlled **Payment Method (`Online Payment`)** & **Online Gateway/App** dropdowns, Amount, UTR, Date, UPI handles, Receiver bank details, and links Donors by UPI/Name (or fills Sender Name if unmatched).
- **ID & Aadhaar Scan (`Donors / Beneficiaries / Users`):** Works on new or existing Images & PDFs via **Scan ID Artifact** and **Scan Aadhaar & Autofill**, handling front-only IDs and `DD/MM/YYYY` -> `YYYY-MM-DD` date normalization. Nothing updates permanently until saved!
