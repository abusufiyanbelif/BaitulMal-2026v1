# Simple User Guide for Normal Users (Staff / Volunteers by Privileges)

**Who This Guide Is For:** Standard Team Members & Volunteers (`User` role)  
**App Version:** `2026.10.10.1`

---

## 1. How Privilege-Based Access Works
Your Dashboard (`/dashboard`) and menus show **only the modules and actions permitted by your Admin**:
- **View (`Read`):** Opens lists and detail views.
- **Add (`Create`):** Shows **Create / Add New** buttons.
- **Edit (`Update`):** Shows **Edit / Modify** and batch tools.
- **Delete (`Delete`):** Enables delete actions where granted.

*(Open **Page Guide -> My Privileges Guide** anytime in the top bar to see your exact live Yes/No permission table and every field on your allowed pages!)*

## 2. Key Pages & Mandatory vs Optional Fields (When Permitted)
- **Campaigns & Appeals (`/campaign-members`, `/leads-members`):**
  - *Mandatory:* Title, Story/Description, Case Number (`DDMMYYYYXX`), Purpose/Category, Target Amount (₹), Dates, Progress Status (`Upcoming/Active/Completed`), Authenticity (`Verified/Pending/Hold/Rejected`), Show on Website (`Hold/Ready/Published`), Allowed Charity Categories (+ Medical Disease/Seriousness when Medical).
  - *Optional:* Priority (`Urgent/High/Medium/Low`), Education Degree/Year/Semester, Purpose-filtered Cover Background (below Public Visibility), Public/Private Documents, Ration Tiers & Separate Cash Zakat.
- **Donations (`/donations`):**
  - *Mandatory:* Donor Name, Date, Amount (₹), Payment Method (`Online Payment/Cash/Check/Other`), Charity Category Split, Verification Status (`Pending/Verified/Canceled`).
  - *Optional / Conditional:* Donor Phone, Online App (`GPay/PhonePe/Paytm/etc.`), Reference UTR ID, Evidence Upload (Image/PDF), Sender UPI Handle, Receiver Details, Frequency (`One-Time/Monthly`), Linked Causes.
- **Donors & Beneficiaries (`/donors`, `/beneficiaries`):**
  - *Mandatory:* Full Name, 10-Digit Phone (+ Address, Verification Status & Zakat Eligibility on Beneficiaries).
  - *Optional:* Email, PAN, UPI IDs, Bank Accounts, Family Counts, Referral Source, ID/Aadhaar Image or PDF.

## 3. What Happens After Editing, Approval & How to Bypass
- **If Module Verification Is Disabled:** Edits save immediately.
- **If Verification Dialog Opens:** Shows side-by-side **Old -> New** changes and a Verifier list.
  - **Normal Submit:** Check at least the required number of Verifiers (`Need X more`), add an optional note, and click **Dispatch Request**. Your changes wait in `/verifications` without altering live data until approved.
  - **How to Bypass:** If the module Verification Mode is **Optional** — OR the Campaign/Appeal is already **Active** or **Completed** — click **Bypass & Apply** in the popup to save immediately. If Verification Mode is **Mandatory** (on Pending/Upcoming items or Mandatory modules), `Bypass & Apply` is hidden so another verifier must approve first.
- **When Approved in `/verifications`:** Once Quorum completes, changes go live, Case Numbers/Storage paths/linked Donations sync, and Campaign Goal bars recalculate. When Rejected, queued edits are discarded safely.

## 4. How Image & PDF AI Scan Works
- **Donations (`Scan Attachment (Image / PDF) With AI`):** Works on newly uploaded images/PDFs AND existing saved proofs. Fills Amount, UTR, Date, Payment Method, App, Sender/Receiver UPI, and auto-matches Donor by UPI/Name (1 match links Donor; multiple opens picker; 0 fills Donor Name if empty).
- **ID / Aadhaar Scan (`Donors / Beneficiaries`):** Works on new PNG/JPG/PDF files AND saved proofs. Fills Name, ID Type/Number, Aadhaar Number, DOB (`YYYY-MM-DD`), Gender & Address on screen only until you click Save.
