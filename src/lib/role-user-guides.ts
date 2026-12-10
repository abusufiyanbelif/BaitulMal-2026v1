import { hasModulePermission } from './utils';

export type GuideRoleId = 'Donor' | 'Beneficiary' | 'User' | 'Admin' | 'Super Admin';

export interface RolePageFieldDetail {
  name: string;
  required: 'Mandatory' | 'Conditional' | 'Optional';
  explanation: string;
}

export interface RolePageGuideItem {
  title: string;
  route: string;
  purpose: string;
  moduleKey?: string;
  requiredPerm?: 'read' | 'create' | 'update' | 'delete';
  fieldDetails: RolePageFieldDetail[];
}

export interface RolePrivilegeRow {
  moduleKey: string;
  label: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  primaryRoute: string;
}

export interface RoleEditApprovalGuide {
  canBypass: string;
  whatHappensAfterEdit: string[];
  howToBypass: string[];
  whatHappensOnApproveOrReject: string[];
}

export interface RoleAiScanGuide {
  supportedFiles: string;
  stepsAndBehavior: string[];
}

export interface RoleUserGuideSummary {
  roleId: GuideRoleId;
  title: string;
  subtitle: string;
  badgeText: string;
  docPath: string;
  whatYouSeeAndDo: string[];
  restrictions: string[];
  editApprovalGuide: RoleEditApprovalGuide;
  aiScanGuide: RoleAiScanGuide;
  pages: RolePageGuideItem[];
  privileges?: RolePrivilegeRow[];
  quickSteps: { title: string; steps: string[] }[];
}

interface UserProfileLike {
  id?: string;
  email?: string;
  role?: string;
  permissions?: Record<string, any>;
}

const DONOR_PAGES: RolePageGuideItem[] = [
  {
    title: 'Donor Home (Dashboard)',
    route: '/donor-portal',
    purpose: 'Check total verified giving, open pending payments, and navigate to receipts or causes.',
    fieldDetails: [
      { name: 'Total Verified Donations Card', required: 'Optional', explanation: 'Sums all donations mapped to your account that finance staff marked Verified.' },
      { name: 'Pending Checks Badge', required: 'Optional', explanation: 'Shows newly submitted UPI/Bank donations still waiting for bank statement matching.' },
      { name: 'Quick Menu Tabs', required: 'Optional', explanation: 'Jump between My Donations, Active Causes, My Profile, and Security Settings.' },
    ],
  },
  {
    title: 'My Donations & Official Receipts',
    route: '/donor-portal/donations',
    purpose: 'Track every donation linked to you, check Pending vs Verified status, and open printable receipts.',
    fieldDetails: [
      { name: 'Search Bar (UTR / Receipt ID)', required: 'Optional', explanation: 'Filter past gifts by reference number, transaction ID, or linked cause name.' },
      { name: 'Charity Category Filter', required: 'Optional', explanation: 'Filter contributions by Zakat, Sadaqah, Lillah, Fitra, Fidiya, or Monthly Contribution.' },
      { name: 'Status Badge', required: 'Optional', explanation: 'Pending = waiting verification; Verified = confirmed and Receipt Ready; Canceled = excluded.' },
      { name: 'View Receipt Button', required: 'Optional', explanation: 'Opens formatted official receipt for Verified donations so you can print or save PDF.' },
    ],
  },
  {
    title: 'Official Receipt View',
    route: '/donor-portal/receipt/[donationId]',
    purpose: 'Print or save an official PDF receipt for any Verified donation.',
    fieldDetails: [
      { name: 'Receipt No, Date & Donor Info', required: 'Optional', explanation: 'Shows your verified Donor Name, Phone, and PAN Number (if added under My Profile).' },
      { name: 'Category Split & Linked Cause', required: 'Optional', explanation: 'Displays how much went to Zakat/Sadaqah/Lillah and which Appeal or Campaign benefited.' },
    ],
  },
  {
    title: 'Causes You Can Support',
    route: '/donor-portal/causes',
    purpose: 'Browse Urgent Appeals, Ongoing Campaigns, and Completed transparency drives.',
    fieldDetails: [
      { name: 'Section Tabs / Filters', required: 'Optional', explanation: 'Switch between Urgent Appeals, Ongoing Drives, and Completed Causes.' },
      { name: 'Accepted Charity Types', required: 'Optional', explanation: 'Shows whether a cause accepts Zakat, Sadaqah, Lillah, etc., before you donate.' },
    ],
  },
  {
    title: 'Donate Now Form',
    route: '/donate',
    purpose: 'Submit a UPI QR, Bank Transfer, or Online donation and scan your receipt screenshot/PDF with AI.',
    fieldDetails: [
      { name: 'Your Name', required: 'Mandatory', explanation: 'Donor name (minimum 2 characters) printed on receipts.' },
      { name: '10-Digit Mobile Number', required: 'Mandatory', explanation: 'Links your gift automatically to your Donor Portal account.' },
      { name: 'Email Address', required: 'Optional', explanation: 'Receives digital receipt copies when email delivery is enabled.' },
      { name: 'Amount (₹)', required: 'Mandatory', explanation: 'Total Rupee amount transferred.' },
      { name: 'Charity Category (with Optional Split)', required: 'Mandatory', explanation: 'Pick Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, or Monthly Contribution (or split across categories).' },
      { name: 'Allocate to Campaign / Appeal', required: 'Optional', explanation: 'Choose a specific cause or leave as General Unallocated Pool.' },
      { name: 'Payment Method', required: 'Mandatory', explanation: 'UPI / QR Code, Bank Transfer (NEFT/IMPS), or Online Gateway.' },
      { name: 'Transaction UTR & Receipt Upload (Image/PDF)', required: 'Conditional', explanation: 'Upload PNG/JPG/PDF proof and click "Auto-Fill Details From Receipt" to scan Amount, UTR, Date & App.' },
    ],
  },
  {
    title: 'My Donor Profile & KYC',
    route: '/donor-portal/profile',
    purpose: 'View and submit profile updates for Name, Phone, PAN (80G), UPI IDs, Bank Account, and Aadhaar.',
    fieldDetails: [
      { name: 'Full Name', required: 'Mandatory', explanation: 'Printed on every official receipt.' },
      { name: '10-Digit Mobile Number & Email', required: 'Mandatory', explanation: 'Used for sign-in, receipt notifications, and auto-matching donations.' },
      { name: 'Residential Address', required: 'Optional', explanation: 'Postal address used on formal 80G / tax exemption certificates.' },
      { name: 'PAN Number', required: 'Optional', explanation: '10-character PAN (e.g. ABCDE1234F) shown on tax receipts.' },
      { name: 'UPI IDs List', required: 'Optional', explanation: 'Add every UPI handle you pay from so incoming transfers match your Donor profile automatically.' },
      { name: 'Bank Accounts (Bank, Account No, IFSC)', required: 'Optional', explanation: 'Helps finance match direct NEFT/IMPS transfers back to you.' },
      { name: 'Aadhaar Proof (Image / PDF)', required: 'Optional', explanation: 'Upload KYC photo or e-Aadhaar PDF for Admin review.' },
      { name: 'Pending Approval Banner', required: 'Optional', explanation: 'Appears automatically after submitting changes while an Admin reviews your request.' },
    ],
  },
  {
    title: 'Security & Password Settings',
    route: '/donor-portal/settings',
    purpose: 'Change your Donor Portal login password safely.',
    fieldDetails: [
      { name: 'Current Password', required: 'Mandatory', explanation: 'Confirm your existing password before changing.' },
      { name: 'New & Confirm Password', required: 'Mandatory', explanation: 'Minimum 6 characters; takes effect immediately.' },
    ],
  },
];

