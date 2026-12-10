const fs = require('fs');
const path = require('path');

const REGISTRY_FILE = path.join(__dirname, '../src/lib/registry-index.json');
const GUIDES_DIR = path.join(__dirname, '../docs/user-guides');
const HISTORY_DIR = path.join(__dirname, '../docs/user-guides/history');
const VERSION_FILE = path.join(__dirname, '../src/lib/version.json');

/**
 * Clean, human-readable guide templates keyed by route pattern so every UI user
 * (Donors, Beneficiaries, Visitors, Volunteers, Staff, and Admins) gets plain-English instructions
 * with explicit Mandatory vs Optional fields, allowed values, and real step-by-step use cases.
 */
const ROUTE_GUIDE_PROFILES = [
  {
    match: (r) => r === '/' || r === '/home' || r === '/public',
    title: 'Home Page',
    audience: 'Everyone (Donors, Beneficiaries & Visitors)',
    summary: 'Welcome page of Baitulmal Samajik Sanstha (Solapur). Explore urgent appeals, community campaigns, live transparency numbers, or jump straight to Donate Now and Member/Portal Login.',
    fields: [
      { name: 'Quick Action Buttons', required: 'Optional', values: 'Campaigns, Appeals, Donate Now', meaning: 'Highlighted buttons right at the top to jump straight to open drives or make a donation.' },
    ],
    useCases: [
      { title: 'Make a Donation or Check Open Appeals', steps: ['Click "Campaigns" or "Appeals" in the top banner, or click "Donate Now".', 'Read the case details and click Donate to submit your contribution.'] },
      { title: 'Sign in as a Donor, Beneficiary, or Staff Member', steps: ['Click "Login / Sign In" in the top bar.', 'Donors & Beneficiaries use Portal Login; organization staff use Team Login.'] },
    ],
    rules: ['Only Verified campaigns and appeals marked Live on Website appear on public pages.', 'Private beneficiary details (phone numbers and Aadhaar cards) are never shown publicly.'],
  },
  {
    match: (r) => r === '/donate',
    title: 'Public Donation Form',
    audience: 'Donors & Well-Wishers',
    summary: 'Submit a Zakat, Sadaqah, Lillah, Fitra, Fidiya, or general charity payment via UPI QR, Bank Transfer, or Online Payment and upload your receipt image or PDF for automatic scanning.',
    fields: [
      { name: 'Your Name', required: 'Mandatory', values: 'Minimum 2 letters (e.g. Ayesha Shaikh)', meaning: 'Printed on your official donation receipt.' },
      { name: 'Mobile Number', required: 'Mandatory', values: '10-digit mobile number', meaning: 'Matches your payment to your Donor Portal account so all receipts stay together.' },
      { name: 'Email Address', required: 'Optional', values: 'Valid email address', meaning: 'Used if you want receipts or updates sent to email.' },
      { name: 'Total Amount (₹)', required: 'Mandatory', values: 'Positive number in Rupees (e.g. 1000)', meaning: 'Total amount transferred.' },
      { name: 'Charity Category', required: 'Mandatory', values: 'Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, Monthly Contribution', meaning: 'Tell us how your charity should be used; you can split one payment across multiple categories.' },
      { name: 'Allocate to Campaign / Appeal', required: 'Optional', values: 'Specific Appeal/Campaign or General Unallocated Pool', meaning: 'Direct your money toward a particular hospital bill, student fee, ration drive, or general charity.' },
      { name: 'Payment Method', required: 'Mandatory', values: 'UPI / QR Code, Bank Transfer (NEFT/IMPS), Online Gateway (when active)', meaning: 'Select how you paid and follow the displayed QR code or Trust bank details.' },
      { name: 'Transaction Reference ID (UTR) & Receipt Screenshot/PDF', required: 'Conditional', values: '12-digit UTR/Ref ID + JPG/PNG/PDF proof', meaning: 'After selecting your screenshot or PDF, click "Auto-Fill Details From Receipt" to read Amount, UTR, Date, and App automatically.' },
    ],
    useCases: [
      { title: 'Pay by UPI QR and Auto-Fill Your Receipt', steps: ['Enter Name, Phone, Amount, and Charity Category.', 'Scan the official UPI QR code on screen and complete payment in GPay/PhonePe/Paytm.', 'Upload the payment screenshot or PDF receipt and click "Auto-Fill Details From Receipt (Image / PDF)".', 'Confirm the extracted UTR and click Submit Donation.'] },
    ],
    rules: ['New payments start as "Pending" while our team verifies the UTR against the bank statement.', 'Once marked "Verified", your donation adds to the Campaign/Appeal progress bar and your official receipt becomes ready in Donor Portal.'],
  },
  {
    match: (r) => r.startsWith('/campaign-public'),
    title: 'Public Campaigns Directory & Details',
    audience: 'Everyone (Donors & Visitors)',
    summary: 'Browse active and completed community drives (Ramadan Ration, Relief, Medical, Education), view progress totals, and support any live campaign.',
    fields: [
      { name: 'Sections Shown', required: 'Optional', values: 'Urgent Campaigns, Ongoing Campaigns, Completed Campaigns (by Year & Month)', meaning: 'Helps donors focus on active needs while inspecting finished campaigns for full transparency.' },
    ],
    useCases: [
      { title: 'Inspect Goal Progress & Donate', steps: ['Click any Campaign card to read full details and allowed charity categories (Zakat/Sadaqah/etc.).', 'Click "Donate" to support that specific drive.'] },
    ],
    rules: ['Goal progress bars only count "Verified" donations belonging to the allowed charity types for that campaign.'],
  },
  {
    match: (r) => r.startsWith('/leads-public'),
    title: 'Public Help Appeals Directory & Details',
    audience: 'Everyone (Donors & Visitors)',
    summary: 'Explore verified individual & family appeals (Hospital Bills, Operations, Medicines, School/College Fees, Ration Aid) sorted with Urgent requests at the top.',
    fields: [
      { name: 'Appeal Sections', required: 'Optional', values: 'Urgent Appeals, Ongoing Appeals, Completed Appeals (with Year & Month counts)', meaning: 'Completed Appeals show how many cases were closed each Year and Month.' },
    ],
    useCases: [
      { title: 'Review Verification Proofs & Contribute', steps: ['Open any Appeal card to inspect the need, hospital/fee documents approved for public view, and remaining target.', 'Click "Donate Now" to link your gift directly to that family appeal.'] },
    ],
    rules: ['All appeals shown here have passed organization verification; personal phone numbers and Aadhaar cards remain private.'],
  },
  {
    match: (r) => r.startsWith('/portal-login') || r.startsWith('/portal-register') || r === '/login',
    title: 'Sign In / Portal Registration',
    audience: 'Donors, Beneficiaries & Team Members',
    summary: 'Sign in safely to view your Donor receipts, track Beneficiary aid status, or access Team/Admin workspace tools.',
    fields: [
      { name: 'Sign-In Mode', required: 'Mandatory', values: 'Donor Login, Beneficiary Login, or Staff/Admin Login', meaning: 'Pick the tab matching your account type.' },
      { name: 'Phone / Email / Login ID & Password', required: 'Mandatory', values: 'Registered phone number, email, or team Login ID + Password (min 6 characters)', meaning: 'Use your registered credentials to unlock your private dashboard.' },
    ],
    useCases: [
      { title: 'Sign in as a Donor or Beneficiary', steps: ['Choose the Donor or Beneficiary tab on Portal Login.', 'Enter your registered Mobile Number or Email and Password, then click Sign In.'] },
    ],
    rules: ['Inactive accounts cannot sign in until reactivated by an Admin.', 'If Donor or Beneficiary login is turned off temporarily in Settings, a clear maintenance notice is shown.'],
  },
  {
    match: (r) => r === '/donor-portal',
    title: 'Donor Portal — Dashboard',
    audience: 'Registered Donors',
    summary: 'Your personal giving home. See your total verified donations, check any pending payments, and open quick links to receipts and open appeals.',
    fields: [
      { name: 'Portal Menu', required: 'Optional', values: 'Dashboard, My Donations, Active Causes, My Profile, Security Settings', meaning: 'Navigate between your past receipts, active causes, and KYC/UPI settings.' },
    ],
    useCases: [
      { title: 'Check how much you have donated and view receipts', steps: ['Read your summary totals at the top of the screen.', 'Click "My Donations" to download or print any Verified receipt.'] },
    ],
    rules: ['Only Verified donations are included in your confirmed lifetime total and downloadable receipts.'],
  },
  {
    match: (r) => r === '/donor-portal/donations' || r.startsWith('/donor-portal/receipt'),
    title: 'Donor Portal — My Donations & Official Receipts',
    audience: 'Registered Donors',
    summary: 'View every donation linked to your Donor account, check whether each transaction is Pending or Verified, and open printable official receipts.',
    fields: [
      { name: 'Verification Status', required: 'Optional', values: 'Verified (Receipt Available), Pending, Canceled', meaning: 'Pending payments wait up to 24–48 hours for bank confirmation.' },
      { name: 'Search / Filter', required: 'Optional', values: 'Category (Zakat / Sadaqah / etc.), Date, Reference ID', meaning: 'Find a specific donation quickly.' },
    ],
    useCases: [
      { title: 'Download a PDF Receipt', steps: ['Locate any Verified row in your list.', 'Click "View Receipt" -> click "Print / Download" -> choose "Save as PDF".'] },
    ],
    rules: ['If you paid using a UPI ID saved in your Profile, staff can auto-match that payment directly to your list.'],
  },
  {
    match: (r) => r === '/donor-portal/causes',
    title: 'Donor Portal — Causes You Can Support',
    audience: 'Registered Donors',
    summary: 'Discover verified Community Campaigns and urgent individual Appeals ready for Zakat, Sadaqah, or Lillah support.',
    fields: [
      { name: 'Allowed Charity Types Badge', required: 'Optional', values: 'Zakat, Sadaqah, Lillah, Fitra, Fidiya', meaning: 'Tells you immediately if a cause accepts Zakat funds.' },
    ],
    useCases: [
      { title: 'Donate to a verified cause', steps: ['Pick an open appeal or campaign card, review its target and progress, and click Donate.'] },
    ],
    rules: ['Only Verified and Live causes appear here alongside Completed transparency summaries.'],
  },
  {
    match: (r) => r === '/donor-portal/profile' || r === '/donor-portal/settings',
    title: 'Donor Portal — My Profile, PAN, UPI & Security',
    audience: 'Registered Donors',
    summary: 'Keep your name, phone number, email, address, PAN number, UPI IDs, and Aadhaar document up to date so donations match accurately and receipts carry the right details.',
    fields: [
      { name: 'Full Name, Phone & Email', required: 'Mandatory', values: 'Legal Name, 10-digit Phone, Valid Email', meaning: 'Used on official receipts and account sign-in.' },
      { name: 'PAN Number (for 80G / Tax Records)', required: 'Optional', values: '10-character PAN (e.g. ABCDE1234F)', meaning: 'Add if you need your PAN printed on donation receipts.' },
      { name: 'UPI IDs & Bank Details', required: 'Optional', values: 'UPI handle (e.g. name@okaxis), Bank Account / IFSC', meaning: 'Saves the handles you pay from so incoming donations auto-link to you.' },
      { name: 'Aadhaar Document Upload', required: 'Optional', values: 'Image or PDF file', meaning: 'Submitted for brief Admin approval before updating official KYC.' },
    ],
    useCases: [
      { title: 'Update your PAN or add a UPI ID', steps: ['Click "Edit Profile", enter your PAN or UPI handle, and click Save Update Request.', 'Once approved by Admin, receipts and auto-matching use your updated info.'] },
    ],
    rules: ['Profile changes submitted by Donors may go through quick verification to protect your account records.'],
  },
  {
    match: (r) => r.startsWith('/beneficiary-portal'),
    title: 'Beneficiary Portal — Aid Status & My Profile',
    audience: 'Registered Beneficiaries',
    summary: 'Check all help campaigns/appeals linked to your family, view Ration Kit or Cash Zakat amounts assigned to you, check whether delivery is Pending or Given, and keep your KYC/bank details updated.',
    fields: [
      { name: 'Full Name, Mobile Number & Address', required: 'Mandatory', values: 'Full Name, 10-digit Mobile, Home Address', meaning: 'Needed so volunteers can contact and visit your household cleanly.' },
      { name: 'Family Count & Occupation', required: 'Optional', values: 'Total Members, Earning Members, Male / Female count, Occupation', meaning: 'Used to assign the right Ration Kit family tier and check need.' },
      { name: 'Bank Account / UPI & Aadhaar Card', required: 'Conditional', values: 'Bank Name / Account / IFSC, UPI ID, Aadhaar Image or PDF', meaning: 'Required when direct financial aid transfer or Zakat verification is needed.' },
      { name: 'Delivery Status (Read-Only)', required: 'Optional', values: 'Pending / Given', meaning: '"Given" confirms that the kit or aid amount has been delivered.' },
    ],
    useCases: [
      { title: 'Check whether your Ration Kit or aid is ready', steps: ['Sign in to Beneficiary Portal.', 'View the Assistance cards on your home screen to check amounts and "Pending" vs "Given" status.'] },
      { title: 'Update your family size, phone, or bank account', steps: ['Go to "My Profile" -> click "Edit Profile" -> make your edits -> submit for verification.'] },
    ],
    rules: ['Your personal phone number, bank account, and Aadhaar proof stay strictly confidential and are never published on public pages.'],
  },
  {
    match: (r) => r === '/dashboard',
    title: 'Team Command Center (Dashboard)',
    audience: 'Organization Staff, Volunteers & Admins',
    summary: 'Central operational home screen showing live organization totals, pending approval counts, urgent appeals, and shortcuts to every permitted module.',
    fields: [
      { name: 'Quick Access Module Cards', required: 'Optional', values: 'Campaigns, Appeals, Donations, Donors, Beneficiaries, Users, Verifications, Analytics, Settings', meaning: 'Cards appear automatically based on your assigned Role and Permissions.' },
    ],
    useCases: [
      { title: 'Start daily review', steps: ['Check Pending Verifications at the top.', 'Open Appeals or Donations that need confirmation today.'] },
    ],
    rules: ['Super Admin sees all controls; Standard Admins see operational modules (with User Management & System Settings controlled by optional checkboxes).'],
  },
  {
    match: (r) => r.startsWith('/campaign-members'),
    title: rTitleCampaign,
    audience: 'Organization Staff & Admins',
    summary: 'Manage community fundraising Campaigns: organize Live, Ready to Publish, On Hold, Rejected, and Completed (Year & Month) drives, edit Ration Kit tiers, record beneficiary aid/Zakat cash, and verify linked donations in bulk.',
    fields: [
      { name: 'Campaign Title & Description', required: 'Mandatory', values: 'Clear campaign title and summary', meaning: 'Displayed internally and on the public website.' },
      { name: 'Case Number', required: 'Mandatory', values: 'Auto DDMMYYYYXX or custom unique code', meaning: 'Uniquely identifies the campaign across linked donations and documents.' },
      { name: 'Category', required: 'Mandatory', values: 'Ration, Relief, General, Medical, Education', meaning: 'Filters matching cover artwork automatically.' },
      { name: 'Target Amount (₹) & Dates', required: 'Mandatory', values: 'Target amount in Rupees + Start/End Date', meaning: 'Sets the progress bar target.' },
      { name: 'Progress Status', required: 'Mandatory', values: 'Upcoming, Active, Completed', meaning: 'Tracks whether the campaign is planned, live, or finished.' },
      { name: 'Verification / Authenticity Status', required: 'Mandatory', values: 'Pending Verification, Verified, On Hold, Need More Details, Rejected', meaning: 'Only Verified campaigns can publish live.' },
      { name: 'Show on Public Website', required: 'Mandatory', values: 'Hold (Hidden), Ready to Publish, Published (Live)', meaning: 'Controls public visibility.' },
      { name: 'Allowed Charity Categories', required: 'Mandatory', values: 'Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, Monthly Contribution', meaning: 'Only Verified donations matching these categories add to the Goal progress bar.' },
      { name: 'Header Cover & Proof Documents', required: 'Optional', values: 'Shared Category Gallery, Custom Cover Image, Public/Private Attachments', meaning: 'Positioned below Website Visibility; shared images avoid duplicate uploads.' },
    ],
    useCases: [
      { title: 'Publish a Verified Campaign', steps: ['Open Summary -> confirm Authenticity = Verified and Status = Active/Upcoming.', 'Set Show on Public Website = Published and pick a cover image below it -> Save.'] },
      { title: 'Verify or Unlink Multiple Donations at Once', steps: ['Open Donations tab -> check multiple rows.', 'Use the top selection bar to Auto-Map Donors, Verify Selection, or Unlink from Campaign / All Causes.'] },
    ],
    rules: ['Only Verified donations matching Allowed Charity Categories count toward Goal Progress.', 'Separate Cash Zakat given to families is deducted cleanly from Zakat goal surplus so totals never double-count.'],
  },
  {
    match: (r) => r.startsWith('/leads-members'),
    title: rTitleAppeal,
    audience: 'Organization Staff & Admins',
    summary: 'Manage individual family Help Appeals (Hospital Bills, Operations, Medicines, School/College Fees, Utility Bills, Ration): separate Hold/Rejected/Completed sections, itemized costs, recipients, and multi-select donations.',
    fields: [
      { name: 'Appeal Title & Case Number', required: 'Mandatory', values: 'Clear headline + Auto DDMMYYYYXX Case Number', meaning: 'Identifies the appeal across donations and public pages.' },
      { name: 'Purpose & Category', required: 'Mandatory', values: 'Medical (Surgery/Medication/Hospital Bill/Doctor Fees), Education (School/College/Books), Relief (Ration/Utility Bill), General', meaning: 'Unlocks Medical or Education sub-fields and auto-suggests matching cover images.' },
      { name: 'Medical Disease & Seriousness', required: 'Conditional', values: 'High / Moderate / Low + Disease keyword (e.g. Heart, Kidney, Child Operation, Medicine)', meaning: 'Required when Purpose is Medical.' },
      { name: 'Education Degree / Year / Semester', required: 'Conditional', values: 'SSC to MBBS/B.Pharm/M.E., Year, Semester', meaning: 'Shown when Purpose is Education.' },
      { name: 'Target Amount (₹), Dates & Allowed Categories', required: 'Mandatory', values: 'Rupee target + Start Date + Zakat/Sadaqah/Lillah selection', meaning: 'Defines the fundraising goal and permitted funds.' },
      { name: 'Progress, Authenticity & Website Visibility', required: 'Mandatory', values: 'Status (Upcoming/Active/Completed) + Authenticity (Verified/Pending/Hold/Rejected) + Visibility (Hold/Ready/Published)', meaning: 'Only Verified + Published appeals show publicly; Hold/Rejected stay separated in team sections.' },
      { name: 'Cover Background & Proof Documents', required: 'Optional', values: 'Purpose-filtered Gallery, Custom Photo, Hospital/Fee Docs (Public/Private flag)', meaning: 'Keep sensitive IDs/phone numbers Private when publishing.' },
    ],
    useCases: [
      { title: 'Create a Medical Surgery or Medicine Appeal', steps: ['Fill Title, Date, Target Amount, and Purpose = Medical.', 'Pick Category (e.g. Surgery or Medication), Seriousness, and Disease name.', 'Choose Allowed Categories, Authenticity, Website Visibility, and a matched cover image below it -> Save.'] },
      { title: 'Manage Linked Donations or Recipients in Bulk', steps: ['Open the Appeal Donations or Beneficiaries tab -> check multiple rows -> apply Verify, Map Donor, Unlink, or Aid Status = Given.'] },
    ],
    rules: ['Completed appeals show Monthly and Yearly counts on both team and public pages.', 'Only Verified donations matching Allowed Categories count toward the goal bar.'],
  },
  {
    match: (r) => r.startsWith('/donations'),
    title: 'Donations Registry & Financial Ledger',
    audience: 'Finance Staff & Admins',
    summary: 'Record incoming donations, scan payment screenshots or PDFs with AI to auto-fill Amount/UTR/Date/App, split payments across multiple categories or causes, link Donors, and verify in bulk.',
    fields: [
      { name: 'Donor Name & Phone Number', required: 'Mandatory', values: 'Donor Name (Mandatory), 10-digit Phone (Optional / Recommended)', meaning: 'Identifies who gave the gift and links it to their Donor Portal.' },
      { name: 'Donation Date & Amount (₹)', required: 'Mandatory', values: 'Transfer date + Amount > ₹0', meaning: 'Core financial values for reporting and receipts.' },
      { name: 'Payment Method & App/Bank', required: 'Mandatory', values: 'Online Payment (GPay/PhonePe/Paytm/Amazon Pay/WhatsApp Pay/Bank Transfer), Cash, Check, Other', meaning: 'Updates automatically when you use "Scan Attachment (Image / PDF) With AI".' },
      { name: 'Reference ID (UTR) & Receipt Attachment', required: 'Conditional', values: 'UTR/Ref ID + JPG/PNG/PDF proof', meaning: 'Upload receipt photo or PDF and click "Scan Attachment With AI" to auto-fill transaction details.' },
      { name: 'Charity Category Split', required: 'Mandatory', values: 'Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, Monthly Contribution', meaning: 'Split 1 donation across multiple categories if needed.' },
      { name: 'Allocate to Causes (Campaign / Appeal / General)', required: 'Optional', values: 'Specific Campaign/Appeal or General Unallocated', meaning: 'Assign funds immediately or hold in General Pool.' },
      { name: 'Verification Status', required: 'Mandatory', values: 'Pending, Verified, Canceled', meaning: 'Verified adds money to progress bars and generates Donor receipts.' },
    ],
    useCases: [
      { title: 'Auto-Fill a Donation from a Payment Screenshot or PDF', steps: ['Click Record Donation -> upload the receipt screenshot or PDF.', 'Click "Scan Attachment (Image / PDF) With AI" to fill Amount, Date, UTR, App, and match the Donor.', 'Verify Charity Category and Linked Cause -> Save.'] },
      { title: 'Verify or Link Multiple Donations at Once', steps: ['Check multiple rows in the Donations table.', 'Use the batch bar to Auto-Map Donors, Allocate to Cause, Unlink, or Verify Selection.'] },
    ],
    rules: ['Only Verified donations count in campaign goals, analytics, and Donor receipts.', 'Changing Verification or Linked Cause recalculates all connected Campaign and Appeal totals automatically.'],
  },
  {
    match: (r) => r.startsWith('/donors'),
    title: 'Donors Registry & Profiles',
    audience: 'Organization Staff & Admins',
    summary: 'Manage donor profiles, contact details, PAN numbers, known UPI IDs and bank accounts (used to auto-match incoming payments), and AI-scanned Aadhaar/ID KYC documents.',
    fields: [
      { name: 'Full Name & 10-digit Mobile Number', required: 'Mandatory', values: 'Legal/Preferred Name + 10-digit Phone', meaning: 'Core identity details printed on receipts.' },
      { name: 'Account Status', required: 'Mandatory', values: 'Active / Inactive', meaning: 'Active accounts can use Donor Portal.' },
      { name: 'Email, Address & PAN Number', required: 'Optional', values: 'Email, Residential Address, 10-char PAN', meaning: 'Helpful for 80G tax receipts and notifications.' },
      { name: 'UPI IDs & Bank Accounts', required: 'Optional', values: 'e.g. donor@upi + Bank/Account/IFSC', meaning: 'Saving payment handles lets Donations Auto-Map match future transfers automatically.' },
      { name: 'ID Proof & Aadhaar Document (Image / PDF)', required: 'Optional', values: 'Image or PDF + Scan & Autofill button', meaning: 'Upload new or scan existing Aadhaar/ID document to auto-fill Name, ID Number, DOB, Gender, and Address.' },
    ],
    useCases: [
      { title: 'Add or Update a Donor by Scanning Aadhaar / ID', steps: ['Open Add Donor or Edit Donor -> upload Aadhaar or ID proof (image or PDF).', 'Click Scan if editing an existing document to auto-fill KYC details -> Save Profile.'] },
    ],
    rules: ['Staff accounts created in Team Management automatically have a mirrored Donor profile so staff contributions stay organized.'],
  },
  {
    match: (r) => r.startsWith('/beneficiaries'),
    title: 'Beneficiaries Master Registry',
    audience: 'Organization Staff & Admins',
    summary: 'Verified central directory of families and individuals needing support. Track Repeat Beneficiaries across causes, filter by Referral Source, verify KYC/Aadhaar, and mark Zakat eligibility.',
    fields: [
      { name: 'Full Name, Phone & Address', required: 'Mandatory', values: 'Full Name + 10-digit Mobile + Home Address', meaning: 'Required for home visits and aid coordination.' },
      { name: 'Verification Status', required: 'Mandatory', values: 'Verified, Pending, Hold, Rejected', meaning: 'Shows whether volunteers confirmed family need.' },
      { name: 'Zakat Eligibility', required: 'Mandatory', values: 'Eligible / Not Eligible', meaning: 'Determines if the family may receive Zakat-funded support or Cash Zakat.' },
      { name: 'Referral Source & Family Counts', required: 'Conditional', values: 'Referral name/person + Total/Earning/Male/Female counts', meaning: 'Ensures accountability and helps size Ration Kits.' },
      { name: 'ID / Aadhaar Document (Image / PDF)', required: 'Conditional', values: 'PNG/JPG/WebP/PDF + Scan & Autofill', meaning: 'Click Scan after uploading (or on an existing proof) to fill Name, ID Number, DOB, and Address.' },
    ],
    useCases: [
      { title: 'Check Repeat Beneficiaries & Bulk Verify', steps: ['Switch to the Repeat Beneficiaries tab to spot families supported multiple times.', 'Filter by Referral Source using click or tap, check rows, and update Verification or Zakat Eligibility together.'] },
    ],
    rules: ['Master Beneficiary profiles are linked across multiple Campaigns/Appeals without re-entering documents.', 'Private family details are never exposed to the public website.'],
  },
  {
    match: (r) => r.startsWith('/users'),
    title: 'Team & User Access Management',
    audience: 'Super Admin & Permitted Admins',
    summary: 'Add and manage Super Admins, Admins, Staff Users, and linked Portal accounts, configure optional Admin User Creation rights, scan ID/Aadhaar proofs, and expand/collapse module permissions.',
    fields: [
      { name: 'Full Name, Email or Phone', required: 'Mandatory', values: 'Full Name + at least Email OR 10-digit Phone', meaning: 'Required to create and recover user login.' },
      { name: 'Login ID, User Key & Password', required: 'Mandatory', values: 'Lowercase Login ID, User Key, Password (min 6 chars on creation)', meaning: 'Login credentials for team access.' },
      { name: 'Access Role & Status', required: 'Mandatory', values: 'Super Admin, Admin (with User Creation popup), User (Standard), Donor, Beneficiary | Active / Inactive', meaning: 'Super Admin has all access; Admin covers Campaigns, Leads, Donations, Donors, Beneficiaries with optional User Creation.' },
      { name: 'Granular Module Permissions', required: 'Optional', values: 'Expand/Collapse parent modules (Campaigns, Leads, etc.) -> toggle Create/Read/Update/Delete', meaning: 'Fine-tune exact page access for Standard Users.' },
      { name: 'ID / Aadhaar Document (Image / PDF)', required: 'Optional', values: 'Image or PDF + Scan & Autofill', meaning: 'Auto-fills member name, ID number, DOB, and address from new or saved proofs.' },
    ],
    useCases: [
      { title: 'Give Admin Role Without User Creation Rights', steps: ['Open Member -> Organization tab -> pick Access Role = Admin.', 'In the popup dialog, uncheck "Allow User Creation / Management" if desired -> Confirm and Save.'] },
    ],
    rules: ['Setting Status to Inactive blocks sign-in immediately.', 'Super Admins always keep full emergency recovery access.'],
  },
  {
    match: (r) => r === '/verifications',
    title: 'Approvals & Audit History',
    audience: 'Verifiers, Admins & Super Admin',
    summary: 'Review pending edits from team members, donors, or beneficiaries in "My Tasks" / "Global Pipeline", and view compact past decisions in the "Audit History" table.',
    fields: [
      { name: 'Tabs', required: 'Optional', values: 'My Tasks, Global Pipeline, Audit History', meaning: 'Audit History shows a clean table with Review Audit button for full before/after details.' },
    ],
    useCases: [
      { title: 'Review & Approve Pending Changes', steps: ['Open My Tasks -> click Review -> inspect before/after diffs -> Approve or Reject.'] },
    ],
    rules: ['Approved changes update linked donations, receipts, and totals automatically.'],
  },
  {
    match: (r) => r.startsWith('/analytics') || r.startsWith('/donations/summary') || r.startsWith('/donors/summary') || r.startsWith('/beneficiaries/summary'),
    title: 'Summary & Reports',
    audience: 'Authorized Staff & Admins',
    summary: 'Inspect clean financial totals, Zakat vs Sadaqah breakdowns, active donor/beneficiary counts, and monthly trends.',
    fields: [
      { name: 'Date & Category Filters', required: 'Optional', values: 'All Time, This Month, This Year, Custom Range', meaning: 'Filter totals to any reporting period.' },
    ],
    useCases: [
      { title: 'Reconcile Monthly Funds', steps: ['Choose a date range and inspect Confirmed Totals vs Goal Progress cards.'] },
    ],
    rules: ['Pending and Canceled donations are excluded from confirmed totals.'],
  },
  {
    match: (r) => r.startsWith('/settings'),
    title: 'Organization Settings',
    audience: 'Super Admin & Permitted Admins',
    summary: 'Configure organization name, logo, public team & hospital info pages, color theme, mandatory fields per module, verification rules, official UPI QR/bank details, alert groups, and Data Health cleanup.',
    fields: [
      { name: 'Verification Mode (Campaigns / Leads)', required: 'Mandatory', values: 'Mandatory, Optional, Disabled', meaning: 'Choose whether edits must go through Verifications before taking effect.' },
      { name: 'Mandatory Field Toggles', required: 'Optional', values: 'Checkboxes per Module (Settings -> Campaign / Lead / Donation / Beneficiary / Donor / User)', meaning: 'Checked items become Mandatory (*) across forms.' },
      { name: 'Payment QR & Bank Details', required: 'Conditional', values: 'Official UPI ID, QR Image, Account No, IFSC', meaning: 'Displayed live on the public Donate page.' },
    ],
    useCases: [
      { title: 'Update Payment QR or Mandatory Form Rules', steps: ['Open Payment Gateways or the desired Module Settings tab -> adjust settings -> click Save.'] },
    ],
    rules: ['Settings changes apply across the website immediately after saving.'],
  },
  {
    match: (r) => r === '/extractor' || r === '/story-creator' || r.startsWith('/messages') || r === '/registry-index',
    title: 'Utility & Communication Tools',
    audience: 'Authorized Staff & Admins',
    summary: 'Scan documents (images/PDFs) into structured text/fields, draft respectful Medical/Education stories, configure notification message templates, or browse All Website Guides.',
    fields: [
      { name: 'Input File / Category', required: 'Mandatory', values: 'Image or PDF upload / Message Template / Doc Mode', meaning: 'Pick the matching tool tab for your task.' },
    ],
    useCases: [
      { title: 'Extract Details from a Receipt or Bill PDF', steps: ['Open AI Document Extractor -> choose Financials or Identity -> upload Photo or PDF -> click Extract.'] },
    ],
    rules: ['Always verify AI-extracted Rupee amounts and ID numbers visually before saving official records.'],
  },
];

