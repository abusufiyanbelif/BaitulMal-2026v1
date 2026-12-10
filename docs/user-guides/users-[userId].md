# User Guide: Team & User Access Management

**Who This Page Is For:** Super Admin & Permitted Admins  
**Page Location:** `/users/[userId]`  
**App Version:** `2026.10.10.1`

---

## 1. What This Page Does
Add and manage Super Admins, Admins, Staff Users, and linked Portal accounts, configure optional Admin User Creation rights, scan ID/Aadhaar proofs, and expand/collapse module permissions.

## 2. Mandatory vs Optional Fields (What to Fill)
- **Full Name, Email or Phone** _(Mandatory)_
  - **Choices / Examples:** Full Name + at least Email OR 10-digit Phone
  - **What it means:** Required to create and recover user login.
- **Login ID, User Key & Password** _(Mandatory)_
  - **Choices / Examples:** Lowercase Login ID, User Key, Password (min 6 chars on creation)
  - **What it means:** Login credentials for team access.
- **Access Role & Status** _(Mandatory)_
  - **Choices / Examples:** Super Admin, Admin (with User Creation popup), User (Standard), Donor, Beneficiary | Active / Inactive
  - **What it means:** Super Admin has all access; Admin covers Campaigns, Leads, Donations, Donors, Beneficiaries with optional User Creation.
- **Granular Module Permissions** _(Optional)_
  - **Choices / Examples:** Expand/Collapse parent modules (Campaigns, Leads, etc.) -> toggle Create/Read/Update/Delete
  - **What it means:** Fine-tune exact page access for Standard Users.
- **ID / Aadhaar Document (Image / PDF)** _(Optional)_
  - **Choices / Examples:** Image or PDF + Scan & Autofill
  - **What it means:** Auto-fills member name, ID number, DOB, and address from new or saved proofs.

## 3. Common Tasks (Step-by-Step)
### 1. Give Admin Role Without User Creation Rights
1. Open Member -> Organization tab -> pick Access Role = Admin.
2. In the popup dialog, uncheck "Allow User Creation / Management" if desired -> Confirm and Save.

## 4. Buttons You Will See on Screen
- **Back to Users**
- **Full Donor Workspace**
- **Initialize Donor Profile**
- **Full Beneficiary Workspace**
- **Initialize Beneficiary Profile**

## 5. How Totals & Privacy Rules Work
- Setting Status to Inactive blocks sign-in immediately.
- Super Admins always keep full emergency recovery access.

---
*Need quick help while working? Click the **Page Guide** button (or press `?`) in the top bar anytime.*