const BENEFICIARY_PAGES: RolePageGuideItem[] = [
  {
    title: 'Beneficiary Home (My Aid Status)',
    route: '/beneficiary-portal',
    purpose: 'Track Campaigns and Appeals linked to your household, assigned Kit/Zakat amounts, and delivery status.',
    fieldDetails: [
      { name: 'Verification Badge', required: 'Optional', explanation: 'Shows Verified, Pending, Hold, or Rejected status from team KYC review.' },
      { name: 'Zakat Eligibility Badge', required: 'Optional', explanation: 'Shows whether your household is marked eligible for Zakat aid.' },
      { name: 'Linked Aid Cards (Ration Kit / Cash Zakat)', required: 'Optional', explanation: 'Shows exact Kit value or Zakat Cash assigned to your family.' },
      { name: 'Delivery Status', required: 'Optional', explanation: 'Pending = approved/scheduled; Given = physically handed over or transferred.' },
    ],
  },
  {
    title: 'My Family, Address & Bank / KYC Profile',
    route: '/beneficiary-portal/profile',
    purpose: 'Keep your phone, home address, family member count, bank/UPI account, and Aadhaar updated.',
    fieldDetails: [
      { name: 'Full Name', required: 'Mandatory', explanation: 'Applicant legal name verified against Aadhaar / ID.' },
      { name: '10-Digit Mobile Number', required: 'Mandatory', explanation: 'Used by volunteers to contact you for verification visits and kit handover.' },
      { name: 'Home Address', required: 'Mandatory', explanation: 'House/area address for home checks and ration delivery.' },
      { name: 'Family Counts (Total, Earning, Male, Female) & Occupation', required: 'Optional', explanation: 'Determines Ration Kit family tier and helps reviewers assess household need.' },
      { name: 'Bank Accounts & UPI IDs', required: 'Optional', explanation: 'Used if financial/medical assistance is transferred directly to your account.' },
      { name: 'Aadhaar Proof Upload (Image / PDF)', required: 'Conditional', explanation: 'Upload JPG/PNG photo or e-Aadhaar PDF; keeps private data off public website pages.' },
      { name: 'Pending Approval Banner', required: 'Optional', explanation: 'Appears while your submitted edits await verifier review.' },
    ],
  },
  {
    title: 'Security & Password Settings',
    route: '/beneficiary-portal/settings',
    purpose: 'Change your Beneficiary Portal password.',
    fieldDetails: [
      { name: 'Current & New Password', required: 'Mandatory', explanation: 'At least 6 characters for new password.' },
    ],
  },
  {
    title: 'Hospital & Partner Help Directory',
    route: '/guidance',
    purpose: 'Find trusted partner hospitals, medical trusts, and relief desks.',
    fieldDetails: [
      { name: 'Institution Name, Specialty, Phone & Address', required: 'Optional', explanation: 'Read-only directory of vetted medical and educational partners.' },
    ],
  },
];