function rTitleCampaign(route) {
  if (route.endsWith('/create')) return 'Create New Campaign';
  if (route.endsWith('/summary')) return 'Campaign Summary & Settings Editor';
  if (route.endsWith('/beneficiaries')) return 'Campaign Recipients & Cash Zakat';
  if (route.endsWith('/donations')) return 'Campaign Linked Donations';
  if (route.endsWith('/audit')) return 'Campaign Change History';
  if (route.includes('[')) return 'Campaign Ration & Cost Workspace';
  return 'Campaigns Directory';
}

function rTitleAppeal(route) {
  if (route.endsWith('/create')) return 'Create New Help Appeal / Lead';
  if (route.endsWith('/summary')) return 'Appeal Summary & Settings Editor';
  if (route.endsWith('/beneficiaries')) return 'Appeal Recipients & Cash Zakat';
  if (route.endsWith('/donations')) return 'Appeal Linked Donations';
  if (route.endsWith('/audit')) return 'Appeal Change History';
  if (route.includes('[')) return 'Appeal Expense Breakdown Workspace';
  return 'Appeals / Help Requests Directory';
}

function resolveGuideProfile(route) {
  for (const profile of ROUTE_GUIDE_PROFILES) {
    if (profile.match(route)) {
      const resolvedTitle = typeof profile.title === 'function' ? profile.title(route) : profile.title;
      return { ...profile, title: resolvedTitle };
    }
  }
  const friendlyTitle = route
    .replace(/^\/+/, '')
    .replace(/\[|\]/g, '')
    .replace(/[-/]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Application Page';

  return {
    title: friendlyTitle,
    audience: 'Signed-In Users & Visitors',
    summary: `Step-by-step help for using ${friendlyTitle}, viewing available options, and checking required information.`,
    fields: [
      { name: 'Required Form Fields', required: 'Conditional', values: 'Fields marked with an asterisk (*)', meaning: 'Complete all mandatory fields before saving.' },
      { name: 'Optional & Filter Fields', required: 'Optional', values: 'Search bars, date pickers, status filters', meaning: 'Use optional filters to narrow down results quickly.' },
    ],
    useCases: [
      { title: 'Navigate and complete your task', steps: ['Review any mandatory (*) fields first.', 'Save or submit once your entries and attachments are checked.'] },
    ],
    rules: ['Only features allowed for your account role are visible on this page.'],
  };
}

/** Extracts ONLY clean human-readable UI button labels (no JSX expressions, handlers, or code snippets). */
function extractCleanButtonLabels(content) {
  const labels = new Set();
  const btnRegex = /<Button[^>]*>([\s\S]*?)<\/Button>/g;
  let match;
  while ((match = btnRegex.exec(content)) !== null) {
    const textOnly = match[1]
      .replace(/<[^>]*>/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      textOnly &&
      textOnly.length >= 2 &&
      textOnly.length <= 45 &&
      !/[{}()=><;[\]$]/.test(textOnly) &&
      !/^handle[A-Z]/.test(textOnly)
    ) {
      labels.add(textOnly);
    }
  }
  return [...labels].slice(0, 12);
}

/** Extracts clean human-readable <FormLabel> / <Label> strings (skipping code expressions). */
function extractCleanFieldLabels(content) {
  const labels = new Set();
  const labelRegex = /<(?:FormLabel|Label)[^>]*>([\s\S]*?)<\/(?:FormLabel|Label)>/g;
  let match;
  while ((match = labelRegex.exec(content)) !== null) {
    const textOnly = match[1]
      .replace(/<[^>]*>/g, ' ')
      .replace(/\{[^}]*\}/g, ' ')
      .replace(/\*/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      textOnly &&
      textOnly.length >= 2 &&
      textOnly.length <= 45 &&
      !/[{}()=><;[\]$]/.test(textOnly)
    ) {
      labels.add(textOnly);
    }
  }
  return [...labels].slice(0, 18);
}

