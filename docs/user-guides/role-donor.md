# Simple User Guide for Donors

**Who This Guide Is For:** Registered Donors & Contributors  
**App Version:** `2026.10.10.1`

---

## 1. Pages You Can See & Use & Every Field Explained
- **Donor Home (`/donor-portal`)**
  - *Total Verified Donations Card (Optional view):* Sums all donations confirmed by finance staff.
  - *Pending Checks Badge:* Shows UPI/Bank transfers waiting for bank verification.
- **My Donations & Receipts (`/donor-portal/donations`)**
  - *Search Bar / Category Filter (Optional):* Find gifts by Reference/UTR or Category (Zakat, Sadaqah, Lillah, Fitra, Fidiya, Monthly).
  - *Status Badge:* **Pending** (waiting check), **Verified** (confirmed & Receipt Ready), **Canceled**.
  - *View Receipt Button:* Opens printable official receipt (`/donor-portal/receipt/[donationId]`) showing Donor Name, PAN, Split & Cause.
- **Causes You Can Support (`/donor-portal/causes`)**
  - Shows **Urgent Appeals**, **Ongoing Campaigns & Appeals**, and **Completed Causes**, with accepted Charity Types badges.
- **Donate Now (`/donate`)**
  - *Your Name (Mandatory):* Legal or preferred name printed on receipts.
  - *10-Digit Mobile Number (Mandatory):* Matches your payment to your Donor Portal history.
  - *Email Address (Optional):* Receives email receipt alerts when enabled.
  - *Amount ₹ (Mandatory):* Total Rupee transfer amount.
  - *Charity Category (Mandatory):* Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, or Monthly Contribution (supports splitting).
  - *Allocate to Cause (Optional):* Support a specific Appeal/Campaign or General Pool.
  - *Payment Method (Mandatory):* UPI QR Code, Bank Transfer, or Online Gateway.
  - *UTR & Receipt Proof Image/PDF (Conditional):* Upload screenshot or PDF and click **Auto-Fill Details From Receipt**.
- **My Donor Profile & KYC (`/donor-portal/profile`)**
  - *Full Name, Mobile Number & Email (Mandatory):* Needed on receipts and sign-in.
  - *Residential Address & PAN Number (Optional):* Used on formal 80G tax receipts.
  - *UPI IDs & Bank Details (Optional):* Add the UPI handles you pay from (e.g. `name@okicici`) so future payments auto-link to you.
  - *Aadhaar Document Image/PDF (Optional):* Upload for KYC verification if requested.
- **Security Settings (`/donor-portal/settings`)**: *Current Password & New Password (Mandatory, min 6 chars)* to update your password.

## 2. What Happens After Editing & How Approval Works
- **Cannot Bypass:** Donors cannot bypass verification when editing profile details.
- **After Clicking "Submit for Approval":** Your existing saved details remain active while a **Pending Approval** banner appears on your profile.
- **When Approved by Admin:** Your new Phone, PAN, UPI IDs, Bank Account, or Aadhaar become active immediately on receipts and auto-matching, and the Pending banner clears.
- **When Rejected by Admin:** Your proposed edits are discarded cleanly and your earlier verified details stay unchanged.

## 3. How Image & PDF AI Scan Works (`/donate`)
1. Choose **UPI / QR Code** or **Bank Transfer**, then select a payment screenshot (**PNG / JPG / WebP**) or **PDF receipt**.
2. Click **Auto-Fill Details From Receipt (Image / PDF)**.
3. **What AI Extracts:** Amount (₹), Transaction / UTR ID, Payment Date, Method (`UPI`), App (`GPay`, `PhonePe`, `Paytm`, etc.), and Sender Name (if empty).
4. **Before Submitting:** Scanning only fills the screen boxes — double-check extracted values visually before clicking **Submit Donation**.