const TEAM_CORE_PAGES: RolePageGuideItem[] = [
  {
    title: 'Team Dashboard',
    route: '/dashboard',
    purpose: 'Live organization summary counters and module cards filtered to your exact Role & Privileges.',
    fieldDetails: [
      { name: 'Top Metrics Cards', required: 'Optional', explanation: 'Shows verified totals, active initiatives, and open verification tasks.' },
      { name: 'Permitted Module Cards', required: 'Optional', explanation: 'Displays only the modules your Admin unlocked for your account.' },
    ],
  },
  {
    title: 'My Profile & Active Sessions',
    route: '/profile',
    purpose: 'Inspect your Login ID, Role, Organization Title, Permissions summary, and revoke active browser sessions.',
    fieldDetails: [
      { name: 'Account Status & Access Role', required: 'Optional', explanation: 'Active/Inactive status and assigned Role (Super Admin / Admin / User).' },
      { name: 'Active Device Sessions Table', required: 'Optional', explanation: 'Click Revoke on any unfamiliar device to sign it out immediately.' },
    ],
  },
  {
    title: 'Campaigns Directory & Workspace',
    route: '/campaign-members',
    moduleKey: 'campaigns',
    requiredPerm: 'read',
    purpose: 'View Campaigns across Live, Ready, On Hold, Rejected, and Completed (Year/Month) sections, plan Ration Kits, assign Beneficiaries, and verify Donations.',
    fieldDetails: [
      { name: 'Section Buckets', required: 'Optional', explanation: 'Separates Live on Website, Ready to Publish, On Hold, Rejected, Completed (Published), and Completed (Not Published).' },
      { name: 'Progress Status', required: 'Mandatory', explanation: 'Upcoming (planned), Active (open), or Completed (finished).' },
      { name: 'Verification / Authenticity', required: 'Mandatory', explanation: 'Pending Verification, Verified, On Hold, Need More Details, or Rejected. Only Verified goes Live.' },
      { name: 'Website Visibility (Show on Website)', required: 'Mandatory', explanation: 'Hold (Hidden), Ready to Publish (Queue), or Published (Visible to Public & Donors).' },
      { name: 'Allowed Charity Categories', required: 'Mandatory', explanation: 'Only Verified donations matching chosen categories (Zakat, Sadaqah, Lillah, etc.) fill the Goal bar.' },
      { name: 'Header Cover Background & Documents', required: 'Optional', explanation: 'Placed below Public Visibility; choose Category-filtered art or upload a custom cover image & Public/Private documents.' },
    ],
  },
  {
    title: 'Create New Campaign',
    route: '/campaign-members/create',
    moduleKey: 'campaigns',
    requiredPerm: 'create',
    purpose: 'Create a Community Campaign with Case Number, Target Goal, Allowed Categories, Cover Image, and Proof Documents.',
    fieldDetails: [
      { name: 'Campaign Title & Description', required: 'Mandatory', explanation: 'Public headline and clear summary of goals.' },
      { name: 'Case Number', required: 'Mandatory', explanation: 'Auto-generated DDMMYYYYXX code linking donations and documents.' },
      { name: 'Category', required: 'Mandatory', explanation: 'Ration, Relief, General, Medical, or Education — auto-filters Header Background images.' },
      { name: 'Target Amount (₹), Start Date & End Date', required: 'Mandatory', explanation: 'Goal amount in Rupees and drive dates.' },
      { name: 'Priority, Progress Status, Authenticity & Visibility', required: 'Mandatory', explanation: 'Controls ordering, workflow bucket, and public display.' },
      { name: 'Allowed Charity Categories', required: 'Mandatory', explanation: 'Choose Zakat, Sadaqah, Lillah, Fitra, Fidiya, Interest, Loan, or Monthly Contribution.' },
      { name: 'Header Cover & Proof Attachments', required: 'Optional', explanation: 'Located below Public Visibility; upload once into shared Purpose folders.' },
    ],
  },
  {
    title: 'Appeals / Help Requests Directory',
    route: '/leads-members',
    moduleKey: 'leads-members',
    requiredPerm: 'read',
    purpose: 'Organize Medical, Education, and Relief appeals across Live, Ready, On Hold, Rejected, and Completed (Year/Month) sections.',
    fieldDetails: [
      { name: 'Section Accordions', required: 'Optional', explanation: 'On Hold and Rejected appeals stay cleanly separated from Live and Completed appeals.' },
      { name: 'Purpose & Category Filter', required: 'Optional', explanation: 'Filter by Medical, Education, Relief, General, or Other, and click/tap options directly on phone or mouse.' },
      { name: 'Year & Month Completed Breakdown', required: 'Optional', explanation: 'Shows appeal counts and Goal Funded sums per Year and Month.' },
    ],
  },
  {
    title: 'Create Help Appeal / Lead',
    route: '/leads-members/create',
    moduleKey: 'leads-members',
    requiredPerm: 'create',
    purpose: 'Create a family Appeal with Purpose-specific Medical/Education fields, cover image gallery, and proof files.',
    fieldDetails: [
      { name: 'Appeal Title & Story', required: 'Mandatory', explanation: 'Clear patient/student appeal title and explanation without exposing private phone numbers.' },
      { name: 'Case Number & Appeal Date', required: 'Mandatory', explanation: 'Unique DDMMYYYYXX code and request date.' },
      { name: 'Purpose & Sub-Category', required: 'Mandatory', explanation: 'Medical (Surgery/Medication/Hospital Bill/Doctor Fees), Education (Fees/Books), Relief (Ration/Utility), General, or Other.' },
      { name: 'Medical Disease & Seriousness', required: 'Conditional', explanation: 'Required for Medical appeals; keywords automatically pick realistic Heart, Kidney, Kid, Eye, Cancer, Medicine, or Billing cover art.' },
      { name: 'Education Degree, Year & Semester', required: 'Conditional', explanation: 'Shown when Purpose is Education.' },
      { name: 'Target Amount (₹) & Allowed Categories', required: 'Mandatory', explanation: 'Total financial need and permitted charity types.' },
      { name: 'Priority, Progress Status, Authenticity & Visibility', required: 'Mandatory', explanation: 'Urgent/High/Medium/Low + Pending/Verified/On Hold/Rejected + Hold/Ready/Published.' },
      { name: 'Header Cover & Lead Documents', required: 'Optional', explanation: 'Located below Public Visibility; mark personal IDs Private before publishing.' },
    ],
  },
  {
    title: 'Donations Registry & Receipt AI Scan',
    route: '/donations',
    moduleKey: 'donations',
    requiredPerm: 'read',
    purpose: 'Record/edit donations, scan receipt images or PDFs with AI, auto-match Donors, split causes, and bulk verify.',
    fieldDetails: [
      { name: 'Donor Name', required: 'Mandatory', explanation: 'Pick existing Donor or auto-fill via Receipt AI Scan.' },
      { name: 'Donor Phone Number', required: 'Optional', explanation: 'Links payment cleanly to a Donor Portal profile.' },
      { name: 'Donation Date & Frequency', required: 'Mandatory', explanation: 'Transfer date + One-Time or Monthly frequency.' },
      { name: 'Payment Method & Online App', required: 'Mandatory', explanation: 'Online Payment (GPay/PhonePe/Paytm/Amazon Pay/WhatsApp Pay/Bank Transfer), Cash, Check, or Other.' },
      { name: 'Amount (₹) & Reference UTR ID', required: 'Mandatory', explanation: 'Rupee amount and 12-digit UTR / transaction ID.' },
      { name: 'Evidence Upload (Image / PDF) + AI Scan Button', required: 'Conditional', explanation: 'Upload PNG/JPG/PDF (or scan saved attachment) to auto-fill Amount, UTR, Date, App, UPI handles, and match Donor.' },
      { name: 'Sender UPI & Receiver Bank/UPI Details', required: 'Optional', explanation: 'Extracted automatically by AI Scan for fast reconciliation.' },
      { name: 'Charity Category & Linked Causes Split', required: 'Mandatory', explanation: 'Split one transfer across Zakat/Sadaqah/Lillah or across multiple Campaigns/Appeals (or Unallocated).' },
      { name: 'Verification Status', required: 'Mandatory', explanation: 'Pending, Verified (adds to progress bars & receipts), or Canceled.' },
    ],
  },
  {
    title: 'Donors Directory & Profile Editor',
    route: '/donors',
    moduleKey: 'donors',
    requiredPerm: 'read',
    purpose: 'Maintain donor contacts, PAN, known UPI IDs/bank accounts, and scan new or saved Aadhaar/ID proofs.',
    fieldDetails: [
      { name: 'Full Name & 10-Digit Phone Number', required: 'Mandatory', explanation: 'Printed on receipts and used to prevent duplicate donor records.' },
      { name: 'Account Status', required: 'Mandatory', explanation: 'Active or Inactive.' },
      { name: 'Email, Residential Address & PAN Number', required: 'Optional', explanation: 'Used for email receipts and 80G tax compliance.' },
      { name: 'UPI IDs & Bank Details', required: 'Optional', explanation: 'Enables automatic matching in Donations Auto-Map.' },
      { name: 'ID Proof & Aadhaar Document (Image / PDF) + AI Scan', required: 'Optional', explanation: 'Upload new or click Scan Existing to auto-fill ID Type, Number, Aadhaar Number, Name, DOB, Gender & Address.' },
    ],
  },
  {
    title: 'Beneficiaries Master Registry',
    route: '/beneficiaries',
    moduleKey: 'beneficiaries',
    requiredPerm: 'read',
    purpose: 'Vet families, inspect Repeat Beneficiaries, filter by Referral Source, scan ID/Aadhaar, and set Zakat Eligibility.',
    fieldDetails: [
      { name: 'Full Name, 10-Digit Phone & Address', required: 'Mandatory', explanation: 'Required for home checks and ration/aid delivery.' },
      { name: 'Verification Status', required: 'Mandatory', explanation: 'Verified, Pending, Hold, or Rejected.' },
      { name: 'Zakat Eligibility', required: 'Mandatory', explanation: 'Must be Eligible before allocating Zakat funds or Separate Cash Zakat.' },
      { name: 'Referral Source & Family Counts', required: 'Conditional', explanation: 'Referrer name + Total / Earning / Male / Female members & Occupation.' },
      { name: 'Bank Accounts & ID/Aadhaar AI Scan (Image / PDF)', required: 'Optional', explanation: 'Upload new or scan saved ID/Aadhaar files to auto-fill KYC details.' },
    ],
  },
  {
    title: 'Verification Approvals & Audit History',
    route: '/verifications',
    moduleKey: 'campaigns',
    requiredPerm: 'update',
    purpose: 'Review queued edits side-by-side (`Old -> New`), Approve or Reject changes, and audit past decisions.',
    fieldDetails: [
      { name: 'Tabs (My Tasks / Global Pipeline / Audit History)', required: 'Optional', explanation: 'My Tasks = assigned to you; Global = all open; Audit History = compact table with Review Audit modal.' },
      { name: 'Approve / Reject Decision & Remark', required: 'Mandatory', explanation: 'Approve applies edits live once quorum completes; Reject discards proposed edits safely.' },
    ],
  },
  {
    title: 'Analytics & Financial Summaries',
    route: '/analytics',
    moduleKey: 'analytics',
    requiredPerm: 'read',
    purpose: 'Inspect Zakat/Sadaqah breakdowns, growth charts, and monthly/yearly trends.',
    fieldDetails: [
      { name: 'Date Range & Report Tabs', required: 'Optional', explanation: 'Slice metrics by All Time, This Month, Last 3 Months, or This Year.' },
    ],
  },
  {
    title: 'AI Document Reader (Extractor)',
    route: '/extractor',
    moduleKey: 'extractor',
    requiredPerm: 'read',
    purpose: 'Read payment receipts, ID cards, hospital bills, clinical reports, or academic transcripts (Image/PDF).',
    fieldDetails: [
      { name: 'Extraction Mode Tab', required: 'Mandatory', explanation: 'General Text, Identity Auth, Financials, Clinical Data, Academic, or Custom Logic.' },
      { name: 'Image or PDF Upload', required: 'Mandatory', explanation: 'Upload file to preview extracted fields before copying manually.' },
    ],
  },
  {
    title: 'Messages & Alert Templates',
    route: '/messages',
    moduleKey: 'messages',
    requiredPerm: 'read',
    purpose: 'Review outgoing notification logs and customize alert templates.',
    fieldDetails: [
      { name: 'Message Templates & Recipients', required: 'Optional', explanation: 'Edit WhatsApp/Telegram notification text at /messages/templateconfig.' },
    ],
  },
  {
    title: 'Impact Story Writer',
    route: '/story-creator',
    moduleKey: 'storyCreator',
    requiredPerm: 'read',
    purpose: 'Draft respectful Medical or Education stories without exposing personal phone or Aadhaar data.',
    fieldDetails: [
      { name: 'Story Category (Medical / Education)', required: 'Mandatory', explanation: 'Generates clean privacy-safe narrative drafts.' },
    ],
  },
  {
    title: 'Team & User Management',
    route: '/users',
    moduleKey: 'users',
    requiredPerm: 'read',
    purpose: 'Create/edit team members, Donors & Beneficiaries, assign Roles (Admin popup / Standard User), and configure Permissions.',
    fieldDetails: [
      { name: 'Full Name & Email or 10-Digit Phone', required: 'Mandatory', explanation: 'At least Email OR Phone required for account recovery & login.' },
      { name: 'Login ID, User Key & Password', required: 'Mandatory', explanation: 'Lowercase Login ID + password (min 6 chars on creation).' },
      { name: 'Access Role & Account Status', required: 'Mandatory', explanation: 'Super Admin, Admin (popup toggles User Creation & Settings), User (Standard), Donor, or Beneficiary | Active/Inactive.' },
      { name: 'Granular Module Permissions Matrix', required: 'Optional', explanation: 'Expand/collapse parent modules (e.g. Campaigns) to toggle Create/Read/Update/Delete checkboxes.' },
      { name: 'ID & Aadhaar Scan (Image / PDF)', required: 'Optional', explanation: 'Scan new uploads or existing saved documents to auto-fill Name, ID Number, DOB, Gender & Address.' },
    ],
  },
  {
    title: 'Organization Settings Hub',
    route: '/settings',
    moduleKey: 'settings',
    requiredPerm: 'read',
    purpose: 'Configure Branding, Payment QR/UPI, Verification Modes (Mandatory/Optional/Disabled), Mandatory Form Fields, Themes, Data Health, and Cloud Usage.',
    fieldDetails: [
      { name: 'Verification Mode per Module', required: 'Mandatory', explanation: 'Set Mandatory, Optional, or Disabled for Campaigns, Appeals, Donations, Donors & Beneficiaries.' },
      { name: 'Mandatory Field Checkboxes', required: 'Optional', explanation: 'Choose which fields require * completion in Create/Edit forms.' },
      { name: 'Official UPI ID, QR Image & Bank Account', required: 'Conditional', explanation: 'Displayed live on the public /donate page.' },
    ],
  },
];