function generateMarkdown(page, version, profile, cleanButtons, cleanLabels) {
  const fieldsRows = profile.fields
    .map(
      (f) =>
        `- **${f.name}** _(${f.required})_\n  - **Choices / Examples:** ${f.values}\n  - **What it means:** ${f.meaning}`
    )
    .join('\n');

  const extraLabels = cleanLabels.filter(
    (l) => !profile.fields.some((f) => f.name.toLowerCase().includes(l.toLowerCase()))
  );

  const useCasesMd = profile.useCases
    .map(
      (uc, idx) =>
        `### ${idx + 1}. ${uc.title}\n${uc.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`
    )
    .join('\n\n');

  const buttonsSection =
    cleanButtons.length > 0
      ? cleanButtons.map((b) => `- **${b}**`).join('\n')
      : '- Standard navigation and save buttons on screen.';

  const rulesSection = profile.rules.map((r) => `- ${r}`).join('\n');

  return `# User Guide: ${profile.title}

**Who This Page Is For:** ${profile.audience}  
**Page Location:** \`${page.route}\`  
**App Version:** \`${version}\`

---

## 1. What This Page Does
${profile.summary}

## 2. Mandatory vs Optional Fields (What to Fill)
${fieldsRows}
${extraLabels.length > 0 ? `\n**Other On-Screen Inputs & Filters:** ${extraLabels.join(', ')}\n` : ''}
## 3. Common Tasks (Step-by-Step)
${useCasesMd}

## 4. Buttons You Will See on Screen
${buttonsSection}

## 5. How Totals & Privacy Rules Work
${rulesSection}

---
*Need quick help while working? Click the **Page Guide** button (or press \`?\`) in the top bar anytime.*
`;
}

function generateRoleGuidesMarkdown(version) {
  return [
    {
      file: 'role-donor.md',
      content: `# Simple User Guide for Donors

**Who This Guide Is For:** Registered Donors & Contributors  
**App Version:** \`${version}\`

---

## 1. Pages You Can See & Use & Every Field Explained
- **Donor Home (\`/donor-portal\`)**
  - *Total Verified Donations Card (Optional view):* Sums all donations confirmed by finance staff.
  - *Pending Checks Badge:* Shows UPI/Bank transfers waiting for bank verification.
- **My Donations & Receipts (\`/donor-portal/donations\`)**
  - *Search Bar / Category Filter (Optional):* Find gifts by Reference/UTR or Category (Zakat, Sadaqah, Lillah, Fitra, Fidiya, Monthly).
  - *Status Badge:* **Pending** (waiting check), **Verified** (confirmed & Receipt Ready), **Canceled**.
  - *View Receipt Button:* Opens printable official receipt (\`/donor-portal/receipt/[donationId]\`) showing Donor Name, PAN, Split & Cause.
- **Causes You Can Support (\`/donor-portal/causes\`)**
  - Shows **Urgent Appeals**, **Ongoing Campaigns & Appeals**, and **Completed Causes**, with accepted Charity Types badges.
- **Donate Now (\`/donate\`)**
  - *Your Name (Mandatory):* Legal or preferred name printed on receipts.
  - *10-Digit Mobile Number (Mandatory):* Matches your payment to your Donor Portal history.
  - *Email Address (Optional):* Receives email receipt alerts when enabled.
  - *Amount ₹ (Mandatory):* Total Rupee transfer amount.
  - *Charity Category (Mandatory):* Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, or Monthly Contribution (supports splitting).
  - *Allocate to Cause (Optional):* Support a specific Appeal/Campaign or General Pool.
  - *Payment Method (Mandatory):* UPI QR Code, Bank Transfer, or Online Gateway.
  - *UTR & Receipt Proof Image/PDF (Conditional):* Upload screenshot or PDF and click **Auto-Fill Details From Receipt**.
- **My Donor Profile & KYC (\`/donor-portal/profile\`)**
  - *Full Name, Mobile Number & Email (Mandatory):* Needed on receipts and sign-in.
  - *Residential Address & PAN Number (Optional):* Used on formal 80G tax receipts.
  - *UPI IDs & Bank Details (Optional):* Add the UPI handles you pay from (e.g. \`name@okicici\`) so future payments auto-link to you.
  - *Aadhaar Document Image/PDF (Optional):* Upload for KYC verification if requested.
- **Security Settings (\`/donor-portal/settings\`)**: *Current Password & New Password (Mandatory, min 6 chars)* to update your password.

## 2. What Happens After Editing & How Approval Works
- **Cannot Bypass:** Donors cannot bypass verification when editing profile details.
- **After Clicking "Submit for Approval":** Your existing saved details remain active while a **Pending Approval** banner appears on your profile.
- **When Approved by Admin:** Your new Phone, PAN, UPI IDs, Bank Account, or Aadhaar become active immediately on receipts and auto-matching, and the Pending banner clears.
- **When Rejected by Admin:** Your proposed edits are discarded cleanly and your earlier verified details stay unchanged.

## 3. How Image & PDF AI Scan Works (\`/donate\`)
1. Choose **UPI / QR Code** or **Bank Transfer**, then select a payment screenshot (**PNG / JPG / WebP**) or **PDF receipt**.
2. Click **Auto-Fill Details From Receipt (Image / PDF)**.
3. **What AI Extracts:** Amount (₹), Transaction / UTR ID, Payment Date, Method (\`UPI\`), App (\`GPay\`, \`PhonePe\`, \`Paytm\`, etc.), and Sender Name (if empty).
4. **Before Submitting:** Scanning only fills the screen boxes — double-check extracted values visually before clicking **Submit Donation**.
`,
    },
    {
      file: 'role-beneficiary.md',
      content: `# Simple User Guide for Beneficiaries

**Who This Guide Is For:** Registered Beneficiaries & Applicant Families  
**App Version:** \`${version}\`

---

## 1. Pages You Can See & Every Field Explained
- **Beneficiary Home (\`/beneficiary-portal\`)**
  - *Verification Badge & Zakat Eligibility Badge:* Displays KYC status (**Verified / Pending / Hold / Rejected**) and whether your household is **Zakat Eligible**.
  - *Linked Assistance Cards:* Shows Campaigns/Appeals assigned to your family, Ration Kit or Separate Cash Zakat values, and **Delivery Status** (**Pending** vs **Given**).
- **My Family, Address & Bank / KYC Profile (\`/beneficiary-portal/profile\`)**
  - *Full Name (Mandatory):* Legal name verified against ID.
  - *10-Digit Mobile Number (Mandatory):* Contact phone for home visits and aid delivery.
  - *Home Address (Mandatory):* Full street/area address.
  - *Family Counts & Occupation (Optional):* Total Members, Earning Members, Male/Female counts — used to select the correct Ration Kit size tier.
  - *Bank Account & UPI ID (Optional / Conditional):* Bank Name, Account Number, IFSC, or UPI ID if aid is sent via bank transfer.
  - *Aadhaar Proof Image or PDF (Conditional):* Upload clear photo or e-Aadhaar PDF for verification.
  - *Pending Approval Banner:* Visible whenever a profile edit is waiting in the team approval queue.
- **Security Settings (\`/beneficiary-portal/settings\`)**: *Current & New Password (Mandatory, min 6 chars)*.
- **Hospital & Partner Help Directory (\`/guidance\`)**: Read-only list of partner hospitals, schools, and relief desks.

## 2. What Happens After Editing & How Approval Works
- **Cannot Bypass:** Beneficiaries cannot bypass team approval when updating phone, address, bank account, or Aadhaar details.
- **After Clicking "Submit for Verification":** Your earlier verified bank/phone records stay protected and unchanged while a **Pending Approval** banner appears.
- **When Approved by Team Verifier:** Your updated contact, family count, bank details, and Aadhaar go live immediately for upcoming distributions.
- **When Rejected:** Proposed changes are declined cleanly and your existing profile stays untouched.

## 3. How Image & PDF Document Uploads Work
1. On My Profile, you can attach a **PNG / JPG / WebP photo** or **e-Aadhaar PDF** safely without image conversion issues.
2. Team verifiers can scan your saved image/PDF using AI on their end to verify your Name, Aadhaar Number, DOB, Gender, and Address quickly.
3. Your Aadhaar, bank account, and phone numbers remain strictly confidential and never appear on public pages.
`,
    },
    {
      file: 'role-normal-user.md',
      content: `# Simple User Guide for Normal Users (Staff / Volunteers by Privileges)

**Who This Guide Is For:** Standard Team Members & Volunteers (\`User\` role)  
**App Version:** \`${version}\`

---

## 1. How Privilege-Based Access Works
Your Dashboard (\`/dashboard\`) and menus show **only the modules and actions permitted by your Admin**:
- **View (\`Read\`):** Opens lists and detail views.
- **Add (\`Create\`):** Shows **Create / Add New** buttons.
- **Edit (\`Update\`):** Shows **Edit / Modify** and batch tools.
- **Delete (\`Delete\`):** Enables delete actions where granted.

*(Open **Page Guide -> My Privileges Guide** anytime in the top bar to see your exact live Yes/No permission table and every field on your allowed pages!)*

## 2. Key Pages & Mandatory vs Optional Fields (When Permitted)
- **Campaigns & Appeals (\`/campaign-members\`, \`/leads-members\`):**
  - *Mandatory:* Title, Story/Description, Case Number (\`DDMMYYYYXX\`), Purpose/Category, Target Amount (₹), Dates, Progress Status (\`Upcoming/Active/Completed\`), Authenticity (\`Verified/Pending/Hold/Rejected\`), Show on Website (\`Hold/Ready/Published\`), Allowed Charity Categories (+ Medical Disease/Seriousness when Medical).
  - *Optional:* Priority (\`Urgent/High/Medium/Low\`), Education Degree/Year/Semester, Purpose-filtered Cover Background (below Public Visibility), Public/Private Documents, Ration Tiers & Separate Cash Zakat.
- **Donations (\`/donations\`):**
  - *Mandatory:* Donor Name, Date, Amount (₹), Payment Method (\`Online Payment/Cash/Check/Other\`), Charity Category Split, Verification Status (\`Pending/Verified/Canceled\`).
  - *Optional / Conditional:* Donor Phone, Online App (\`GPay/PhonePe/Paytm/etc.\`), Reference UTR ID, Evidence Upload (Image/PDF), Sender UPI Handle, Receiver Details, Frequency (\`One-Time/Monthly\`), Linked Causes.
- **Donors & Beneficiaries (\`/donors\`, \`/beneficiaries\`):**
  - *Mandatory:* Full Name, 10-Digit Phone (+ Address, Verification Status & Zakat Eligibility on Beneficiaries).
  - *Optional:* Email, PAN, UPI IDs, Bank Accounts, Family Counts, Referral Source, ID/Aadhaar Image or PDF.

## 3. What Happens After Editing, Approval & How to Bypass
- **If Module Verification Is Disabled:** Edits save immediately.
- **If Verification Dialog Opens:** Shows side-by-side **Old -> New** changes and a Verifier list.
  - **Normal Submit:** Check at least the required number of Verifiers (\`Need X more\`), add an optional note, and click **Dispatch Request**. Your changes wait in \`/verifications\` without altering live data until approved.
  - **How to Bypass:** If the module Verification Mode is **Optional** — OR the Campaign/Appeal is already **Active** or **Completed** — click **Bypass & Apply** in the popup to save immediately. If Verification Mode is **Mandatory** (on Pending/Upcoming items or Mandatory modules), \`Bypass & Apply\` is hidden so another verifier must approve first.
- **When Approved in \`/verifications\`:** Once Quorum completes, changes go live, Case Numbers/Storage paths/linked Donations sync, and Campaign Goal bars recalculate. When Rejected, queued edits are discarded safely.

## 4. How Image & PDF AI Scan Works
- **Donations (\`Scan Attachment (Image / PDF) With AI\`):** Works on newly uploaded images/PDFs AND existing saved proofs. Fills Amount, UTR, Date, Payment Method, App, Sender/Receiver UPI, and auto-matches Donor by UPI/Name (1 match links Donor; multiple opens picker; 0 fills Donor Name if empty).
- **ID / Aadhaar Scan (\`Donors / Beneficiaries\`):** Works on new PNG/JPG/PDF files AND saved proofs. Fills Name, ID Type/Number, Aadhaar Number, DOB (\`YYYY-MM-DD\`), Gender & Address on screen only until you click Save.
`,
    },
    {
      file: 'role-admin.md',
      content: `# Simple User Guide for Normal Admins

**Who This Guide Is For:** Organization Admins (\`Admin\` role)  
**App Version:** \`${version}\`

---

## 1. Accessible Pages & Core Fields
Normal Admins have full operational access across **Campaigns**, **Appeals/Leads**, **Donations**, **Donors**, **Beneficiaries**, **Verifications**, and **Analytics** (plus **Users** or **Settings** if those optional checkboxes were enabled for your profile):
- **Campaigns (\`/campaign-members\`):** Title, Case Number, Category (\`Ration/Relief/General/Medical/Education\`), Target (₹), Dates, Progress Status, Authenticity, Show on Website, Allowed Charity Categories, Cover Gallery (below Visibility), Ration Tiers, and Beneficiaries/Zakat Cash.
- **Appeals / Leads (\`/leads-members\`):** Same core fields plus Purpose/Sub-Category, Medical Disease & Seriousness, Education Degree/Year/Semester, and Private/Public Proof Documents.
- **Donations (\`/donations\`):** Donor Name/Phone, Date, Amount (₹), Method/App, UTR, Image/PDF Evidence, Category Split, Cause Allocation Split, and Pending/Verified/Canceled status + Batch Multi-Select Bar.
- **Donors (\`/donors\`):** Name, Phone, Status, PAN, UPI IDs, Bank Details, and AI-scanned ID/Aadhaar KYC.
- **Beneficiaries (\`/beneficiaries\`):** Name, Phone, Address, Family Counts, Referral Source, KYC Status, Zakat Eligibility, Bank Details, and Repeat Beneficiaries oversight.
- **Verifications (\`/verifications\`):** Review pending edits in **My Tasks / Global Pipeline** and inspect **Audit History** table via **Review Audit**.

## 2. What Happens After Editing, Approval & How to Bypass
- **On Campaign Summary & Appeal Summary (\`/summary\`):** Admins ALWAYS see **Bypass & Apply** in the Verification Request popup (as well as whenever a Campaign/Appeal is Active or Completed unless Verification is Disabled). Clicking **Bypass & Apply** saves immediately and cleans up older pending approval requests on that item!
- **On Donations, Donors & Beneficiaries:**
  - If that module Verification Mode is **Disabled** -> saves immediately.
  - If **Optional** -> choose between **Dispatch Request** (multi-verifier review) or **Bypass & Apply** (immediate save).
  - If **Mandatory** -> you must pick Verifiers and click **Dispatch Request** so changes go through \`/verifications\`.
- **When Approved in \`/verifications\`:** Once required Quorum votes approve, edits commit, Case Number changes rename linked Donation tags & document folders automatically, Goal totals recalculate, and the record logs permanently in **Audit History**. When Rejected, the live record stays unchanged.

## 3. How Image & PDF AI Scan Works
- **Donation Receipt Scan:** Works on newly attached screenshots/PDFs OR already-stored proofs. Auto-populates controlled **Payment Method (\`Online Payment\`)** & **Online Gateway/App** dropdowns, Amount, UTR, Date, UPI handles, Receiver bank details, and links Donors by UPI/Name (or fills Sender Name if unmatched).
- **ID & Aadhaar Scan (\`Donors / Beneficiaries / Users\`):** Works on new or existing Images & PDFs via **Scan ID Artifact** and **Scan Aadhaar & Autofill**, handling front-only IDs and \`DD/MM/YYYY\` -> \`YYYY-MM-DD\` date normalization. Nothing updates permanently until saved!
`,
    },
    {
      file: 'role-super-admin.md',
      content: `# Simple User Guide for Super Admins

**Who This Guide Is For:** Super Admins (\`Super Admin\` role)  
**App Version:** \`${version}\`

---

## 1. Unrestricted Pages & Controls
Super Admins access every operational page above PLUS full administrative control over:
- **User & Role Management (\`/users\`, \`/users/create\`, \`/users/[userId]\`):**
  - *Mandatory User Fields:* Full Name, Email OR 10-Digit Phone, Login ID, User Key, Password (min 6 chars on create), Access Role, Account Status.
  - *Admin Role Popup:* Choosing **Admin** prompts checkboxes to grant/restrict optional **User Creation (\`/users\`)** and **System Settings (\`/settings\`)**.
  - *Expandable Permissions Matrix:* Expand Campaigns / Leads / Settings sub-modules cleanly for Standard Users.
- **All System Settings (\`/settings/*\`):** Branding (\`/settings/app\`), Official UPI/QR/Bank (\`/settings/payment-gateways\`), Themes (\`/settings/viewport\`), Mandatory Fields & Verification Modes (\`/settings/campaign\`, \`lead\`, \`donation\`, \`beneficiary\`, \`donor\`, \`user\`), Info/Guidance Pages, Notification Teams, Logs, and Migrations.
- **Data Health & Cloud Usage (\`/settings/data-health\`, \`/settings/usage\`):** Run scans, deduplicate shared Cover Images into Purpose folders, normalize legacy statuses to **Completed**, recalculate Campaign/Appeal totals, and monitor 5 GB Storage & quotas.

## 2. What Happens After Editing, Approval & How to Bypass
- **Per-Record Bypass:** Click **Bypass & Apply** inside Verification Request popups on Campaigns, Appeals, or any module set to **Optional** verification mode (automatically clears stale pending requests on Campaigns, Appeals & Donors).
- **System-Wide Bypass Policy (Settings):** In \`/settings/campaign\`, \`lead\`, \`donation\`, \`beneficiary\`, or \`donor\`, set **Verification Mode**:
  - **Mandatory:** Requires Quorum approval in \`/verifications\` (with Campaigns/Appeals becoming bypassable for Admins and on Active/Completed status).
  - **Optional:** Always enables **Bypass & Apply** alongside **Dispatch Request**.
  - **Disabled:** Saves edits immediately without opening the Verification Request dialog.
- **Post-Approval Cascade:** Approving Case Number changes renames Storage document folders (keeping shared \`/backgrounds/{Purpose}/\` covers intact), updates linked Donations, and recalculates Goal/Zakat totals automatically.

## 3. How Image & PDF AI Scan Works Across the Platform
- Powered across **Donations**, **Public Donate**, **Users**, **Donors**, **Beneficiaries**, and **AI Document Reader (\`/extractor\`)** for both **Images (PNG/JPG/WebP)** and **PDFs** (including previously stored Cloud Storage attachments).
- Automatically repairs missing PDF MIME types, compresses oversized (>2 MB) images, handles partial/front-only ID cards safely, displays real server errors in toasts on failure, and bypasses image resizing on \`.pdf\` uploads so documents stay intact.
`,
    },
  ];
}