const PRIVILEGE_MODULES: { key: string; label: string; route: string }[] = [
  { key: 'campaigns', label: 'Campaigns', route: '/campaign-members' },
  { key: 'leads-members', label: 'Appeals / Leads', route: '/leads-members' },
  { key: 'donations', label: 'Donations', route: '/donations' },
  { key: 'donors', label: 'Donors', route: '/donors' },
  { key: 'beneficiaries', label: 'Beneficiaries', route: '/beneficiaries' },
  { key: 'users', label: 'User Management & Creation', route: '/users' },
  { key: 'settings', label: 'System Settings & Data Health', route: '/settings' },
  { key: 'analytics', label: 'Analytics & Reports', route: '/analytics' },
  { key: 'extractor', label: 'AI Document Reader', route: '/extractor' },
  { key: 'messages', label: 'Messages & Alerts', route: '/messages' },
  { key: 'storyCreator', label: 'Impact Story Writer', route: '/story-creator' },
];

export function buildPrivilegeMatrix(userProfile?: UserProfileLike | null): RolePrivilegeRow[] {
  if (!userProfile) return [];
  return PRIVILEGE_MODULES.map((m) => ({
    moduleKey: m.key,
    label: m.label,
    primaryRoute: m.route,
    canView: hasModulePermission(userProfile, m.key, 'read'),
    canCreate: hasModulePermission(userProfile, m.key, 'create'),
    canEdit: hasModulePermission(userProfile, m.key, 'update'),
    canDelete: hasModulePermission(userProfile, m.key, 'delete'),
  }));
}

export function normalizeGuideRole(role?: string | null): GuideRoleId {
  if (role === 'Super Admin') return 'Super Admin';
  if (role === 'Admin') return 'Admin';
  if (role === 'Donor') return 'Donor';
  if (role === 'Beneficiary') return 'Beneficiary';
  return 'User';
}

export function getRoleGuideForProfile(
  targetRole: GuideRoleId,
  viewerProfile?: UserProfileLike | null
): RoleUserGuideSummary {
  if (targetRole === 'Donor') {
    return {
      roleId: 'Donor',
      title: 'Donor Simple User Guide',
      subtitle: 'Complete guide for Donor pages, Profile Approval workflow, and Receipt AI Scanning',
      badgeText: 'Donor Portal',
      docPath: 'docs/user-guides/role-donor.md',
      whatYouSeeAndDo: [
        'Track total verified giving and pending payment checks on Donor Home.',
        'Download or print official receipts for every Verified donation.',
        'Browse Urgent Appeals & Campaigns and pay via UPI QR or Bank Transfer.',
        'Keep your Name, Phone, Email, PAN (80G), UPI IDs, and Aadhaar updated.',
      ],
      restrictions: [
        'You only see your own giving history and public causes — never other donors or beneficiary private records.',
        'New donations start as Pending until finance verifies your UTR/screenshot against the bank statement.',
      ],
      editApprovalGuide: {
        canBypass: 'No — Donors cannot bypass verification on profile edits.',
        whatHappensAfterEdit: [
          'When you click "Edit Profile" on /donor-portal/profile and click "Submit for Approval", your old details stay unchanged for safety.',
          'A "Pending Approval" banner appears on your profile showing your edit is in the Admin review queue.',
        ],
        howToBypass: [
          'Bypass is not available to Donor Portal accounts. If an update is urgent (e.g., PAN spelling for a receipt), contact an organization Admin to approve it right away.',
        ],
        whatHappensOnApproveOrReject: [
          'When Approved by Admin: Your new Phone, PAN, UPI IDs, Bank Details, or Aadhaar go live immediately, future receipts use the new details, and the Pending banner clears.',
          'When Rejected by Admin: Your proposed edits are discarded and your previous verified profile details remain intact.',
        ],
      },
      aiScanGuide: {
        supportedFiles: 'Payment Screenshots (PNG / JPG / WebP) and Payment Receipt PDFs on /donate (plus Aadhaar / ID uploads on Profile).',
        stepsAndBehavior: [
          'On /donate, choose your payment screenshot or PDF receipt under Payment Proof and click "Auto-Fill Details From Receipt (Image / PDF)".',
          'AI automatically extracts and fills Amount (₹), Transaction / UTR ID, Date, Payment Method (`UPI`), Payment App (`GPay`, `PhonePe`, etc.), and Sender Name (if empty).',
          'Scanning only fills the screen inputs — review the extracted numbers visually before clicking Submit Donation.',
        ],
      },
      pages: DONOR_PAGES,
      quickSteps: [
        {
          title: 'Donate with AI Receipt Scan & Get Official Receipt',
          steps: [
            'Open Donate Now -> pay via QR/Bank -> attach screenshot or PDF -> click Auto-Fill Details From Receipt -> Submit.',
            'Once confirmed as Verified by finance, go to My Donations -> View Receipt -> Print / Save PDF.',
          ],
        },
        {
          title: 'Update PAN or UPI IDs and Track Approval',
          steps: [
            'Open My Profile -> Edit Profile -> add your UPI IDs (e.g. name@okicici) or PAN -> Submit for Approval.',
            'Wait for the Pending Approval banner to clear once Admin approves it.',
          ],
        },
      ],
    };
  }

  if (targetRole === 'Beneficiary') {
    return {
      roleId: 'Beneficiary',
      title: 'Beneficiary Simple User Guide',
      subtitle: 'Complete guide for Beneficiary pages, Profile Approval workflow & Document Uploads',
      badgeText: 'Beneficiary Portal',
      docPath: 'docs/user-guides/role-beneficiary.md',
      whatYouSeeAndDo: [
        'View all Campaigns and Appeals linked to your family on Beneficiary Home.',
        'Check your Ration Kit value, Separate Cash Zakat amount, and Pending vs Given delivery status.',
        'Update your phone number, address, family member counts, bank/UPI account, and Aadhaar photo or PDF.',
        'Browse trusted partner hospitals and help desks under Guidance.',
      ],
      restrictions: [
        'You only see assistance records linked to your own household — never other families or donor data.',
        'You cannot mark your own delivery status as Given or bypass Admin verification on phone/bank/KYC updates.',
      ],
      editApprovalGuide: {
        canBypass: 'No — Beneficiaries cannot bypass verification when updating profile or bank details.',
        whatHappensAfterEdit: [
          'When you update your Phone, Address, Family Members, Bank Details, or Aadhaar on /beneficiary-portal/profile and click "Submit for Verification", the request goes to team verifiers.',
          'A "Pending Approval" banner appears on your profile while your existing bank/phone details remain unchanged and protected.',
        ],
        howToBypass: [
          'Bypass is not available to Beneficiary accounts so payout details cannot be changed without team confirmation.',
        ],
        whatHappensOnApproveOrReject: [
          'When Approved: Your updated phone, address, family counts, and bank/UPI details become active for upcoming aid and ration tier calculation.',
          'When Rejected: Your proposed edits are declined and your earlier verified records stay intact.',
        ],
      },
      aiScanGuide: {
        supportedFiles: 'Aadhaar Photos (PNG / JPG / WebP) and e-Aadhaar PDFs on My Profile.',
        stepsAndBehavior: [
          'On /beneficiary-portal/profile, attach your clear Aadhaar photo or downloaded e-Aadhaar PDF and submit.',
          'Team verifiers can run AI ID/Aadhaar Scan on your uploaded image or PDF from the staff side to verify your Name, Aadhaar Number, DOB, Gender, and Address cleanly.',
          'Your uploaded Aadhaar file stays private and is never published on public pages.',
        ],
      },
      pages: BENEFICIARY_PAGES,
      quickSteps: [
        {
          title: 'Check Ration Kit or Cash Aid Status',
          steps: [
            'Sign in to Beneficiary Home -> check the Delivery Status badge on your card (**Pending** vs **Given**).',
          ],
        },
        {
          title: 'Update Family Size, Bank Account or Aadhaar',
          steps: [
            'Open My Profile -> Edit Profile -> update Mandatory Name/Phone/Address & Optional Family/Bank/Aadhaar -> Submit for Verification.',
          ],
        },
      ],
    };
  }

  if (targetRole === 'User') {
    const isActualNormalUser = viewerProfile && normalizeGuideRole(viewerProfile.role) === 'User';
    const privileges = isActualNormalUser ? buildPrivilegeMatrix(viewerProfile) : undefined;
    const accessiblePages = isActualNormalUser
      ? TEAM_CORE_PAGES.filter((p) => (!p.moduleKey ? true : hasModulePermission(viewerProfile, p.moduleKey, p.requiredPerm || 'read')))
      : TEAM_CORE_PAGES.filter((p) => p.moduleKey !== 'users' && p.moduleKey !== 'settings');

    return {
      roleId: 'User',
      title: 'Normal User (Staff / Member) Guide',
      subtitle: isActualNormalUser
        ? 'Live guide matched to your exact privileges, Edit/Approval rules & AI Scanning'
        : 'Privilege-filtered operational guide for Standard Users',
      badgeText: 'Privilege-Based Access',
      docPath: 'docs/user-guides/role-normal-user.md',
      whatYouSeeAndDo: [
        'Your Dashboard shows only modules where an Admin granted you View, Add, Edit, or Delete privileges.',
        'Scan payment screenshots/PDFs on Donations and ID/Aadhaar files on Donors/Beneficiaries (when those modules are permitted).',
        'Check mandatory (*) fields on every form before saving.',
      ],
      restrictions: [
        'Modules without Read permission remain hidden; View-only permissions hide Add/Edit/Delete buttons.',
        'When a module Verification Mode is Mandatory, Standard Users cannot click "Bypass & Apply" — edits must be approved by Verifiers.',
      ],
      editApprovalGuide: {
        canBypass: 'Only when the module Verification Mode is set to Optional — OR when editing an Active / Completed Campaign or Appeal.',
        whatHappensAfterEdit: [
          'If Verification Mode is Disabled: Your edits save immediately.',
          'If Verification Mode is Mandatory or Optional: Clicking Save opens the "Verification Request" popup showing Old -> New field changes and the Verifier checklist.',
          'Click "Dispatch Request" after selecting at least the minimum required Verifiers (`Need X more`). Your edit waits in Verifications without overwriting live data yet.',
        ],
        howToBypass: [
          'If the "Bypass & Apply" button appears at the bottom of the Verification Request popup (available when Verification Mode is Optional, or on Active/Completed Campaigns & Appeals), click "Bypass & Apply" to save directly without waiting.',
          'If "Bypass & Apply" is NOT shown (Mandatory mode), you must select the required Verifiers and dispatch the request.',
        ],
        whatHappensOnApproveOrReject: [
          'When Quorum Approved in /verifications: Changes immediately apply live, connected Case Number folders & Donations sync, and Campaign/Appeal Goal bars recalculate.',
          'When Rejected: Queued edits are canceled cleanly and the previous record stays untouched.',
        ],
      },
      aiScanGuide: {
        supportedFiles: 'Images (PNG / JPG / WebP) and PDFs — works on both newly selected files AND already-saved Storage attachments.',
        stepsAndBehavior: [
          'Donation Receipt Scan: Upload screenshot or PDF (or open an existing donation receipt) and click "Scan Attachment (Image / PDF) With AI". AI fills Amount, UTR, Date, Payment Method (`Online Payment`), Online App (`GPay`/`PhonePe`/etc.), Sender/Receiver UPI, and auto-matches the Donor profile by UPI or Name.',
          'ID & Aadhaar Scan: On Donors / Beneficiaries, upload an image or PDF (or click Scan Existing) to auto-fill Name, ID Proof Type, ID Number, Aadhaar Number, DOB (`YYYY-MM-DD`), Gender, and Address.',
          'Safety: AI Scan only fills inputs on your screen — nothing is saved until you click Save (and clear Verification if required).',
        ],
      },
      privileges,
      pages: accessiblePages,
      quickSteps: [
        {
          title: 'Submit an Edit When Verification Is Required',
          steps: [
            'Edit fields -> click Save -> inspect Old vs New summary inside Verification Request popup.',
            'Select Verifiers and click "Dispatch Request" (or click "Bypass & Apply" if Optional button appears).',
          ],
        },
        {
          title: 'Scan a Payment Screenshot / PDF Into a Donation',
          steps: [
            'Open Donations -> Record / Edit -> attach receipt screenshot or PDF -> click "Scan Attachment (Image / PDF) With AI".',
            'Confirm auto-filled Amount, UTR, Payment Method, App & Donor Link -> Save.',
          ],
        },
      ],
    };
  }

  if (targetRole === 'Admin') {
    const isActualAdmin = viewerProfile && normalizeGuideRole(viewerProfile.role) === 'Admin';
    const canManageUsers = isActualAdmin ? hasModulePermission(viewerProfile, 'users', 'create') || hasModulePermission(viewerProfile, 'users', 'read') : true;
    const canManageSettings = isActualAdmin ? hasModulePermission(viewerProfile, 'settings', 'read') : true;
    const privileges = isActualAdmin ? buildPrivilegeMatrix(viewerProfile) : undefined;

    const adminPages = isActualAdmin
      ? TEAM_CORE_PAGES.filter((p) => {
          if (p.moduleKey === 'users') return canManageUsers;
          if (p.moduleKey === 'settings') return canManageSettings;
          return true;
        })
      : TEAM_CORE_PAGES;

    return {
      roleId: 'Admin',
      title: 'Normal Admin User Guide',
      subtitle: 'Complete guide for Core Operations, Verification & Bypass powers, and AI Scanning',
      badgeText: 'Admin Role',
      docPath: 'docs/user-guides/role-admin.md',
      whatYouSeeAndDo: [
        'Full access to create, edit, verify, and publish Campaigns, Appeals/Leads, Donations, Donors, and Beneficiaries.',
        'Approve or Reject team, Donor Portal, and Beneficiary Portal requests under /verifications.',
        isActualAdmin
          ? `Optional User Management for your account: ${canManageUsers ? 'Enabled' : 'Restricted (Only Super Admin can grant)'}.`
          : 'Optional User Creation & System Settings: Enabled only if checked for your Admin profile.',
        'Run bulk Donation actions (Auto-Map Donor, Allocate to Cause, Unlink, Verify) across both Donations Registry and Initiative Donations.',
      ],
      restrictions: [
        'Cannot create/delete Users or edit global System Settings unless those optional checkboxes were granted by a Super Admin.',
        'Cannot modify or downgrade protected Super Admin accounts.',
      ],
      editApprovalGuide: {
        canBypass: 'Always able to Bypass on Campaign & Appeal Summary edits! On Donations, Donors & Beneficiaries, Bypass is available whenever that module’s Verification Mode is Optional.',
        whatHappensAfterEdit: [
          'If Verification Mode is Disabled: Saves immediately.',
          'If Verification Dialog opens: Shows Old -> New Change Summary and active Verifier checkboxes.',
          'Admins can click "Bypass & Apply" (on Campaigns/Appeals always, or whenever Optional mode is active) OR pick Verifiers and click "Dispatch Request" to log a formal multi-person review.',
        ],
        howToBypass: [
          'When saving an edit on Campaign Summary or Appeal Summary, the "Verification Request" popup displays a "Bypass & Apply" button specifically for Admins/Super Admins (and on Active/Completed drives).',
          'Click "Bypass & Apply" -> the system automatically cleans up any stale pending requests on that record and applies your changes immediately!',
          'Note: On Donations, Donors, or Beneficiaries, "Bypass & Apply" appears when that module’s Verification Mode in Settings is "Optional" (if set to "Mandatory", even Admins route through Verifications unless a Super Admin changes the setting).',
        ],
        whatHappensOnApproveOrReject: [
          'Approving in /verifications applies changes once Quorum is reached, cascades Case Number renames across Storage & Donations, and recalculates Campaign/Appeal goal totals.',
          'Every approval, rejection, and bypass is recorded cleanly in Audit History.',
        ],
      },
      aiScanGuide: {
        supportedFiles: 'Images (PNG / JPG / WebP) and PDFs — works on both new uploads AND existing saved receipts / ID proofs.',
        stepsAndBehavior: [
          'Donations AI Scan: Upload receipt image or PDF (or scan saved attachment) -> fills Amount, UTR, Date, Payment Method (`Online Payment`), Online App (`GPay`, `PhonePe`, etc.), Sender UPI, Receiver Details -> automatically searches Donors by UPI ID & Name to link Donor ID (or fill Donor Name if unmatched).',
          'Users, Donors & Beneficiaries AI Scan: Upload Photo or PDF (or click "Scan Existing ID / Aadhaar & Autofill") -> populates Name, ID Proof Type, ID Number, Aadhaar Number, DOB (`YYYY-MM-DD`), Gender, and Address. PDFs upload directly without resizing errors.',
          'After AI Scan fills the fields, review visually and click Save (or Bypass & Apply if prompted).',
        ],
      },
      privileges,
      pages: adminPages,
      quickSteps: [
        {
          title: 'Edit an Appeal / Campaign & Use Bypass & Apply',
          steps: [
            'Open Campaign or Appeal Summary -> Modify -> update Status, Visibility, Case ID, or Cover Image -> Save.',
            'In the Verification Request dialog, click "Bypass & Apply" to publish immediately (or select Verifiers and click Dispatch Request).',
          ],
        },
        {
          title: 'Bulk Verify Donations & Scan Receipts',
          steps: [
            'Use "Scan Attachment (Image / PDF) With AI" when adding/editing a payment, then Verify in bulk via the top batch bar.',
          ],
        },
      ],
    };
  }

  // Super Admin
  return {
    roleId: 'Super Admin',
    title: 'Super Admin Complete Guide',
    subtitle: 'Full control over Operations, Verification Modes, User Privileges, AI Scanning & Data Health',
    badgeText: 'Super Admin (Full Control)',
    docPath: 'docs/user-guides/role-super-admin.md',
    whatYouSeeAndDo: [
      'Unrestricted Create, View, Edit, Delete, and Approval powers across every module and portal.',
      'Assign Super Admin, Admin (with optional User Creation & Settings popup checkboxes), or Standard User granular permissions.',
      'Configure Verification Modes (`Mandatory`, `Optional`, `Disabled`), Minimum Approvals Quorum, and Authorized Verifiers in Settings.',
      'Run Data Health Scans, deduplicate shared Cover Images, normalize statuses, and monitor Cloud Usage & Storage quotas.',
    ],
    restrictions: [
      'Because Super Admins can bypass checks and run bulk Data Health tools, verify before deleting records or changing Case Numbers.',
    ],
    editApprovalGuide: {
      canBypass: 'Yes on Campaigns & Appeals (always) and on any module in Optional mode. Super Admin can also switch any module Verification Mode to Optional or Disabled in Settings.',
      whatHappensAfterEdit: [
        'If Verification Mode is Disabled: Saves right away.',
        'If Verification Mode is Mandatory or Optional: Shows Old -> New Change Summary and Verifiers list.',
        'Super Admin can click "Bypass & Apply" whenever available (always on Campaigns/Appeals, and on Optional modules) to apply immediately & auto-clear older pending requests, OR dispatch to Verifiers for multi-member Quorum audit.',
      ],
      howToBypass: [
        'Method 1 (Per-Record): Click "Bypass & Apply" inside the Verification Request popup when saving Campaigns, Appeals, or any Optional-mode record.',
        'Method 2 (System-Wide Policy): Open Settings -> Campaign / Lead / Donation / Donor / Beneficiary Settings and change Verification Mode from "Mandatory" to "Optional" (enables Bypass button everywhere) or "Disabled" (skips dialog completely).',
      ],
      whatHappensOnApproveOrReject: [
        'On Approval (or Case Number Bypass): Linked Donations update `caseId`/`linkCaseId`, Storage document folders rename cleanly while preserving shared `/backgrounds/{Purpose}/` images, and Campaign/Appeal Goal totals recalculate automatically.',
        'All approvals and rejections stay logged permanently in Audit History.',
      ],
    },
    aiScanGuide: {
      supportedFiles: 'Images (PNG / JPG / WebP) and PDFs across Donations, Public Donate, Users, Donors, Beneficiaries & /extractor.',
      stepsAndBehavior: [
        'Donation Receipt AI Scan: Handles both local uploads and already-saved Cloud Storage screenshots/PDFs; updates controlled Payment Method & App dropdowns, Amount, UTR, Date, UPI handles, Receiver info, and Donor auto-matching.',
        'ID / Aadhaar AI Scan: Handles front-only/partial IDs and e-Aadhaar PDFs across Users, Donors & Beneficiaries (`Scan Existing` + new file uploads) with automatic `YYYY-MM-DD` date normalization and PDF-safe uploads.',
        'API Error Visibility: Any AI service or unreadable-file issue surfaces the exact error message cleanly in a toast without altering existing data.',
      ],
    },
    pages: [
      ...TEAM_CORE_PAGES,
      {
        title: 'Data Health & Automatic Cleanup',
        route: '/settings/data-health',
        purpose: 'Scan records, normalize legacy statuses ("Archived" -> "Completed"), deduplicate cover images, and recalculate totals.',
        fieldDetails: [
          { name: 'Run Health Scan & Fix Selected', required: 'Optional', explanation: 'Finds missing fields, legacy statuses, or duplicate covers and repairs them safely.' },
          { name: 'Recalculate Totals', required: 'Optional', explanation: 'Re-syncs all Campaign and Appeal collected & Zakat cash amounts from verified donations.' },
        ],
      },
      {
        title: 'Cloud Usage & Billing Monitor',
        route: '/settings/usage',
        purpose: 'Inspect Firestore activity, Cloud Storage usage against the 5 GB free tier, and monthly egress quotas.',
        fieldDetails: [
          { name: 'Storage & Database / Billing / Quota Tabs', required: 'Optional', explanation: 'Monitor monthly usage percentages and tier thresholds.' },
        ],
      },
    ],
    quickSteps: [
      {
        title: 'Configure Verification Mode & Bypass Rules per Module',
        steps: [
          'Open Settings -> pick Campaign / Lead / Donation / Donor / Beneficiary Settings.',
          'Set Verification Mode (`Mandatory`, `Optional`, or `Disabled`), Minimum Approvals, and Authorized Verifiers -> Save.',
        ],
      },
      {
        title: 'Assign Admin with Custom User Creation / Settings Checkboxes',
        steps: [
          'Open Users -> Create or Edit User -> Organization tab -> pick Access Role = Admin -> toggle User Creation & System Settings checkboxes in the popup -> Save.',
        ],
      },
    ],
  };
}