function writeGuideWithHistory(guidePath, guideName, newContent, releaseHistoryDir) {
  if (fs.existsSync(guidePath)) {
    const oldContent = fs.readFileSync(guidePath, 'utf8');
    if (oldContent !== newContent) {
      const today = new Date().toISOString().split('T')[0];
      const dateSpecificHistoryDir = path.join(releaseHistoryDir, today);
      if (!fs.existsSync(dateSpecificHistoryDir)) fs.mkdirSync(dateSpecificHistoryDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const historyFilename = `${guideName}-${timestamp}.md`;
      fs.renameSync(guidePath, path.join(dateSpecificHistoryDir, historyFilename));
      fs.writeFileSync(guidePath, newContent);
      console.log(`Updated User Guide: ${guideName}`);
    }
  } else {
    fs.writeFileSync(guidePath, newContent);
    console.log(`Created User Guide: ${guideName}`);
  }
}

function generateUserGuides() {
  if (!fs.existsSync(REGISTRY_FILE)) return;
  const registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
  const pages = registry.pages || [];
  const versionData = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf8'));
  const currentVersion = versionData.version;
  const previousVersion = process.env.PREVIOUS_VERSION || currentVersion;

  const releaseHistoryDir = path.join(HISTORY_DIR, `release-v${previousVersion}`);
  if (!fs.existsSync(GUIDES_DIR)) fs.mkdirSync(GUIDES_DIR, { recursive: true });
  if (!fs.existsSync(HISTORY_DIR)) fs.mkdirSync(HISTORY_DIR, { recursive: true });

  // 1. Per-page simple user guides
  pages.forEach((page) => {
    const guideName = page.route.replace(/\//g, '-').replace(/^-/, '') || 'home';
    const guidePath = path.join(GUIDES_DIR, `${guideName}.md`);

    const content = fs.existsSync(page.path) ? fs.readFileSync(page.path, 'utf8') : '';
    const profile = resolveGuideProfile(page.route);
    const cleanButtons = extractCleanButtonLabels(content);
    const cleanLabels = extractCleanFieldLabels(content);

    const newContent = generateMarkdown(page, currentVersion, profile, cleanButtons, cleanLabels);
    writeGuideWithHistory(guidePath, guideName, newContent, releaseHistoryDir);
  });

  // 2. Role-based simple user guides (Donor, Beneficiary, Normal User, Normal Admin, Super Admin)
  const roleGuides = generateRoleGuidesMarkdown(currentVersion);
  roleGuides.forEach((rg) => {
    const guidePath = path.join(GUIDES_DIR, rg.file);
    writeGuideWithHistory(guidePath, rg.file.replace(/\.md$/i, ''), rg.content, releaseHistoryDir);
  });
}

generateUserGuides();
