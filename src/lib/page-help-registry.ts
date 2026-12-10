/**
 * Route-aware Help Guide Registry for signed-in users (Donors, Beneficiaries, Staff, and Admins).
 * Written in plain, non-technical everyday language with clear Mandatory vs Optional field markers.
 */

export type FieldRequirement = 'Mandatory' | 'Conditional' | 'Optional';

export interface PageHelpFieldSpec {
  name: string;
  required: FieldRequirement;
  possibleValues: string[];
  meaning: string;
}

export interface PageHelpUseCase {
  title: string;
  steps: string[];
}

export interface PageHelpEntry {
  id: string;
  title: string;
  module: string;
  routePattern: string;
  audience: string;
  overview: string;
  docPath: string;
  relatedDocs?: { label: string; path: string }[];
  fieldsAndValues: PageHelpFieldSpec[];
  useCases: PageHelpUseCase[];
  calculationsAndImpact: string[];
  tipsAndPrecautions: string[];
}

const EXACT_PUBLIC_ROUTES = new Set([
  '/',
  '/public',
  '/public-initiatives',
  '/public-summary',
  '/donate',
  '/guidance',
  '/login',
  '/portal-login',
  '/portal-register',
  '/_offline',
]);

const PUBLIC_PREFIXES = ['/campaign-public', '/leads-public', '/info', '/auth'];

/** Returns true for public/guest/login pages where the signed-in Page Guide button stays hidden. */
export function isPublicRoute(pathname?: string | null): boolean {
  if (!pathname) return true;
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (EXACT_PUBLIC_ROUTES.has(normalized)) return true;
  return PUBLIC_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`));
}

function normalizeRouteKey(pathname: string): string {
  return pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '-') || 'home';
}

const FIELD_INITIATIVE_STATUS: PageHelpFieldSpec = {
  name: 'Progress Status',
  required: 'Mandatory',
  possibleValues: ['Upcoming', 'Active', 'Completed'],
  meaning:
    'Pick "Upcoming" for planned drives not started yet, "Active" while help or fundraising is open, and "Completed" once the work or target is finished.',
};

const FIELD_PUBLIC_VISIBILITY: PageHelpFieldSpec = {
  name: 'Show on Public Website',
  required: 'Mandatory',
  possibleValues: ['Hold (Hidden)', 'Ready to Publish', 'Published (Live)'],
  meaning:
    '"Hold" keeps it private inside the team. "Ready to Publish" puts it in the waiting queue. "Published" shows it on the public website and Donor Portal.',
};

const FIELD_AUTHENTICITY: PageHelpFieldSpec = {
  name: 'Verification / Authenticity Status',
  required: 'Mandatory',
  possibleValues: ['Pending Verification', 'Verified', 'On Hold', 'Need More Details', 'Rejected'],
  meaning:
    'Only "Verified" cases can go live on the website. "On Hold", "Need More Details", or "Rejected" stay separated in team tabs so unverified requests are not shown publicly.',
};

const FIELD_PRIORITY: PageHelpFieldSpec = {
  name: 'Urgency / Priority Level',
  required: 'Optional',
  possibleValues: ['Urgent', 'High', 'Medium', 'Low'],
  meaning:
    'Higher urgency moves life-saving operations or critical family needs to the top of the list so donors see them first.',
};

const FIELD_DONATION_TYPES: PageHelpFieldSpec = {
  name: 'Allowed Charity Categories',
  required: 'Mandatory',
  possibleValues: ['Zakat', 'Sadaqah', 'Lillah', 'Fitra', 'Fidiya', 'Interest', 'Loan', 'Monthly Contribution'],
  meaning:
    'Select which charity funds are permitted for this cause. Only verified donations matching your selected categories fill the main Goal progress bar; other types are counted under "Apart From Goal".',
};

const RULE_GOAL_TOTALS =
  'Only "Verified" donations whose charity type matches the allowed categories count toward the Goal progress bar. Pending or Canceled entries are never added to raised totals.';

const RULE_ZAKAT_SEPARATE =
  'If cash Zakat is given separately to Zakat-eligible families, that cash is subtracted from Zakat goal funds so remaining Zakat balance and separate cash aid stay accurate without double counting.';

const RULE_CASE_ID =
  'Each Campaign and Appeal receives a unique Case Number (DDMMYYYYXX). If you change it later, all linked donations and attached files stay automatically connected.';

const RULE_SHARED_BG =
  'Preset or custom cover images are stored in shared Purpose folders (Medical, Education, Relief, Ration, General). Reusing an existing picture avoids saving duplicate copies.';

const RULE_EDIT_APPROVAL_BYPASS =
  'After clicking Save/Update: If Verification Mode is Disabled, changes apply right away. If Mandatory or Optional, the Verification Request dialog shows Old vs New changes and asks you to pick verifiers. When Optional (or when Admin / Super Admin edits a Campaign or Appeal, or when a Campaign/Appeal is Active or Completed), clicking "Bypass & Apply" saves immediately and clears older pending requests. Otherwise click "Dispatch Request" to queue it under Verifications -> My Tasks until Quorum (minimum approvals) is met.';

const RULE_DONOR_BENEFICIARY_APPROVAL =
  'When a Donor or Beneficiary submits a profile update (Phone, Address, Bank, UPI, PAN, or Aadhaar), the update does not overwrite the record right away. It creates a Pending Approval request visible as a banner on your profile until an Admin or Verifier approves it under Verifications. Portal users cannot bypass this safety check.';

const RULE_AI_SCAN_DONATION =
  'AI Receipt Scan (Image / PDF): Upload a payment screenshot or PDF receipt (or scan an already-uploaded one) and click "Scan Attachment (Image / PDF) With AI". AI reads Amount, UTR/Reference ID, Payment Date, Payment App (GPay/PhonePe/Paytm/Amazon Pay/WhatsApp Pay/Bank Transfer), Sender UPI, and Receiver Details. It also matches existing Donor profiles by UPI/Name (1 match auto-links Donor + saves UPI; multiple matches open the picker; no match fills Donor Name from Sender Name). Nothing saves permanently until you submit.';

const RULE_AI_SCAN_ID =
  'AI ID & Aadhaar Scan (Image / PDF): Both "Scan ID Artifact" and "Scan Aadhaar & Autofill" accept PNG/JPG/WebP photos or PDFs (new uploads or already-saved proofs). AI reads Name, ID Type, ID Number, Aadhaar Number, DOB (YYYY-MM-DD), Gender, and Address into the form fields without altering saved records until you click Save/Submit.';

const PORTAL_DONOR_DOCS = [
  { label: 'Donor Dashboard Guide', path: 'docs/user-guides/donor-portal.md' },
  { label: 'My Donations & Receipts Guide', path: 'docs/user-guides/donor-portal-donations.md' },
  { label: 'Donor Profile & KYC Guide', path: 'docs/user-guides/donor-portal-profile.md' },
  { label: 'Public Donate Page Guide', path: 'docs/user-guides/donate.md' },
];

const PORTAL_BENEFICIARY_DOCS = [
  { label: 'Beneficiary Dashboard Guide', path: 'docs/user-guides/beneficiary-portal.md' },
  { label: 'My Family & KYC Profile Guide', path: 'docs/user-guides/beneficiary-portal-profile.md' },
  { label: 'Portal Security Settings Guide', path: 'docs/user-guides/beneficiary-portal-settings.md' },
];

const STAFF_COMMON_DOCS = [
  { label: 'All Page User Guides', path: 'docs/user-guides/registry-index.md' },
  { label: 'Appeals & Leads Guide', path: 'docs/user-guides/leads-members.md' },
  { label: 'Campaigns Guide', path: 'docs/user-guides/campaign-members.md' },
  { label: 'Donations Registry Guide', path: 'docs/user-guides/donations.md' },
];

const PAGE_HELP_MAP: Record<string, Omit<PageHelpEntry, 'docPath'>> = {
  // ---------------- PORTAL: DONOR ----------------
  '/donor-portal': {
    id: 'donor-portal',
    title: 'Donor Home (Your Giving Summary)',
    module: 'Donor Portal',
    routePattern: '/donor-portal',
    audience: 'Donors & Contributors',
    overview:
      'Your personal home screen to check your total verified donations, see whether any recent payment is still waiting for confirmation, and browse active causes that need support.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Quick Portal Sections',
        required: 'Optional',
        possibleValues: ['Dashboard', 'My Donations', 'Active Causes', 'My Profile', 'Security Settings'],
        meaning: 'Use the menu tabs to download official receipts, explore open appeals, or update your PAN / UPI / phone details.',
      },
      {
        name: 'Donation Verification Badge',
        required: 'Optional',
        possibleValues: ['Verified', 'Pending', 'Canceled'],
        meaning: '"Verified" means the team confirmed your payment and your receipt is ready. "Pending" means your bank/UPI screenshot is being checked.',
      },
    ],
    useCases: [
      {
        title: 'Check your total verified donations and recent receipts',
        steps: [
          'Look at the summary cards at the top to see your total verified giving.',
          'Open "My Donations" to filter by date or download/print any receipt.',
        ],
      },
      {
        title: 'Donate again to an urgent medical or education appeal',
        steps: [
          'Open "Causes" from your Donor menu (or click "Donate Now").',
          'Pick an active Appeal or Campaign, submit your UPI/bank payment, and upload your receipt screenshot or PDF.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Your total giving card counts only "Verified" donations linked to your Donor account.',
      'If you donated using your registered Phone Number or UPI ID without signing in, staff can link that donation to your history so it appears here automatically.',
    ],
    tipsAndPrecautions: [
      'Keep your UPI IDs and Phone Number updated under "My Profile" so every payment matches your account automatically.',
    ],
  },

  '/donor-portal/donations': {
    id: 'donor-portal-donations',
    title: 'My Donations & Official Receipts',
    module: 'Donor Portal',
    routePattern: '/donor-portal/donations',
    audience: 'Donors & Contributors',
    overview:
      'Complete list of all contributions linked to your account. Check payment confirmation status, see which Campaign or Appeal your money supported, and open printable receipts.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Search & Category Filter',
        required: 'Optional',
        possibleValues: ['All Categories', 'Zakat', 'Sadaqah', 'Lillah', 'Fitra', 'Fidiya', 'Monthly Contribution'],
        meaning: 'Filter your past gifts by charity category or search by receipt/reference number.',
      },
      {
        name: 'Receipt Status',
        required: 'Optional',
        possibleValues: ['Verified (Receipt Ready)', 'Pending Confirmation', 'Canceled'],
        meaning: 'Only Verified donations generate an official downloadable/printable receipt.',
      },
    ],
    useCases: [
      {
        title: 'Download or print a donation receipt',
        steps: [
          'Find the Verified donation row in the list.',
          'Click the "View Receipt" button on that row to open the official formatted receipt, then click Print / Save as PDF.',
        ],
      },
    ],
    calculationsAndImpact: [
      'If one payment was split across multiple categories (for example part Zakat and part Sadaqah), the split breakdown is clearly shown on the receipt.',
    ],
    tipsAndPrecautions: [
      'If a recent payment still shows "Pending", allow our finance team 24–48 hours to match the UTR/reference number.',
    ],
  },

  '/donor-portal/causes': {
    id: 'donor-portal-causes',
    title: 'Causes & Appeals You Can Support',
    module: 'Donor Portal',
    routePattern: '/donor-portal/causes',
    audience: 'Donors & Contributors',
    overview:
      'Browse active Community Campaigns and verified individual Appeals (Medical surgeries, School/College fees, Ration kits) and see completed drives you can review for transparency.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Cause Sections',
        required: 'Optional',
        possibleValues: ['Urgent Appeals', 'Ongoing Campaigns & Appeals', 'Completed Causes'],
        meaning: 'Urgent items are shown first so time-sensitive hospital or family needs get immediate help.',
      },
      {
        name: 'Charity Categories Accepted',
        required: 'Optional',
        possibleValues: ['Zakat Eligible', 'Sadaqah', 'Lillah', 'All Types'],
        meaning: 'Each cause card shows which donation types (such as Zakat or Sadaqah) are eligible for that case.',
      },
    ],
    useCases: [
      {
        title: 'Support a specific verified Appeal or Campaign',
        steps: [
          'Tap any cause card to read the story, required target amount, and remaining gap.',
          'Click "Donate" on that cause to jump straight to the payment form pre-linked to it.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Progress bars reflect only verified donations matching that cause’s permitted charity types.',
    ],
    tipsAndPrecautions: [
      'Before donating Zakat, check that "Zakat" is listed under that cause’s accepted categories.',
    ],
  },

  '/donor-portal/profile': {
    id: 'donor-portal-profile',
    title: 'My Donor Profile, PAN & Payment Handles',
    module: 'Donor Portal',
    routePattern: '/donor-portal/profile',
    audience: 'Donors & Contributors',
    overview:
      'View and request updates to your contact details, address, PAN number (for tax/80G records), UPI IDs, bank account numbers, and Aadhaar ID.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Full Name',
        required: 'Mandatory',
        possibleValues: ['Your legal or preferred donor name'],
        meaning: 'Printed on your official donation receipts.',
      },
      {
        name: 'Mobile Number & Email Address',
        required: 'Mandatory',
        possibleValues: ['10-digit mobile number', 'Valid email address'],
        meaning: 'Used for login, WhatsApp/Email receipt delivery, and matching your donations.',
      },
      {
        name: 'Residential Address',
        required: 'Optional',
        possibleValues: ['Full postal address with city/pincode'],
        meaning: 'Helpful if you need physical receipts or formal 80G documentation.',
      },
      {
        name: 'PAN Number',
        required: 'Optional',
        possibleValues: ['10-character PAN (e.g. ABCDE1234F)'],
        meaning: 'Optional unless you require PAN printed on tax-exemption receipts.',
      },
      {
        name: 'UPI IDs & Bank Accounts',
        required: 'Optional',
        possibleValues: ['e.g. name@okicici', 'Bank Name + Account Number + IFSC'],
        meaning: 'Adding the UPI handle(s) you pay from lets the organization automatically link your future transfers to your profile.',
      },
      {
        name: 'Aadhaar & Other ID Document Upload',
        required: 'Optional',
        possibleValues: ['JPG / PNG / WebP photo or PDF file'],
        meaning: 'Upload your Aadhaar or ID document when verifying your profile. Files stay private and wait for Admin review when submitted.',
      },
      {
        name: 'Pending Approval Notice Banner',
        required: 'Optional',
        possibleValues: ['Shown automatically while an edit waits for Admin review'],
        meaning: 'Appears if you already sent a profile update request so you know your previous details stay active until approved.',
      },
    ],
    useCases: [
      {
        title: 'Add a new UPI ID, PAN Number, or Aadhaar and track approval',
        steps: [
          'Click "Edit Profile" in the top-right of your card.',
          'Fill your Mandatory fields (Name, Phone, Email) and any Optional details (PAN, UPI ID, Bank, Aadhaar).',
          'Click "Submit for Approval" — a Pending Approval banner appears until an Admin approves your change in Verifications.',
          'Once approved, your new PAN and UPI handles automatically appear on receipts and match future payments.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_DONOR_BENEFICIARY_APPROVAL],
    tipsAndPrecautions: [
      'A notice banner appears while a profile update is waiting for approval; donors cannot bypass verification.',
    ],
  },

  '/donor-portal/settings': {
    id: 'donor-portal-settings',
    title: 'Donor Security & Password Settings',
    module: 'Donor Portal',
    routePattern: '/donor-portal/settings',
    audience: 'Donors & Contributors',
    overview: 'Update your login password and manage how you receive updates and receipts.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Current & New Password',
        required: 'Mandatory',
        possibleValues: ['Minimum 6 characters'],
        meaning: 'Required only when changing your Donor Portal password.',
      },
    ],
    useCases: [
      {
        title: 'Change your portal password',
        steps: ['Enter your current password, choose a strong new password, and save.'],
      },
    ],
    calculationsAndImpact: ['Your new password takes effect immediately on your next sign-in.'],
    tipsAndPrecautions: ['Never share your OTP or password with anyone.'],
  },

  '/donor-portal/receipt/[donationId]': {
    id: 'donor-portal-receipt',
    title: 'Official Donation Receipt',
    module: 'Donor Portal',
    routePattern: '/donor-portal/receipt/[donationId]',
    audience: 'Donors & Staff',
    overview: 'Printable official receipt showing donor name, verified amount, transaction reference, category split, and linked cause.',
    relatedDocs: PORTAL_DONOR_DOCS,
    fieldsAndValues: [
      {
        name: 'Receipt Details Displayed',
        required: 'Optional',
        possibleValues: ['Receipt ID', 'Donor Name & PAN', 'Amount & Date', 'Payment Mode & UTR', 'Category Split'],
        meaning: 'Read-only verified record ready to print or save as a PDF.',
      },
    ],
    useCases: [
      {
        title: 'Save a PDF copy of your receipt',
        steps: ['Click "Print / Download Receipt" and select "Save as PDF" in your browser or phone print screen.'],
      },
    ],
    calculationsAndImpact: ['Reflects the verified amount and split recorded by the organization.'],
    tipsAndPrecautions: ['If any donor name or PAN spelling needs correction, update it in Donor Profile or contact support.'],
  },

  // ---------------- PORTAL: BENEFICIARY ----------------
  '/beneficiary-portal': {
    id: 'beneficiary-portal',
    title: 'Beneficiary Home (My Aid & Support Status)',
    module: 'Beneficiary Portal',
    routePattern: '/beneficiary-portal',
    audience: 'Registered Beneficiaries',
    overview:
      'Your personal dashboard to check every help campaign or appeal linked to your family, view Ration Kit or Zakat Cash amounts assigned to you, and track whether delivery is Pending or Given.',
    relatedDocs: PORTAL_BENEFICIARY_DOCS,
    fieldsAndValues: [
      {
        name: 'Aid Delivery Status',
        required: 'Optional',
        possibleValues: ['Pending', 'Given'],
        meaning: '"Pending" means your assistance is approved/scheduled and not yet handed over. "Given" confirms you have received it.',
      },
      {
        name: 'Zakat Eligibility Badge',
        required: 'Optional',
        possibleValues: ['Zakat Eligible', 'Standard Aid Only'],
        meaning: 'Shows whether the review team marked your profile eligible for direct Zakat assistance.',
      },
    ],
    useCases: [
      {
        title: 'Check if your Ration Kit or financial help is ready',
        steps: [
          'Sign in and view the "Linked Assistance" cards on your Dashboard.',
          'Check whether status reads "Pending" or "Given" and inspect the assigned amount/kit details.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Shows only the assistance drives specifically linked to your verified Beneficiary account.',
    ],
    tipsAndPrecautions: [
      'If your verification badge shows "On Hold" or "Pending", open "My Profile" to make sure your Aadhaar and family details are complete.',
    ],
  },

  '/beneficiary-portal/profile': {
    id: 'beneficiary-portal-profile',
    title: 'My Family, Address & Bank / KYC Profile',
    module: 'Beneficiary Portal',
    routePattern: '/beneficiary-portal/profile',
    audience: 'Registered Beneficiaries',
    overview:
      'Keep your mobile number, home address, family member count, bank account/UPI details, and Aadhaar card up to date so the team can verify your request quickly.',
    relatedDocs: PORTAL_BENEFICIARY_DOCS,
    fieldsAndValues: [
      {
        name: 'Full Name & Mobile Number',
        required: 'Mandatory',
        possibleValues: ['Full legal name', '10-digit active mobile number'],
        meaning: 'Needed so field volunteers can contact you for verification and aid handover.',
      },
      {
        name: 'Home Address',
        required: 'Mandatory',
        possibleValues: ['House/Street, Area/Mohalla, Solapur'],
        meaning: 'Used for home verification visits and ration kit delivery.',
      },
      {
        name: 'Family Details',
        required: 'Optional',
        possibleValues: ['Total Members', 'Earning Members', 'Male / Female count', 'Occupation'],
        meaning: 'Helps determine the correct Ration Kit size (e.g., 1 member vs 2–4 vs 5+ members) and Zakat eligibility.',
      },
      {
        name: 'Bank Account & UPI ID',
        required: 'Optional',
        possibleValues: ['Bank Name, Account Number, IFSC', 'UPI ID'],
        meaning: 'Needed if medical or financial aid is transferred directly to your bank account.',
      },
      {
        name: 'Aadhaar Proof Upload',
        required: 'Conditional',
        possibleValues: ['Photo (JPG/PNG) or e-Aadhaar PDF'],
        meaning: 'May be required depending on organization verification rules before receiving Zakat or major aid.',
      },
      {
        name: 'Pending Approval Banner',
        required: 'Optional',
        possibleValues: ['Shown while your submitted changes await team review'],
        meaning: 'Your existing phone and bank details remain unchanged until a team verifier approves the request.',
      },
    ],
    useCases: [
      {
        title: 'Update your phone number, family size, or bank details & get approval',
        steps: [
          'Click "Edit Profile", confirm Mandatory fields (Name, Phone, Address), and update Family Count, Bank Details, or Aadhaar (Image/PDF).',
          'Click "Submit for Verification". Your old details stay safe until an Admin or Verifier approves the update.',
          'Once approved, the Pending Approval notice disappears and your updated account is ready for aid.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_DONOR_BENEFICIARY_APPROVAL],
    tipsAndPrecautions: ['Your Aadhaar and phone details are kept private and are never shown on the public website.'],
  },

  '/beneficiary-portal/settings': {
    id: 'beneficiary-portal-settings',
    title: 'Beneficiary Account Security',
    module: 'Beneficiary Portal',
    routePattern: '/beneficiary-portal/settings',
    audience: 'Registered Beneficiaries',
    overview: 'Change your login password and keep your Beneficiary Portal account secure.',
    relatedDocs: PORTAL_BENEFICIARY_DOCS,
    fieldsAndValues: [
      {
        name: 'Password Update',
        required: 'Mandatory',
        possibleValues: ['At least 6 characters'],
        meaning: 'Used whenever you want to set a new password.',
      },
    ],
    useCases: [{ title: 'Change your password', steps: ['Enter your current password and new password, then click Save.'] }],
    calculationsAndImpact: ['Takes effect immediately on your next sign-in.'],
    tipsAndPrecautions: ['Remember to log out if using a shared family or cyber-cafe phone.'],
  },

  // ---------------- STAFF / MEMBER / ADMIN WORKSPACES ----------------
  '/dashboard': {
    id: 'dashboard',
    title: 'Team Command Center (Dashboard)',
    module: 'Core Workspace',
    routePattern: '/dashboard',
    audience: 'Organization Staff, Volunteers & Admins',
    overview:
      'Your main home screen after signing in. Shows quick numbers (Verified Donations, Active Campaigns, Urgent Appeals, Pending Approvals) and shortcuts to every section your role can access.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Dashboard Module Cards',
        required: 'Optional',
        possibleValues: ['Campaigns', 'Appeals / Leads', 'Donations', 'Donors', 'Beneficiaries', 'Users', 'Verifications', 'Analytics', 'Settings'],
        meaning: 'You will only see the modules your Admin has permitted for your account.',
      },
      {
        name: 'Top Summary Counters',
        required: 'Optional',
        possibleValues: ['Total Raised', 'Active Campaigns', 'Pending Approvals', 'Total Families Helped'],
        meaning: 'Calculated live from verified records.',
      },
    ],
    useCases: [
      {
        title: 'Start your daily work',
        steps: [
          'Check if there are Pending Verifications waiting for review in the top alert or bell icon.',
          'Open Urgent Appeals or Active Campaigns that need donations or beneficiary updates.',
          'Click any module card (Donations, Beneficiaries, Donors, etc.) to go straight there.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS],
    tipsAndPrecautions: [
      'Admins without User Creation access will see core operations while User Management stays restricted to Super Admin.',
    ],
  },

  '/profile': {
    id: 'profile',
    title: 'My Staff Profile & Active Devices',
    module: 'Account',
    routePattern: '/profile',
    audience: 'Signed-In Staff & Admins',
    overview:
      'Check your Login ID, Role, Organization Title, Permissions summary, linked Donor/Beneficiary portal access, and see which browsers/devices are signed into your account.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Account Status',
        required: 'Optional',
        possibleValues: ['Active', 'Inactive'],
        meaning: 'Only Active accounts can sign in. Only a Super Admin or User Manager can reactivate an Inactive account.',
      },
      {
        name: 'Access Role',
        required: 'Optional',
        possibleValues: ['Super Admin', 'Admin', 'User', 'Donor', 'Beneficiary'],
        meaning: 'Shows which areas of the platform you can view, create, edit, or approve.',
      },
    ],
    useCases: [
      {
        title: 'Check your role or sign out of an old phone',
        steps: [
          'Open "My Profile" from the top-right initials menu.',
          'Review your role/permissions or revoke unfamiliar device sessions in the Sessions list.',
        ],
      },
    ],
    calculationsAndImpact: ['Role and permission changes take effect automatically without requiring manual refresh.'],
    tipsAndPrecautions: ['Always sign out or revoke sessions on shared computers.'],
  },

  '/analytics': {
    id: 'analytics',
    title: 'Reports & Analytics',
    module: 'Analytics',
    routePattern: '/analytics',
    audience: 'Staff with Analytics Access & Admins',
    overview:
      'View visual charts and category breakdowns for Zakat, Sadaqah, Ration, Medical, and Education fundraising, plus donor/beneficiary growth across any timeframe.',
    relatedDocs: [
      { label: 'Financial Summary Guide', path: 'docs/user-guides/donations-summary.md' },
      ...STAFF_COMMON_DOCS,
    ],
    fieldsAndValues: [
      {
        name: 'Report Views',
        required: 'Optional',
        possibleValues: ['General / Financial Overview', 'Records Overview', 'Media & Attachments'],
        meaning: 'Switch between money/category charts and overall record volume.',
      },
      {
        name: 'Date Period Filter',
        required: 'Optional',
        possibleValues: ['All Time', 'This Month', 'Last 3 Months', 'This Year', 'Daily / Weekly / Monthly'],
        meaning: 'Filters charts and breakdowns to your chosen period.',
      },
    ],
    useCases: [
      {
        title: 'Check monthly Zakat vs Sadaqah collections',
        steps: [
          'Select "This Month" or "This Year" at the top.',
          'Review the charity category totals and compare with the Donations Summary page.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS],
    tipsAndPrecautions: ['Remember Pending and Canceled payments are excluded from all confirmed income charts.'],
  },

  '/verifications': {
    id: 'verifications',
    title: 'Approvals & Audit History (Verifications)',
    module: 'Verifications',
    routePattern: '/verifications',
    audience: 'Verifiers, Admins & Super Admin',
    overview:
      'Review and approve (or reject) changes submitted for Campaigns, Appeals, Beneficiaries, Donors, or Donations before they go live.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Verification Tabs',
        required: 'Optional',
        possibleValues: ['My Tasks', 'Global Pipeline', 'Audit History'],
        meaning: '"My Tasks" lists requests assigned to you; "Global Pipeline" shows all open pending requests; "Audit History" shows a compact table of completed decisions with a Review Audit button.',
      },
      {
        name: 'Old vs New Change Diff & Quorum Counter',
        required: 'Optional',
        possibleValues: ['Old Value -> New Value', 'Quorum (e.g. 1 / 1 Verified)'],
        meaning: 'Shows exactly which fields were edited and how many verifier approvals are needed before changes go live.',
      },
      {
        name: 'Decision & Reviewer Remark',
        required: 'Mandatory',
        possibleValues: ['Approve', 'Reject', 'Optional Remark / Comment'],
        meaning: '"Approve" applies the edits when quorum is reached and triggers post-approval syncs; "Reject" discards the proposed edits cleanly.',
      },
    ],
    useCases: [
      {
        title: 'Review, Approve, or Reject a submitted edit',
        steps: [
          'Open "My Tasks" or "Global Pipeline" and click Review on any item.',
          'Inspect every highlighted Old -> New field change inside the Review dialog.',
          'Click "Approve" (changes immediately go live once required Quorum approvals complete; Case Number renames & goal totals sync automatically) or click "Reject" to keep the old record untouched.',
        ],
      },
      {
        title: 'Audit past approvals and rejections',
        steps: [
          'Switch to the "Audit History" tab.',
          'Scan the compact table by Module, Requester, Date, Quorum Status, and Final Outcome, or click "Review Audit" for full details.',
        ],
      },
    ],
    calculationsAndImpact: [
      RULE_EDIT_APPROVAL_BYPASS,
      'When an Appeal/Campaign Case Number or Donation status is approved here, linked records, attachment folders, and Campaign/Appeal goal totals update automatically.',
    ],
    tipsAndPrecautions: [
      'Admins/Super Admins can configure Verification Mode (Mandatory, Optional, Disabled), Min Approvals, and Authorized Verifiers inside Settings -> Campaign / Lead / Donation / Donor / Beneficiary Settings.',
    ],
  },

  '/campaigns': {
    id: 'campaigns-redirect',
    title: 'Campaigns Hub',
    module: 'Campaigns',
    routePattern: '/campaign-members',
    audience: 'Staff with Campaigns Access & Admins',
    overview: 'View, create, and organize community campaigns by live website visibility, hold/rejected status, and completed Year/Month folders.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [FIELD_INITIATIVE_STATUS, FIELD_PUBLIC_VISIBILITY, FIELD_AUTHENTICITY, FIELD_PRIORITY],
    useCases: [],
    calculationsAndImpact: [RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: [],
  },

  '/campaign-members': {
    id: 'campaign-members',
    title: 'Campaigns Directory (All Statuses)',
    module: 'Campaigns',
    routePattern: '/campaign-members',
    audience: 'Staff with Campaigns Access & Admins',
    overview:
      'Separates every Campaign into clear groups: Live on Website, Working / Ready to Publish, On Hold Campaigns, Rejected Campaigns, Completed Campaigns (Published), and Completed Campaigns (Not Published).',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Campaign Sections',
        required: 'Optional',
        possibleValues: [
          'Live on Website',
          'Working / Ready to Publish',
          'On Hold Campaigns',
          'Rejected Campaigns',
          'Completed Campaigns (Published)',
          'Completed Campaigns (Not Published)',
        ],
        meaning: 'Grouped automatically so paused or rejected drafts never accidentally appear as Live.',
      },
      {
        name: 'Campaign Category',
        required: 'Optional',
        possibleValues: ['Ration', 'Relief', 'General', 'Medical', 'Education'],
        meaning: 'Filter campaigns by type of community support.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_AUTHENTICITY,
    ],
    useCases: [
      {
        title: 'Publish a ready campaign to the website',
        steps: [
          'Open the campaign Summary page and make sure Authenticity is "Verified".',
          'Change "Show on Public Website" to "Published" and save.',
          'It moves into "Live on Website" and becomes visible to donors.',
        ],
      },
      {
        title: 'View monthly totals for Completed Campaigns',
        steps: [
          'Scroll to "Completed Campaigns (Published)" or "(Not Published)".',
          'Expand any Year and Month row to view how many campaigns completed and how much Goal was funded.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Published Completed Campaigns show on the public archive; Not Published ones remain internal only.'],
  },

  '/campaign-members/create': {
    id: 'campaign-members-create',
    title: 'Create New Campaign',
    module: 'Campaigns',
    routePattern: '/campaign-members/create',
    audience: 'Staff with Campaign Create Access & Admins',
    overview:
      'Start a new community drive (like Ramadan Ration, Medical Drive, Education Aid) with a target amount, allowed charity categories, website visibility, cover image, and documents.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Campaign Title & Description',
        required: 'Mandatory',
        possibleValues: ['Clear public title (e.g. Ramadan Ration Kit 2026)', 'Short summary for donors'],
        meaning: 'Shown on both internal boards and the public website if published.',
      },
      {
        name: 'Case Number',
        required: 'Mandatory',
        possibleValues: ['Auto-generated (DDMMYYYYXX)', 'Custom unique number'],
        meaning: RULE_CASE_ID,
      },
      {
        name: 'Target Amount (₹) & Dates',
        required: 'Mandatory',
        possibleValues: ['Target amount in Rupees', 'Start Date', 'End Date (optional if ongoing)'],
        meaning: 'Defines the fundraising goal progress bar.',
      },
      {
        name: 'Campaign Category',
        required: 'Mandatory',
        possibleValues: ['Ration', 'Relief', 'General', 'Medical', 'Education'],
        meaning: 'Automatically filters matching cover images below Public Visibility.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PRIORITY,
      FIELD_AUTHENTICITY,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_DONATION_TYPES,
      {
        name: 'Campaign Header Background & Proof Documents',
        required: 'Optional',
        possibleValues: ['Pick from Category Gallery', 'Toggle "Show All Purposes"', 'Upload Custom Cover Photo', 'Attach Documents (Public / Private)'],
        meaning: RULE_SHARED_BG,
      },
    ],
    useCases: [
      {
        title: 'Launch a new Ration or Medical Campaign',
        steps: [
          'Fill Campaign Title, Start Date, Category, Target Amount, and Allowed Charity Categories.',
          'Set Authenticity Status and Show on Public Website.',
          'Below Public Visibility, pick a ready cover image (or upload one) and attach any supporting approval documents.',
          'Click Save / Create Campaign.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_SHARED_BG, RULE_CASE_ID],
    tipsAndPrecautions: ['Any field marked with * depends on your Settings -> Campaign Settings rules.'],
  },

  '/campaign-members/[campaignId]': {
    id: 'campaign-detail-workspace',
    title: 'Campaign Workspace & Ration / Item Cost Planner',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]',
    audience: 'Staff with Campaigns Access & Admins',
    overview:
      'Build item lists (like rice, oil, sugar, medicine kits) and family size tiers (1 Member, 2–4 Members, 5+ Members) to calculate per-family kit cost automatically.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Workspace Tabs',
        required: 'Optional',
        possibleValues: ['Summary', 'Plan & Goal / Item Lists', 'Beneficiaries', 'Donations', 'Audit'],
        meaning: 'Switch easily between overview, item costs, beneficiary distribution, linked donations, and edit history.',
      },
      {
        name: 'Master Item Price List & Tiers',
        required: 'Optional',
        possibleValues: ['Item Name', 'Quantity', 'Unit Rate (₹)'],
        meaning: 'Changing a master unit price automatically updates every family tier using that item.',
      },
    ],
    useCases: [
      {
        title: 'Calculate Ration Kit cost per family tier',
        steps: [
          'Add items with quantity and unit price in Master Item Price List or inside a tier.',
          'Save so per-kit totals update across linked beneficiaries.',
        ],
      },
    ],
    calculationsAndImpact: ['Kit Cost × Number of Beneficiaries = Estimated Kit Requirement (tracked separately from Cash Zakat).'],
    tipsAndPrecautions: ['Use the Summary tab to update cover images, Case Number, goal target, or website visibility.'],
  },

  '/campaign-members/[campaignId]/summary': {
    id: 'campaign-summary',
    title: 'Campaign Summary & Settings Editor',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/summary',
    audience: 'Staff with Campaigns Access & Admins',
    overview:
      'View and edit full Campaign details: live Goal Progress, Ration vs Cash Zakat totals, Case Number, Website Visibility, Cover Background, and attached Proof Documents.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Campaign Title & Story / Description',
        required: 'Mandatory',
        possibleValues: ['Clear Title', 'Detailed Campaign Description'],
        meaning: 'Displayed on internal boards and the public website.',
      },
      {
        name: 'Case Number',
        required: 'Mandatory',
        possibleValues: ['Unique DDMMYYYYXX code'],
        meaning: RULE_CASE_ID,
      },
      {
        name: 'Target Goal (₹), Start Date & End Date',
        required: 'Mandatory',
        possibleValues: ['Target Rupee amount', 'Start Date (Mandatory)', 'End Date (Optional unless Active/Completed)'],
        meaning: 'Controls the fundraising goal bar and date timeline.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_AUTHENTICITY,
      FIELD_PRIORITY,
      FIELD_DONATION_TYPES,
      {
        name: 'Header Cover Background (Below Public Visibility)',
        required: 'Optional',
        possibleValues: ['Category-Matched Preset', 'Show All Purposes Toggle', 'Custom Image Upload'],
        meaning: RULE_SHARED_BG,
      },
      {
        name: 'Financial Breakdown Cards',
        required: 'Optional',
        possibleValues: ['Goal Raised', 'Total Collected (All Types)', 'Apart From Goal', 'Separate Cash Zakat Given'],
        meaning: 'Shows clearly how much went toward the main goal vs extra categories vs separate Zakat cash.',
      },
      {
        name: 'Document Visibility Toggle & File List',
        required: 'Optional',
        possibleValues: ['Public (Visible on Website)', 'Private (Team Only)'],
        meaning: 'Only mark documents "Public" if they contain no private phone numbers or personal ID numbers.',
      },
    ],
    useCases: [
      {
        title: 'Edit Campaign details, approve, or click Bypass & Apply',
        steps: [
          'Click Modify / Edit -> change Status (e.g. Active / Completed), Website Visibility, Cover Image, or Case Number -> click Save.',
          'If Verification Mode is active: either pick Verifiers and click "Dispatch Request" to queue in Verifications, OR click "Bypass & Apply" (always available to Admin / Super Admin and when Campaign is Active or Completed unless Verification is Mandatory-locked) to apply immediately.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_EDIT_APPROVAL_BYPASS, RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE, RULE_CASE_ID],
    tipsAndPrecautions: ['Always review Private vs Public toggles on uploaded documents before publishing.'],
  },

  '/campaign-members/[campaignId]/beneficiaries': {
    id: 'campaign-beneficiaries',
    title: 'Campaign Recipients & Zakat Cash Aid',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/beneficiaries',
    audience: 'Staff with Beneficiary Assignment Access',
    overview:
      'Add verified families to this campaign, assign their Ration Kit tier, enter any Separate Cash Zakat handed to them, and mark aid as Pending or Given.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Aid Delivery Status',
        required: 'Mandatory',
        possibleValues: ['Pending', 'Given'],
        meaning: 'Mark "Given" once the family has physically collected the kit or funds.',
      },
      {
        name: 'Kit Value (₹) & Separate Cash Zakat (₹)',
        required: 'Optional',
        possibleValues: ['Kit Value based on Tier', 'Separate Cash Zakat (Zakat-eligible families only)'],
        meaning: 'Cash Zakat can only be entered if the beneficiary is marked Zakat Eligible in the Master Registry.',
      },
    ],
    useCases: [
      {
        title: 'Assign a family and record Cash Zakat',
        steps: [
          'Click "Add / Link Beneficiary" and select a family from the verified list.',
          'Pick their Ration Tier or enter Separate Cash Zakat, then save.',
          'Check multiple rows and use Bulk Status Update to mark them "Given" after distribution.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Check family Zakat eligibility in the Beneficiaries page before promising Zakat cash.'],
  },

  '/campaign-members/[campaignId]/donations': {
    id: 'campaign-donations',
    title: 'Campaign Linked Donations & Batch Actions',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/donations',
    audience: 'Staff with Donations Access & Admins',
    overview:
      'View all donations funding this campaign. Check multiple rows to map Donor profiles, link/relink causes, unlink from this campaign, or Verify / Pending / Cancel in bulk.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Payment Verification Status',
        required: 'Mandatory',
        possibleValues: ['Verified', 'Pending', 'Canceled'],
        meaning: 'Only Verified donations add money to the Campaign progress bar.',
      },
      {
        name: 'Multi-Select Toolbar Actions',
        required: 'Optional',
        possibleValues: ['Auto-Map Donors', 'Manual Map Donor', 'Unmap Donor', 'Allocate to Cause', 'Unlink This Campaign / All Causes', 'Verify / Pending / Cancel'],
        meaning: 'Check 1 or many rows to perform bulk updates without opening each donation one by one.',
      },
    ],
    useCases: [
      {
        title: 'Verify multiple campaign donations at once',
        steps: [
          'Check the boxes beside the Pending donations you confirmed in the bank.',
          'In the top action bar, choose "Authentication -> Verify Selection".',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS],
    tipsAndPrecautions: ['Unlinking removes a donation from this campaign safely without deleting the money record.'],
  },

  '/campaign-members/[campaignId]/audit': {
    id: 'campaign-audit',
    title: 'Campaign Change History (Audit Log)',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/audit',
    audience: 'Staff with Campaigns Access & Admins',
    overview: 'Read-only timeline showing who created or updated this campaign, when changes were approved, and old vs new values.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Activity Events',
        required: 'Optional',
        possibleValues: ['Created', 'Updated', 'Approved', 'Rejected', 'Linked', 'Unlinked'],
        meaning: 'Helps team leaders audit changes with full accountability.',
      },
    ],
    useCases: [{ title: 'See who changed a goal or status', steps: ['Scroll through entries to check the user name, date, and field changes.'] }],
    calculationsAndImpact: ['History records are permanent and cannot be altered manually.'],
    tipsAndPrecautions: [],
  },

  '/leads-members': {
    id: 'leads-members',
    title: 'Appeals / Help Requests Directory',
    module: 'Appeals / Leads',
    routePattern: '/leads-members',
    audience: 'Staff with Appeals Access & Admins',
    overview:
      'Manage individual family help requests (Hospital Bills, Medicines, Surgery, School/College Fees, Utility Bills, Ration) organized clearly into Live, Ready to Publish, On Hold, Rejected, and Completed (Year & Month) sections.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Appeal Sections',
        required: 'Optional',
        possibleValues: [
          'Live on Website',
          'Working / Ready to Publish',
          'On Hold Appeals',
          'Rejected Appeals',
          'Completed Appeals (Published)',
          'Completed Appeals (Not Published)',
        ],
        meaning: 'Keeps On Hold, Rejected, and unpublished Completed appeals separate from active website appeals.',
      },
      {
        name: 'Appeal Purpose',
        required: 'Mandatory',
        possibleValues: ['Medical', 'Education', 'Relief', 'General', 'Other'],
        meaning: 'Main help type shown as a badge and used for cover image matching.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_AUTHENTICITY,
      FIELD_PRIORITY,
    ],
    useCases: [
      {
        title: 'Separate On Hold / Rejected appeals from live appeals',
        steps: [
          'Open the "On Hold Appeals" or "Rejected Appeals" accordion to review paused requests.',
          'Open "Completed Appeals (Published)" vs "(Not Published)" to review past Year & Month totals.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Only Verified appeals set to "Published" appear on the public website.'],
  },

  '/leads-members/create': {
    id: 'leads-members-create',
    title: 'Create New Help Appeal / Lead',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/create',
    audience: 'Staff with Appeal Create Access & Admins',
    overview:
      'Register a new family or patient help request (Medical operation/medicine/bill, Education fee/books, Ration/utility relief) with Case Number, target goal, cover image, and supporting documents.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Appeal Title & Story / Description',
        required: 'Mandatory',
        possibleValues: ['Clear headline (e.g. Heart Operation for Child)', 'Patient/Student need explanation'],
        meaning: 'Explains why help is needed while keeping private Aadhaar/phone details safe.',
      },
      {
        name: 'Case Number',
        required: 'Mandatory',
        possibleValues: ['Auto-generated (DDMMYYYYXX)', 'Custom unique number'],
        meaning: RULE_CASE_ID,
      },
      {
        name: 'Purpose & Category',
        required: 'Mandatory',
        possibleValues: [
          'Medical -> Hospital Bill | Doctor Fees | Medication | Surgery | Other',
          'Education -> School Fees | College Fees | Tuition Fees | Exam Fees | Hostel Fees | Books & Uniforms | Educational Materials | Other',
          'Relief -> Ration Kit | Financial Aid | Disaster Relief | Shelter Assistance | Utility Bill Payment | Other',
          'General / Other Welfare',
        ],
        meaning: 'Picking Purpose & Category unlocks relevant Medical or Education fields and automatically suggests matching cover images.',
      },
      {
        name: 'Medical Details (Disease & Seriousness)',
        required: 'Conditional',
        possibleValues: ['Seriousness: High | Moderate | Low', 'Disease/Treatment (e.g. Heart, Kidney, Child Surgery, Medicine)'],
        meaning: 'Required when Purpose is Medical. Keywords automatically pick the best-fit medical cover photo.',
      },
      {
        name: 'Education Details (Degree, Year, Semester)',
        required: 'Conditional',
        possibleValues: ['Degree (SSC to MBBS/B.Pharm/M.E.)', 'Year', 'Semester'],
        meaning: 'Shown when Purpose is Education.',
      },
      {
        name: 'Target Amount (₹) & Dates',
        required: 'Mandatory',
        possibleValues: ['Estimated financial need (₹)', 'Appeal Date'],
        meaning: 'Sets the goal target shown to donors.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PRIORITY,
      FIELD_AUTHENTICITY,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_DONATION_TYPES,
      {
        name: 'Appeal Header Background & Proof Documents',
        required: 'Optional',
        possibleValues: ['Purpose-Matched Gallery', 'Show All Purposes Toggle', 'Upload Custom Photo', 'Hospital Bills / Fee Receipts (Public or Private)'],
        meaning: RULE_SHARED_BG,
      },
    ],
    useCases: [
      {
        title: 'Create a Medical Surgery or Medicine Billing Appeal',
        steps: [
          'Enter Appeal Title, Date, and Target Amount.',
          'Choose Purpose = Medical and Category = Surgery / Medication / Hospital Bill, then fill Disease & Seriousness.',
          'Select Allowed Charity Categories (e.g. Zakat, Sadaqah, Lillah), Priority, Authenticity, and Public Visibility.',
          'Below Public Visibility, pick a matched cover image (or upload one) and attach hospital bills/reports, marking private reports as Private.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_SHARED_BG, RULE_CASE_ID],
    tipsAndPrecautions: ['Mandatory fields can be customized by Admins under Settings -> Lead Settings.'],
  },

  '/leads-members/[leadId]': {
    id: 'lead-detail-workspace',
    title: 'Appeal Expense Breakdown & Workspace',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/[leadId]',
    audience: 'Staff with Appeals Access & Admins',
    overview: 'Itemize exact expenses for this Appeal (medicines, tests, hospital bill, college fees) and navigate cleanly to Summary, Beneficiaries, Donations, and Audit.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Expense Items & Quantities',
        required: 'Optional',
        possibleValues: ['Item Name', 'Quantity', 'Rate (₹)'],
        meaning: 'Gives donors and verifiers a transparent cost breakdown.',
      },
    ],
    useCases: [{ title: 'Add itemized medical bills', steps: ['Add each expense line (Surgery, Lab Tests, Medicines) and save.'] }],
    calculationsAndImpact: ['Sums line items to show total estimated requirement cleanly.'],
    tipsAndPrecautions: ['Go to Summary to change Goal Amount, Website Visibility, Status, or Cover Photo.'],
  },

  '/leads-members/[leadId]/summary': {
    id: 'lead-summary',
    title: 'Appeal Summary & Editor',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/[leadId]/summary',
    audience: 'Staff with Appeals Access & Admins',
    overview:
      'Review and edit complete Appeal details: live Goal Progress, Separate Zakat Cash aid, Case Number, Urgency, Authenticity, Website Visibility, Cover Photo, and Documents.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Appeal Title & Story / Description',
        required: 'Mandatory',
        possibleValues: ['Headline', 'Need explanation & case details'],
        meaning: 'Core Appeal details shown to verifiers and public donors.',
      },
      {
        name: 'Case Number',
        required: 'Mandatory',
        possibleValues: ['Unique DDMMYYYYXX code'],
        meaning: RULE_CASE_ID,
      },
      {
        name: 'Purpose, Category, Medical / Education Details',
        required: 'Mandatory',
        possibleValues: ['Medical (Disease/Seriousness)', 'Education (Degree/Year/Semester)', 'Relief', 'General', 'Other'],
        meaning: 'Filters Header Background gallery and sets specialized Medical/Academic fields.',
      },
      {
        name: 'Target Amount (₹) & Dates',
        required: 'Mandatory',
        possibleValues: ['Goal Amount (₹)', 'Appeal Date'],
        meaning: 'Sets the required funding goal bar.',
      },
      FIELD_INITIATIVE_STATUS,
      FIELD_PRIORITY,
      FIELD_AUTHENTICITY,
      FIELD_PUBLIC_VISIBILITY,
      FIELD_DONATION_TYPES,
      {
        name: 'Header Cover & Document Privacy Toggle',
        required: 'Optional',
        possibleValues: ['Purpose Gallery / Upload', 'Public (Show on Website)', 'Private (Team Only)'],
        meaning: 'Hides sensitive personal IDs or private hospital papers from public website visitors.',
      },
    ],
    useCases: [
      {
        title: 'Edit an Appeal, route to Verifications, or Bypass & Apply',
        steps: [
          'Click Edit / Modify to adjust Status, Authenticity, Show on Website, Case Number, or Background below Public Visibility.',
          'Click Save: if Verification Mode is Disabled it saves right away; if Optional or Active/Completed (or Admin/Super Admin) you can either click "Bypass & Apply" to apply immediately or pick verifiers and click "Dispatch Request".',
        ],
      },
    ],
    calculationsAndImpact: [RULE_EDIT_APPROVAL_BYPASS, RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE, RULE_CASE_ID],
    tipsAndPrecautions: ['Hide patient phone numbers and Aadhaar cards as Private before making documents Public.'],
  },

  '/leads-members/[leadId]/beneficiaries': {
    id: 'lead-beneficiaries',
    title: 'Appeal Recipients & Zakat Cash Aid',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/[leadId]/beneficiaries',
    audience: 'Staff with Appeal Beneficiary Access',
    overview: 'Connect verified Master Beneficiaries to this Appeal, enter Aid/Kit or Separate Zakat Cash amounts, and mark delivery as Pending or Given.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Aid Delivery Status',
        required: 'Mandatory',
        possibleValues: ['Pending', 'Given'],
        meaning: 'Shows whether the family has received the approved support.',
      },
      {
        name: 'Separate Cash Zakat (₹)',
        required: 'Optional',
        possibleValues: ['Amount for Zakat-eligible recipients'],
        meaning: 'Tracks direct cash Zakat separately from main goal funds.',
      },
    ],
    useCases: [{ title: 'Link recipient and mark aid Given', steps: ['Add beneficiary from Master Registry -> enter kit/Zakat amount -> mark status Given once handed over.'] }],
    calculationsAndImpact: [RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Verify KYC and Zakat Eligibility in /beneficiaries first.'],
  },

  '/leads-members/[leadId]/donations': {
    id: 'lead-donations',
    title: 'Appeal Linked Donations & Batch Actions',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/[leadId]/donations',
    audience: 'Staff with Donations Access & Admins',
    overview:
      'Review every donation supporting this Appeal. Select multiple rows to Map Donors, Relink Causes, Unlink from this Appeal or All Causes, or Verify / Pending / Cancel together.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Batch Actions (Multi-Select)',
        required: 'Optional',
        possibleValues: ['Auto-Map Donors', 'Manual Map Donor', 'Unmap Donor', 'Allocate to Cause', 'Unlink This Appeal / All Causes', 'Verify / Pending / Cancel'],
        meaning: 'Check multiple rows to update them in one click.',
      },
    ],
    useCases: [
      {
        title: 'Bulk verify or unlink appeal donations',
        steps: [
          'Check one or more donation rows in the table.',
          'Pick an action from the top selection bar (Verify Selection, Map Donor, or Unlink).',
        ],
      },
    ],
    calculationsAndImpact: [RULE_GOAL_TOTALS],
    tipsAndPrecautions: ['Unlinking keeps the donation safely recorded under General / Unallocated funds.'],
  },

  '/leads-members/[leadId]/audit': {
    id: 'lead-audit',
    title: 'Appeal Change History (Audit Log)',
    module: 'Appeals / Leads',
    routePattern: '/leads-members/[leadId]/audit',
    audience: 'Staff with Appeals Access & Admins',
    overview: 'Permanent log of every change, approval, and link update made on this Appeal.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Audit Event Types',
        required: 'Optional',
        possibleValues: ['Created', 'Updated', 'Approved', 'Rejected', 'Linked', 'Unlinked'],
        meaning: 'Displays who performed each action and what values changed.',
      },
    ],
    useCases: [{ title: 'Check edit history', steps: ['Review dates, staff names, and old vs new field values.'] }],
    calculationsAndImpact: ['Read-only history log.'],
    tipsAndPrecautions: [],
  },

  '/donations': {
    id: 'donations',
    title: 'Donation Registry (All Incoming Gifts)',
    module: 'Donations',
    routePattern: '/donations',
    audience: 'Finance Staff & Admins',
    overview:
      'Central ledger of all incoming donations. Record new payments, scan UPI/bank screenshots or PDFs with AI to auto-fill transaction details, split amounts across causes, link Donor profiles, and verify in bulk.',
    relatedDocs: [
      { label: 'Donation Summary Guide', path: 'docs/user-guides/donations-summary.md' },
      ...STAFF_COMMON_DOCS,
    ],
    fieldsAndValues: [
      {
        name: 'Donor Name',
        required: 'Mandatory',
        possibleValues: ['Select existing Donor or enter Name (min 2 chars)'],
        meaning: 'Shown on official receipts and donor history.',
      },
      {
        name: 'Donor Phone Number',
        required: 'Optional',
        possibleValues: ['10-digit mobile number'],
        meaning: 'Used to automatically link the donation to a registered Donor Portal account.',
      },
      {
        name: 'Donation Date & Amount (₹)',
        required: 'Mandatory',
        possibleValues: ['Date of transfer', 'Amount > ₹0'],
        meaning: 'Date and verified Rupee amount of the gift.',
      },
      {
        name: 'Payment Method & App/Bank',
        required: 'Mandatory',
        possibleValues: ['Online Payment (GPay, PhonePe, Paytm, Amazon Pay, WhatsApp Pay, Bank Transfer)', 'Cash', 'Check', 'Other'],
        meaning: 'Filled automatically when you use "Scan Attachment (Image / PDF) With AI".',
      },
      {
        name: 'Transaction Reference ID (UTR) & Receipt Upload (Image / PDF)',
        required: 'Conditional',
        possibleValues: ['UTR / Reference ID', 'PNG / JPG / WebP Screenshot or PDF Receipt'],
        meaning: 'Upload an image or PDF (or use an already-saved proof) and click "Scan Attachment (Image / PDF) With AI" to fill Amount, UTR, Date, Sender/Receiver UPI, and Payment App.',
      },
      {
        name: 'Sender UPI Handle & Receiver Details',
        required: 'Optional',
        possibleValues: ['Sender UPI (e.g. name@upi)', 'Receiver Name, Receiver UPI, Receiver Bank'],
        meaning: 'Populated automatically by AI Scan and used to auto-match the Donor profile.',
      },
      {
        name: 'Donation Frequency',
        required: 'Optional',
        possibleValues: ['One-Time', 'Monthly'],
        meaning: 'Marks whether this is a one-time gift or recurring monthly contribution.',
      },
      FIELD_DONATION_TYPES,
      {
        name: 'Linked Campaign / Appeal',
        required: 'Optional',
        possibleValues: ['One or multiple Campaigns/Appeals', 'Unallocated (General Pool)'],
        meaning: 'You can split a single payment across multiple causes or leave it Unallocated until assigned.',
      },
      {
        name: 'Verification Status',
        required: 'Mandatory',
        possibleValues: ['Pending', 'Verified', 'Canceled'],
        meaning: 'Pending = needs bank check; Verified = confirmed & adds to goals/receipts; Canceled = excluded.',
      },
    ],
    useCases: [
      {
        title: 'Record or edit a donation fast using AI Receipt Scan (Image / PDF)',
        steps: [
          'Click Record Donation (or Edit) -> upload a payment screenshot or PDF receipt.',
          'Click "Scan Attachment (Image / PDF) With AI" -> AI fills Amount, Date, UTR, Payment Method, App, UPI Handles, and auto-matches or fills Donor Name.',
          'Review Category Split and Linked Cause -> Save (if editing under Optional verification mode, use "Bypass & Apply" or "Dispatch Request").',
        ],
      },
      {
        title: 'Bulk link donors or verify rows',
        steps: [
          'Check multiple rows in the list.',
          'Use the top toolbar to Auto-Map Donors, Allocate to Cause, or Verify Selection.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_AI_SCAN_DONATION, RULE_EDIT_APPROVAL_BYPASS, RULE_GOAL_TOTALS],
    tipsAndPrecautions: ['Always check AI-extracted Amount, Date, and UTR against the screenshot/PDF before marking status Verified.'],
  },

  '/donations/summary': {
    id: 'donations-summary',
    title: 'Organization Financial Summary',
    module: 'Donations',
    routePattern: '/donations/summary',
    audience: 'Finance Staff & Admins',
    overview:
      'Compare total money received (Linked + General Pool) against funds counted toward active Goal progress bars (after setting aside surplus Zakat cash and excluded categories like Interest).',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Summary Breakdown Cards',
        required: 'Optional',
        possibleValues: ['Total Linked & Unlinked Money', 'Total Counting Toward Goals', 'Category Split (Fitra to Monthly)'],
        meaning: 'Keeps total cash accounting accurate and transparent.',
      },
    ],
    useCases: [{ title: 'Reconcile monthly collections', steps: ['Pick a date range and compare category totals against bank totals.'] }],
    calculationsAndImpact: [RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Use Settings -> Data Health -> Recalculate Totals if older imports ever appear out of sync.'],
  },

  '/donations/[donationId]': {
    id: 'donation-detail',
    title: 'Donation Detail & Receipt Editor',
    module: 'Donations',
    routePattern: '/donations/[donationId]',
    audience: 'Finance Staff & Admins',
    overview: 'View or edit payment details, uploaded receipt screenshot/PDF (including AI scanning of new or existing receipts), Donor profile link, category split, linked causes, and edit approval.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Detail Tabs',
        required: 'Optional',
        possibleValues: ['Summary', 'Category & Cause Split', 'Audit Trail'],
        meaning: 'Switch between payment proof, splits across causes, and edit history.',
      },
      {
        name: 'Evidence Scan & Controlled Payment Dropdowns',
        required: 'Optional',
        possibleValues: ['Image / PDF Upload', 'Scan Attachment With AI button', 'Payment Method & App'],
        meaning: 'Scanning updates Payment Method, Online App, Amount, Date, and UTR visibly in the form.',
      },
    ],
    useCases: [
      {
        title: 'Edit a donation, scan receipt, and Save / Bypass',
        steps: [
          'Click Edit -> upload a receipt (Image or PDF) or click "Scan Attachment With AI" on an existing proof.',
          'Verify splits and click Save. If Donation Verification Mode opens the Verification dialog, choose verifiers or click "Bypass & Apply" (when Optional).',
        ],
      },
    ],
    calculationsAndImpact: [RULE_AI_SCAN_DONATION, RULE_EDIT_APPROVAL_BYPASS, RULE_GOAL_TOTALS],
    tipsAndPrecautions: ['Double-check Zakat vs Interest splits before saving.'],
  },

  '/donors': {
    id: 'donors',
    title: 'Donors Directory',
    module: 'Donors',
    routePattern: '/donors',
    audience: 'Staff with Donors Access & Admins',
    overview: 'Manage donor profiles, phone numbers, email addresses, PAN numbers, known UPI IDs/bank accounts (used for auto-linking donations), and KYC status.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Full Name, Phone, Email & Residential Address',
        required: 'Mandatory',
        possibleValues: ['Name (Mandatory)', '10-digit Phone (Mandatory)', 'Email & Address (Optional)'],
        meaning: 'Core identity printed on receipts and used to match Donor Portal login.',
      },
      {
        name: 'Account Status',
        required: 'Mandatory',
        possibleValues: ['Active', 'Inactive'],
        meaning: '"Active" lets the donor use the Donor Portal; "Inactive" marks a paused/historical record.',
      },
      {
        name: 'PAN Number, Telegram Chat ID & Notes',
        required: 'Optional',
        possibleValues: ['10-character PAN (for 80G)', 'Telegram numeric ID', 'Internal Notes'],
        meaning: 'Optional tax and alert details.',
      },
      {
        name: 'UPI IDs & Bank Accounts',
        required: 'Optional',
        possibleValues: ['e.g. name@upi', 'Bank Name + Account Number + IFSC'],
        meaning: 'Used by Auto-Map in Donations to link incoming payments automatically.',
      },
      {
        name: 'Aadhaar & Other ID Document Scan (Image / PDF)',
        required: 'Optional',
        possibleValues: ['PNG / JPG / WebP photo or PDF + Scan button'],
        meaning: 'Selecting a file auto-scans or clicking "Scan Existing ID / Aadhaar & Autofill" extracts Name, ID Type/Number, Aadhaar Number, DOB, Gender, and Address.',
      },
    ],
    useCases: [
      {
        title: 'Add or update a Donor using AI Document Scan',
        steps: [
          'Click Add Donor -> upload Aadhaar or ID (Image or PDF) to auto-fill KYC details, enter Phone & UPI ID, and Save.',
        ],
      },
    ],
    calculationsAndImpact: [RULE_AI_SCAN_ID, 'Organization staff members automatically get a mirrored Donor profile so staff donations are tracked cleanly.'],
    tipsAndPrecautions: ['Search before creating a new Donor so the same phone number is not entered twice.'],
  },

  '/donors/summary': {
    id: 'donors-summary',
    title: 'Donors Summary & Activity',
    module: 'Donors',
    routePattern: '/donors/summary',
    audience: 'Staff with Donors Access & Admins',
    overview: 'Quick overview of active donors, verified profiles, and total verified support.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Donor Overview Cards',
        required: 'Optional',
        possibleValues: ['Verified Donors', 'Active Support Count', 'Historical Profiles'],
        meaning: 'Summarizes active contributor participation.',
      },
    ],
    useCases: [{ title: 'Review active vs historical donor counts', steps: ['Compare verified contributor totals against recent donation counts.'] }],
    calculationsAndImpact: ['Counts only Active/Verified profiles and confirmed donations.'],
    tipsAndPrecautions: [],
  },

  '/donors/[donorId]': {
    id: 'donor-detail',
    title: 'Donor Profile & Contribution Log',
    module: 'Donors',
    routePattern: '/donors/[donorId]',
    audience: 'Staff with Donors Access & Admins',
    overview: 'Inspect or edit one Donor’s contact info, PAN, UPI IDs, Aadhaar/ID scan proof, lifetime donations list, and profile change history.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Profile Tabs',
        required: 'Optional',
        possibleValues: ['Donor Details', 'Contribution Log', 'Audit History'],
        meaning: 'View/edit personal & KYC details, open any past donation receipt, or inspect edits.',
      },
      {
        name: 'ID / Aadhaar Document AI Scan (New Upload or Existing Proof)',
        required: 'Optional',
        possibleValues: ['Upload Image / PDF', 'Scan Existing ID & Autofill', 'Scan Existing Aadhaar & Autofill'],
        meaning: 'Auto-fills ID Proof Type, ID Number, Aadhaar Number, Name on Card, DOB (YYYY-MM-DD), Gender, and Address without saving until you submit.',
      },
    ],
    useCases: [
      {
        title: 'Scan ID / Aadhaar proof and save (with Verification or Bypass)',
        steps: [
          'Click Edit -> upload a new ID/Aadhaar (Image or PDF) OR click Scan Existing on an already-saved proof.',
          'Confirm extracted fields and click Update Donor.',
          'If Donor Verification Mode opens the approval dialog: either pick verifiers and Dispatch Request, or click "Bypass & Apply" (when Optional).',
        ],
      },
    ],
    calculationsAndImpact: [RULE_AI_SCAN_ID, RULE_EDIT_APPROVAL_BYPASS, 'Updates keep linked Donation receipts synced with the donor’s corrected name or PAN.'],
    tipsAndPrecautions: [],
  },

  '/beneficiaries': {
    id: 'beneficiaries',
    title: 'Beneficiaries Directory (Families Helped)',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries',
    audience: 'Staff with Beneficiaries Access & Admins',
    overview:
      'Central vetted list of families and individuals receiving aid. Includes Master Registry vs Repeat Beneficiaries tabs, Referral filter, Zakat eligibility flags, and bulk verification actions.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Registry Tabs',
        required: 'Optional',
        possibleValues: ['Master Registry', 'Repeat Beneficiaries'],
        meaning: '"Repeat Beneficiaries" highlights families linked to more than 1 Campaign or Appeal so assistance stays fair.',
      },
      {
        name: 'KYC / Verification Status',
        required: 'Mandatory',
        possibleValues: ['Verified', 'Pending', 'Hold', 'Rejected'],
        meaning: 'Only "Verified" families should normally receive aid.',
      },
      {
        name: 'Zakat Eligibility',
        required: 'Mandatory',
        possibleValues: ['Eligible', 'Not Eligible'],
        meaning: 'Families must be marked Zakat Eligible before receiving Cash Zakat or Zakat-funded support.',
      },
    ],
    useCases: [
      {
        title: 'Filter by Referral Source and verify families in bulk',
        steps: [
          'Use the clickable Referral / Status / Date filters (tap or click cleanly on mobile & desktop).',
          'Check multiple rows and update Verification or Zakat Eligibility together.',
        ],
      },
    ],
    calculationsAndImpact: ['One family record is reused across multiple Campaigns/Appeals without re-uploading ID proofs every time.'],
    tipsAndPrecautions: ['Beneficiary phone numbers and Aadhaar details are strictly private and never shown publicly.'],
  },

  '/beneficiaries/create': {
    id: 'beneficiaries-create',
    title: 'Register New Beneficiary Family',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/create',
    audience: 'Staff with Beneficiary Create Access & Admins',
    overview: 'Register a family with contact info, family member counts, referral source, Zakat eligibility, bank account, and AI-scanned Aadhaar / ID proof.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Full Name, Mobile Number & Address',
        required: 'Mandatory',
        possibleValues: ['Applicant full name', '10-digit mobile number', 'Home address'],
        meaning: 'Needed for field verification and delivery.',
      },
      {
        name: 'Family Details (Total / Earning / Male / Female)',
        required: 'Optional',
        possibleValues: ['Number counts + Head of family occupation'],
        meaning: 'Helps calculate Ration Kit tier and verify financial need.',
      },
      {
        name: 'Referral Source & Zakat Eligibility',
        required: 'Mandatory',
        possibleValues: ['Referred by member/trusted person', 'Zakat Eligible (Yes / No)'],
        meaning: 'Confirms accountability and whether Zakat funds may be used.',
      },
      {
        name: 'ID Proof & Aadhaar Document (Image / PDF)',
        required: 'Conditional',
        possibleValues: ['Image (PNG/JPG/WebP) or PDF + Scan & Autofill button'],
        meaning: 'Click Scan & Autofill after uploading to fill Name, ID Number, DOB, Gender, and Address automatically.',
      },
    ],
    useCases: [{ title: 'Verify and register a new family', steps: ['Upload ID/Aadhaar -> click Scan & Autofill -> confirm family count, referral, and Zakat Eligibility -> Save.'] }],
    calculationsAndImpact: ['Family appears in the Master Registry ready to link to Campaigns or Appeals.'],
    tipsAndPrecautions: ['Mandatory fields can be configured in Settings -> Beneficiary Settings.'],
  },

  '/beneficiaries/summary': {
    id: 'beneficiaries-summary',
    title: 'Beneficiaries Summary',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/summary',
    audience: 'Staff with Beneficiaries Access & Admins',
    overview: 'Summary counts of verified families, Zakat-eligible households, pending reviews, and repeat recipients.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Summary Counters',
        required: 'Optional',
        possibleValues: ['Verified Beneficiaries', 'Zakat Eligible', 'Repeat Recipients'],
        meaning: 'Shows overall family coverage across all drives.',
      },
    ],
    useCases: [{ title: 'Review Zakat-eligible count before a drive', steps: ['Check Zakat Eligible vs Pending count before starting a Ramadan Ration or Zakat campaign.'] }],
    calculationsAndImpact: ['Read-only live totals across registered beneficiaries.'],
    tipsAndPrecautions: [],
  },

  '/beneficiaries/[beneficiaryId]': {
    id: 'beneficiary-detail',
    title: 'Beneficiary Profile & Help History',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/[beneficiaryId]',
    audience: 'Staff with Beneficiaries Access & Admins',
    overview: 'View or update one Beneficiary’s profile, scan existing/new Aadhaar & ID documents, see every past Ration/Zakat distribution, and review edit history.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Profile Tabs',
        required: 'Optional',
        possibleValues: ['Core Profile', 'Assistance History', 'Financials Received', 'Audit Trail'],
        meaning: 'Verify personal/KYC details and how much total help a family received across all campaigns/appeals.',
      },
      {
        name: 'All Profile Fields (Mandatory vs Optional)',
        required: 'Mandatory',
        possibleValues: ['Mandatory: Name, Phone, Address, Status, Zakat Eligible', 'Optional: Family Counts, Occupation, Referral, Bank Account, ID/Aadhaar Scan'],
        meaning: 'Supports both Image and PDF uploads + "Scan & Autofill" on new or existing ID/Aadhaar proofs.',
      },
    ],
    useCases: [
      {
        title: 'Scan ID/Aadhaar, edit profile, and Save / Bypass',
        steps: [
          'Click Edit -> upload or scan existing ID/Aadhaar proof (Image or PDF) to auto-fill Name, ID Number, DOB, Gender, and Address.',
          'Click Save Beneficiary Record. If Beneficiary Verification Mode opens the approval popup: Dispatch Request to verifiers or click "Bypass & Apply" when Optional.',
        ],
      },
      {
        title: 'Check past aid before approving new assistance',
        steps: ['Open "Assistance" and "Financials" tabs to check recent Ration Kits or Cash Zakat received.'],
      },
    ],
    calculationsAndImpact: [RULE_AI_SCAN_ID, RULE_EDIT_APPROVAL_BYPASS, 'Totals combine every Campaign and Appeal linked to this family.'],
    tipsAndPrecautions: [],
  },

  '/users': {
    id: 'users',
    title: 'Team & User Management',
    module: 'User Management',
    routePattern: '/users',
    audience: 'Super Admin & Permitted Admins',
    overview: 'View and manage Staff, Admins, Super Admins, and Portal members across Management, Audit, and Duplicate Profiles tabs.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Management Tabs',
        required: 'Optional',
        possibleValues: ['Management', 'Audit', 'Duplicates'],
        meaning: 'Manage active accounts, check access logs, or clean up duplicate user entries.',
      },
      {
        name: 'Access Role Badges',
        required: 'Mandatory',
        possibleValues: ['Super Admin', 'Admin', 'User', 'Donor', 'Beneficiary'],
        meaning: 'Super Admin has full unrestricted access; Admin has full Campaigns/Leads/Donations/Donors/Beneficiaries access with optional User Creation.',
      },
    ],
    useCases: [{ title: 'Edit a member’s role or permissions', steps: ['Click any member row -> open Organization or Permissions tab -> adjust Role or checkboxes -> Save.'] }],
    calculationsAndImpact: ['Changes immediately update which modules and buttons that user sees.'],
    tipsAndPrecautions: ['Setting Account Status to Inactive immediately prevents that person from signing in.'],
  },

  '/users/create': {
    id: 'users-create',
    title: 'Add New Team Member / User',
    module: 'User Management',
    routePattern: '/users/create',
    audience: 'Super Admin or Admin with User Creation Enabled',
    overview:
      'Create a new staff or member account with Login ID, Password, Role (Super Admin, Admin, Standard User, Donor, Beneficiary), optional Admin User Creation popup, and ID/Aadhaar scan.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Full Name',
        required: 'Mandatory',
        possibleValues: ['At least 2 characters'],
        meaning: 'Member display name.',
      },
      {
        name: 'Email or 10-Digit Phone Number',
        required: 'Mandatory',
        possibleValues: ['Email address and/or 10-digit mobile number'],
        meaning: 'At least one (Email or Phone) is required so the member can sign in or recover their password.',
      },
      {
        name: 'Login ID, User Key & Password',
        required: 'Mandatory',
        possibleValues: ['Login ID (lowercase letters, numbers, _ or .)', 'User Key', 'Password (min 6 characters)'],
        meaning: 'Credentials used by the member on the Login page.',
      },
      {
        name: 'Access Role & Account Status',
        required: 'Mandatory',
        possibleValues: ['Super Admin', 'Admin (+ User Creation popup)', 'User (Standard)', 'Donor', 'Beneficiary', 'Active / Inactive'],
        meaning: 'Choosing "Admin" opens a popup checkbox letting you decide whether that Admin can also create/manage other users or change System Settings.',
      },
      {
        name: 'Organization Title & Group',
        required: 'Optional',
        possibleValues: ['Founder', 'Co-Founder', 'Finance', 'Member', 'Custom Title (e.g. Coordinator)'],
        meaning: 'Groups members cleanly on the public Team / Members directory.',
      },
      {
        name: 'ID Proof & Aadhaar Document (Image / PDF)',
        required: 'Optional',
        possibleValues: ['PNG / JPG / WebP / PDF + Scan & Autofill button'],
        meaning: 'Upload an ID or Aadhaar document to auto-fill Name, ID Number, DOB, Gender, and Address.',
      },
    ],
    useCases: [
      {
        title: 'Add a Finance Admin without User Creation rights',
        steps: [
          'Fill Name, Phone/Email, Login ID, and Password.',
          'Select Access Role = Admin -> in the popup, leave User Creation unchecked -> Confirm.',
          'Click Create User.',
        ],
      },
    ],
    calculationsAndImpact: ['Automatically creates a linked Donor profile so any donations made by this staff member are also tracked.'],
    tipsAndPrecautions: ['Check Settings -> User Settings if custom password or required-field policies are enabled.'],
  },

  '/users/[userId]': {
    id: 'user-detail',
    title: 'Member Profile, Organization Role & Permissions',
    module: 'User Management',
    routePattern: '/users/[userId]',
    audience: 'Super Admin & User Managers',
    overview:
      'Switch between Organization User, Donor Profile, and Beneficiary Profile views for a person, scan existing/new Aadhaar & ID proofs, and expand/collapse granular module Permissions.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Profile Role Tabs',
        required: 'Optional',
        possibleValues: ['Organization User', 'Donor Profile', 'Beneficiary Profile'],
        meaning: 'Shows separate Donor or Beneficiary records if the same person uses multiple portals.',
      },
      {
        name: 'Organization Sub-Tabs',
        required: 'Optional',
        possibleValues: ['Profile', 'Organization', 'Permissions'],
        meaning: 'Edit personal/KYC fields, change Access Role / Group, or customize Create/Read/Update/Delete checkboxes.',
      },
      {
        name: 'Granular Module Permissions',
        required: 'Optional',
        possibleValues: ['Create', 'Read', 'Update', 'Delete (Expand/Collapse Sub-Modules)'],
        meaning: 'Click any parent module like "Campaigns" or "Leads" to expand and control individual sub-sections (Summary, Ration Details, Beneficiary List, Donations).',
      },
    ],
    useCases: [
      {
        title: 'Give a member access only to Campaign Donations',
        steps: [
          'Open Organization User -> Permissions tab.',
          'Click the Campaigns row to expand sub-modules, check Donations Read/Update, and save.',
        ],
      },
    ],
    calculationsAndImpact: ['Permission updates apply live to that member’s workspace.'],
    tipsAndPrecautions: ['Remember Super Admin and Admin cover core modules automatically unless switched to User (Standard).'],
  },

  '/settings': {
    id: 'settings-hub',
    title: 'Organization Settings Hub',
    module: 'Settings',
    routePattern: '/settings',
    audience: 'Super Admin & Permitted Admins',
    overview: 'Customize organization name, logo, website colors, mandatory form rules, verification requirements, UPI/bank payment QR, notification teams, and maintenance tools.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Settings Sections',
        required: 'Optional',
        possibleValues: ['App Settings', 'Organization Members', 'Info Pages', 'Guidance', 'Display & UI', 'Campaign/Lead/Donation/Beneficiary/Donor/User Rules', 'Notifications', 'Payment Gateways', 'Data Health', 'Usage & Billing'],
        meaning: 'Use the top settings buttons to configure any part of the website.',
      },
    ],
    useCases: [{ title: 'Update Payment QR or Mandatory Form Rules', steps: ['Click the matching Settings card -> adjust options -> click Save.'] }],
    calculationsAndImpact: ['Settings update immediately across website pages and forms.'],
    tipsAndPrecautions: ['Always review changes carefully before saving Verification or Mandatory field rules.'],
  },

  '/settings/data-health': {
    id: 'settings-data-health',
    title: 'Data Health & Automatic Cleanup',
    module: 'Settings',
    routePattern: '/settings/data-health',
    audience: 'Super Admin / System Maintainer',
    overview: 'Scan records for missing details, older status names ("Archived" -> "Completed"), duplicate cover images, or out-of-sync totals and fix them safely in one place.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Health & Repair Tools',
        required: 'Optional',
        possibleValues: ['Run Health Scan', 'Fix Selected Issues', 'Migrate Case Numbers', 'Deduplicate Cover Photos', 'Recalculate All Totals'],
        meaning: 'Finds inconsistencies and repairs them automatically.',
      },
    ],
    useCases: [{ title: 'Recalculate campaign & appeal totals', steps: ['Click "Run Health Scan" or "Recalculate Totals" to ensure every progress bar matches verified donations.'] }],
    calculationsAndImpact: [RULE_GOAL_TOTALS, RULE_ZAKAT_SEPARATE],
    tipsAndPrecautions: ['Review scanned items before clicking Fix Selected Issues.'],
  },

  '/settings/usage': {
    id: 'settings-usage',
    title: 'Cloud Usage & Monthly Plan Monitor',
    module: 'Settings',
    routePattern: '/settings/usage',
    audience: 'Admin & Super Admin',
    overview: 'Monitor database activity, uploaded document/photo storage space, website traffic bandwidth, and monthly free-tier limits.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Usage Tabs',
        required: 'Optional',
        possibleValues: ['Storage & Database', 'Billing Breakdown', 'Quota Limits'],
        meaning: 'Switch tabs to check remaining free storage (5 GB) and monthly usage status.',
      },
    ],
    useCases: [{ title: 'Check available free storage space', steps: ['Review the Storage tier card and switch to Quota Limits for daily/monthly percentages.'] }],
    calculationsAndImpact: ['Read-only monitor; does not modify any records.'],
    tipsAndPrecautions: ['Shared Purpose cover folders keep storage growth low.'],
  },

  '/registry-index': {
    id: 'registry-index',
    title: 'All Website Pages & User Guides',
    module: 'Documentation',
    routePattern: '/registry-index',
    audience: 'Signed-In Members, Donors, Beneficiaries & Admins',
    overview: 'Searchable directory of all pages on the website with simple step-by-step User Guides readable right inside the page.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Guide Reader Modes',
        required: 'Optional',
        possibleValues: ['Readable Doc Mode', 'Raw Text'],
        meaning: 'Click any guide pill under Operational User Guides to read it cleanly in Doc Mode.',
      },
    ],
    useCases: [{ title: 'Find and read a guide for any page', steps: ['Expand "Operational User Guides" -> click any page name -> read in Doc Mode.'] }],
    calculationsAndImpact: ['Read-only help directory.'],
    tipsAndPrecautions: ['Use the top-right "Page Guide" button on any page for quick contextual help without leaving your screen.'],
  },

  '/extractor': {
    id: 'extractor',
    title: 'AI Document Reader (Scan Photos & PDFs)',
    module: 'AI Tools',
    routePattern: '/extractor',
    audience: 'Staff with AI Reader Access',
    overview: 'Upload a payment receipt, Aadhaar/ID card, hospital bill, medical report, or school/college marksheet (image or PDF) to extract clear text and structured fields.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Document Type Tabs',
        required: 'Mandatory',
        possibleValues: ['General Text', 'Identity Card', 'Bills & Receipts', 'Medical Report', 'Education Record', 'Custom Fields'],
        meaning: 'Pick the tab matching your uploaded document for the most accurate results.',
      },
      {
        name: 'File Input (Image or PDF)',
        required: 'Mandatory',
        possibleValues: ['JPG / PNG / WebP Photo', 'PDF File'],
        meaning: 'Upload the file before clicking Extract.',
      },
    ],
    useCases: [{ title: 'Read details from a hospital bill or receipt PDF', steps: ['Choose "Bills & Receipts" -> switch to PDF or Image -> upload the file -> click Extract.'] }],
    calculationsAndImpact: ['Only reads the document for preview; nothing is saved to records until you copy or submit it.'],
    tipsAndPrecautions: ['Always visually check extracted Rupee amounts and ID numbers against the original photo/PDF.'],
  },

  '/messages': {
    id: 'messages',
    title: 'Messages & Alert Templates',
    module: 'Messaging',
    routePattern: '/messages',
    audience: 'Staff with Messaging Access & Admins',
    overview: 'Check sent WhatsApp/Telegram/App notifications and customize outgoing message wording.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Notification Templates',
        required: 'Optional',
        possibleValues: ['New Appeal Alert', 'New Campaign Alert', 'Donation Verified Receipt', 'Approval Needed'],
        meaning: 'Edit templates under Template Config to personalize messages sent to donors or team members.',
      },
    ],
    useCases: [{ title: 'Update outgoing receipt or alert wording', steps: ['Open Template Config -> edit text keeping placeholder tags intact -> Save.'] }],
    calculationsAndImpact: ['Records delivery status inside Message Logs.'],
    tipsAndPrecautions: [],
  },

  '/story-creator': {
    id: 'story-creator',
    title: 'Impact Story Writer',
    module: 'Communications',
    routePattern: '/story-creator',
    audience: 'Staff with Communications Access',
    overview: 'Turn Medical or Education case documents into respectful, privacy-safe summary stories to share with donors.',
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [
      {
        name: 'Story Category',
        required: 'Mandatory',
        possibleValues: ['Medical', 'Education'],
        meaning: 'Tailors the summary tone and visual layout for patients or students.',
      },
    ],
    useCases: [{ title: 'Draft a safe public appeal summary', steps: ['Select Medical or Education -> upload or fill case highlights -> review to confirm no private phone/Aadhaar appears.'] }],
    calculationsAndImpact: ['Creates draft text only; review before publishing on the website.'],
    tipsAndPrecautions: ['Never include personal phone numbers or unmasked Aadhaar/PAN numbers in public stories.'],
  },
};

const SETTINGS_SUB_HELP: Record<string, { title: string; overview: string; fields: PageHelpFieldSpec[]; useCases: PageHelpUseCase[]; impact: string[] }> = {
  app: {
    title: 'Settings: Organization Name, Logo & Banner',
    overview: 'Set your organization name, upload your logo, write the Home page headline, and toggle the site-wide Construction/Notice banner.',
    fields: [
      { name: 'Organization Name', required: 'Mandatory', possibleValues: ['Official Trust / Sanstha Name'], meaning: 'Shown in the header, footer, and all official receipts.' },
      { name: 'Logo & Home Banner Text', required: 'Optional', possibleValues: ['Logo Upload + Width/Height', 'Hero Title & Description', 'Notice Banner'], meaning: 'Updated immediately across the public homepage and receipts.' },
    ],
    useCases: [{ title: 'Update the organization logo or homepage text', steps: ['Upload a crisp logo -> adjust display size -> click Save Branding Settings.'] }],
    impact: ['Updates branding everywhere immediately.'],
  },
  members: {
    title: 'Settings: Public Team Directory Display',
    overview: 'Choose how Founders, Co-Founders, Finance Team, and Members are displayed on the public Team page.',
    fields: [{ name: 'Directory Groups', required: 'Optional', possibleValues: ['Founders', 'Co-Founders', 'Finance Team', 'Members'], meaning: 'Controls which member roles appear publicly.' }],
    useCases: [{ title: 'Show or hide team sections', steps: ['Toggle visibility checkboxes and verify member titles under User Management.'] }],
    impact: ['Updates the public Members page cleanly.'],
  },
  info: {
    title: 'Settings: About Us & Charity Guides Editor',
    overview: 'Edit public informational pages explaining About Us, Guiding Principles, Zakat, Sadaqah, Fidiya, and Interest rules.',
    fields: [{ name: 'Public Information Pages', required: 'Optional', possibleValues: ['Organization Info', 'Guiding Principles', 'Donation Info'], meaning: 'Shown to donors and visitors under the Info menu.' }],
    useCases: [{ title: 'Edit Zakat / Sadaqah explanation text', steps: ['Update the section text and click Save to publish it live.'] }],
    impact: ['Immediately updates the public Info pages.'],
  },
  guidance: {
    title: 'Settings: Partner Hospitals & Help Centers',
    overview: 'Add or update trusted hospitals, clinics, and educational trusts listed on the public Guidance page.',
    fields: [{ name: 'Partner Details', required: 'Mandatory', possibleValues: ['Institution Name', 'Specialty / Help Type', 'Phone & Address'], meaning: 'Helps community members find specialized external help desks.' }],
    useCases: [{ title: 'Add a trusted hospital contact', steps: ['Enter hospital name, department, phone, and address -> Save.'] }],
    impact: ['Updates the public Guidance page immediately.'],
  },
  viewport: {
    title: 'Settings: Colors, Fonts & Appearance',
    overview: 'Pick the website color theme (Light themes or Dark Ramadan themes), fonts, and visible homepage sections.',
    fields: [{ name: 'Theme & Font Presets', required: 'Optional', possibleValues: ['Light Themes', 'Dark Themes', 'Font Style'], meaning: 'Applies your selected look across all pages.' }],
    useCases: [{ title: 'Change website color theme', steps: ['Click any theme swatch to preview and save your selection.'] }],
    impact: ['Changes colors and typography across the whole platform.'],
  },
  campaign: {
    title: 'Settings: Campaign Mandatory Fields & Approval Mode',
    overview: 'Decide which Campaign form fields are required and whether Campaign edits need Admin approval before saving.',
    fields: [
      { name: 'Approval Mode', required: 'Mandatory', possibleValues: ['Mandatory', 'Optional', 'Disabled'], meaning: 'Mandatory sends changes to Verifications; Optional lets staff choose; Disabled saves right away.' },
      { name: 'Required Field Checkboxes', required: 'Optional', possibleValues: ['Dates', 'Cover Image', 'Allowed Categories', 'Documents'], meaning: 'Checked fields become Mandatory (*) on Create Campaign.' },
    ],
    useCases: [{ title: 'Make Cover Image or Dates mandatory', steps: ['Check the desired fields, choose Approval Mode, and Save.'] }],
    impact: ['Enforced immediately on Create and Edit Campaign forms.'],
  },
  lead: {
    title: 'Settings: Appeal Mandatory Fields & Approval Mode',
    overview: 'Decide which Appeal fields (Purpose, Disease, Documents, Target) are mandatory and whether edits require Admin approval.',
    fields: [
      { name: 'Approval Mode', required: 'Mandatory', possibleValues: ['Mandatory', 'Optional', 'Disabled'], meaning: 'Governs whether Appeal edits go through the Verifications queue first.' },
      { name: 'Required Field Checkboxes', required: 'Optional', possibleValues: ['Purpose', 'Disease', 'Documents', 'Target Amount'], meaning: 'Checked items become Mandatory (*) when creating an Appeal.' },
    ],
    useCases: [{ title: 'Require hospital proof on new Appeals', steps: ['Toggle Mandatory Documents in Lead Settings -> Save.'] }],
    impact: ['Applies right away on Create and Edit Appeal screens.'],
  },
  donation: {
    title: 'Settings: Donation Methods & Receipt Rules',
    overview: 'Choose which payment modes are open (UPI, Bank Transfer, Cash, Check) and whether transaction IDs or receipt uploads are mandatory.',
    fields: [{ name: 'Payment Rules', required: 'Optional', possibleValues: ['Online / UPI', 'Cash / Check', 'Mandatory UTR / Screenshot'], meaning: 'Controls what Donors and Staff must enter on Donation forms.' }],
    useCases: [{ title: 'Require screenshot proof on UPI payments', steps: ['Check Mandatory Screenshot / UTR and Save.'] }],
    impact: ['Updates both public Donate and staff Donation forms.'],
  },
  beneficiary: {
    title: 'Settings: Beneficiary Registration & Portal Access',
    overview: 'Control which KYC/family fields are mandatory for Beneficiaries and enable/disable Beneficiary Portal login.',
    fields: [{ name: 'Portal & KYC Rules', required: 'Optional', possibleValues: ['Enable Beneficiary Portal Login', 'Mandatory Aadhaar / Phone / Address'], meaning: 'Controls /portal-login Beneficiary access and Beneficiary form rules.' }],
    useCases: [{ title: 'Pause or enable Beneficiary Portal sign-in', steps: ['Toggle Beneficiary Portal Login and Save.'] }],
    impact: ['Takes effect immediately on the Portal Login and Beneficiary forms.'],
  },
  donor: {
    title: 'Settings: Donor KYC & Portal Controls',
    overview: 'Choose which Donor fields (Phone, PAN, KYC) are mandatory and turn Donor Portal login on or off.',
    fields: [{ name: 'Donor Portal & PAN Rules', required: 'Optional', possibleValues: ['Enable Donor Portal Login', 'Mandatory Phone / PAN'], meaning: 'Controls /portal-login Donor access and Donor form validation.' }],
    useCases: [{ title: 'Enable PAN requirement for tax receipts', steps: ['Toggle Mandatory PAN if required by your trust and Save.'] }],
    impact: ['Updates Donor forms, Portal Login, and Receipts.'],
  },
  user: {
    title: 'Settings: Staff Account & Password Policy',
    overview: 'Configure minimum password length, required staff fields, and login security defaults.',
    fields: [{ name: 'Security Policies', required: 'Optional', possibleValues: ['Password Length', 'Mandatory Contact Fields'], meaning: 'Applied whenever a new team member is added.' }],
    useCases: [{ title: 'Update default member rules', steps: ['Review required fields and click Save User Settings.'] }],
    impact: ['Applied on Create User and profile updates.'],
  },
  resources: {
    title: 'Settings: Internal Project & Fundraising Rules',
    overview: 'Configure internal organization resource thresholds and internal project settings.',
    fields: [{ name: 'Resource Settings', required: 'Optional', possibleValues: ['Target Thresholds', 'Project Flags'], meaning: 'Supports internal operational drives.' }],
    useCases: [{ title: 'Adjust internal targets', steps: ['Update settings and save.'] }],
    impact: ['Applies to internal resource tracking.'],
  },
  notifications: {
    title: 'Settings: Notification Teams & Alerts',
    overview: 'Assign staff groups (Founders, Finance, Verifiers) to receive alerts when new Appeals, Donations, or Approval Requests arrive.',
    fields: [{ name: 'Notification Groups', required: 'Optional', possibleValues: ['Select Members', 'Choose Alert Events'], meaning: 'Routes alerts to the right team members automatically.' }],
    useCases: [{ title: 'Send donation alerts to the Finance team', steps: ['Select Finance group -> check team members -> Save.'] }],
    impact: ['Controls who receives WhatsApp, Telegram, and Bell alerts.'],
  },
  logs: {
    title: 'Settings: Activity Logs & Diagnostics',
    overview: 'View recent system activity logs, errors, and connection health.',
    fields: [{ name: 'Log Filters', required: 'Optional', possibleValues: ['Audit Logs', 'Activity History', 'System Checks'], meaning: 'Helps Admins verify recent changes and troubleshoot errors.' }],
    useCases: [{ title: 'Check who performed a recent action', steps: ['Filter logs by date or module to trace the action.'] }],
    impact: ['Read-only activity viewer.'],
  },
  migration: {
    title: 'Settings: Data Upgrade Utilities',
    overview: 'Administrative tools to upgrade older records cleanly to the newest format.',
    fields: [{ name: 'Upgrade Tools', required: 'Optional', possibleValues: ['Format Upgrades', 'Batch Normalizers'], meaning: 'Used by Super Admins during major updates.' }],
    useCases: [{ title: 'Upgrade legacy records', steps: ['Run a Data Health Scan first, then run targeted cleanup tools if needed.'] }],
    impact: ['Safely updates older record formats.'],
  },
  'payment-gateways': {
    title: 'Settings: Official UPI, QR Code & Bank Account',
    overview: 'Set your organization’s official UPI ID, Bank Name/Account/IFSC, and payment QR image shown to donors on the Donate page.',
    fields: [
      { name: 'Official UPI ID & QR Image', required: 'Conditional', possibleValues: ['UPI ID (e.g. trust@sbi)', 'Clear QR Code Image'], meaning: 'Shown publicly so donors can scan and pay directly.' },
      { name: 'Official Bank Account Details', required: 'Conditional', possibleValues: ['Account Name', 'Account Number', 'IFSC Code', 'Bank Branch'], meaning: 'Shown under Direct Bank Transfer on the Donate page.' },
    ],
    useCases: [{ title: 'Update the donation QR code', steps: ['Upload a clear square QR image, verify the UPI ID and IFSC, and Save.'] }],
    impact: ['Updates the public Donate page immediately.'],
  },
};

/**
 * Resolves a simple, role-aware PageHelpEntry for any signed-in route (returns null for public/guest pages).
 */
export function resolvePageHelp(pathname?: string | null): PageHelpEntry | null {
  if (!pathname || isPublicRoute(pathname)) return null;
  const clean = pathname.replace(/\/+$/, '') || '/';
  const defaultDocPath = `docs/user-guides/${normalizeRouteKey(clean)}.md`;

  // Exact match first
  if (PAGE_HELP_MAP[clean]) {
    return {
      ...PAGE_HELP_MAP[clean],
      docPath: defaultDocPath,
    };
  }

  // Settings sub-pages
  if (clean.startsWith('/settings/')) {
    const subKey = clean.replace('/settings/', '').split('/')[0];
    const subSpec = SETTINGS_SUB_HELP[subKey];
    if (subSpec) {
      return {
        id: `settings-${subKey}`,
        title: subSpec.title,
        module: 'Settings',
        routePattern: clean,
        audience: 'Super Admin & Permitted Admins',
        overview: subSpec.overview,
        docPath: defaultDocPath,
        relatedDocs: STAFF_COMMON_DOCS,
        fieldsAndValues: subSpec.fields,
        useCases: subSpec.useCases,
        calculationsAndImpact: subSpec.impact,
        tipsAndPrecautions: ['Use the top Settings buttons to switch quickly between configuration sections.'],
      };
    }
    return {
      ...PAGE_HELP_MAP['/settings'],
      routePattern: clean,
      docPath: defaultDocPath,
    };
  }

  // Dynamic routes pattern matching
  if (/^\/campaign-members\/[^/]+\/donations\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/summary'],
      id: 'campaign-donations-summary',
      title: 'Campaign Financial Summary',
      module: 'Campaigns',
      routePattern: '/campaign-members/[campaignId]/donations/summary',
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations-summary.md',
    };
  }
  if (/^\/campaign-members\/[^/]+\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      id: 'campaign-donation-detail',
      title: 'Campaign Donation Record',
      module: 'Campaigns',
      routePattern: '/campaign-members/[campaignId]/donations/[donationId]',
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations-[donationId].md',
    };
  }
  if (/^\/campaign-members\/[^/]+\/donations$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/donations'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations.md',
    };
  }
  if (/^\/campaign-members\/[^/]+\/beneficiaries$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/beneficiaries'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-beneficiaries.md',
    };
  }
  if (/^\/campaign-members\/[^/]+\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/summary'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-summary.md',
    };
  }
  if (/^\/campaign-members\/[^/]+\/audit$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/audit'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-audit.md',
    };
  }
  if (/^\/campaign-members\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]'],
      docPath: 'docs/user-guides/campaign-members-[campaignId].md',
    };
  }

  if (/^\/leads-members\/[^/]+\/donations\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/summary'],
      id: 'lead-donations-summary',
      title: 'Appeal Financial Summary',
      module: 'Appeals / Leads',
      routePattern: '/leads-members/[leadId]/donations/summary',
      docPath: 'docs/user-guides/leads-members-[leadId]-donations-summary.md',
    };
  }
  if (/^\/leads-members\/[^/]+\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      id: 'lead-donation-detail',
      title: 'Appeal Donation Record',
      module: 'Appeals / Leads',
      routePattern: '/leads-members/[leadId]/donations/[donationId]',
      docPath: 'docs/user-guides/leads-members-[leadId]-donations-[donationId].md',
    };
  }
  if (/^\/leads-members\/[^/]+\/donations$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/donations'],
      docPath: 'docs/user-guides/leads-members-[leadId]-donations.md',
    };
  }
  if (/^\/leads-members\/[^/]+\/beneficiaries$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/beneficiaries'],
      docPath: 'docs/user-guides/leads-members-[leadId]-beneficiaries.md',
    };
  }
  if (/^\/leads-members\/[^/]+\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/summary'],
      docPath: 'docs/user-guides/leads-members-[leadId]-summary.md',
    };
  }
  if (/^\/leads-members\/[^/]+\/audit$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/audit'],
      docPath: 'docs/user-guides/leads-members-[leadId]-audit.md',
    };
  }
  if (/^\/leads-members\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]'],
      docPath: 'docs/user-guides/leads-members-[leadId].md',
    };
  }

  if (/^\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      docPath: 'docs/user-guides/donations-[donationId].md',
    };
  }
  if (/^\/donors\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donors/[donorId]'],
      docPath: 'docs/user-guides/donors-[donorId].md',
    };
  }
  if (/^\/beneficiaries\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/beneficiaries/[beneficiaryId]'],
      docPath: 'docs/user-guides/beneficiaries-[beneficiaryId].md',
    };
  }
  if (/^\/users\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/users/[userId]'],
      docPath: 'docs/user-guides/users-[userId].md',
    };
  }

  if (/^\/donor-portal\/receipt\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donor-portal/receipt/[donationId]'],
      docPath: 'docs/user-guides/donor-portal-receipt-[donationId].md',
    };
  }
  if (clean.startsWith('/donor-portal')) {
    return {
      ...PAGE_HELP_MAP['/donor-portal'],
      id: `donor-portal-${normalizeRouteKey(clean)}`,
      routePattern: clean,
      docPath: defaultDocPath,
    };
  }
  if (clean.startsWith('/beneficiary-portal')) {
    return {
      ...PAGE_HELP_MAP['/beneficiary-portal'],
      id: `beneficiary-portal-${normalizeRouteKey(clean)}`,
      routePattern: clean,
      docPath: defaultDocPath,
    };
  }
  if (clean.startsWith('/messages')) {
    return {
      ...PAGE_HELP_MAP['/messages'],
      routePattern: clean,
      docPath: defaultDocPath,
    };
  }

  // Fallback for other signed-in pages
  return {
    id: normalizeRouteKey(clean),
    title: `Help Guide: ${clean.replace(/^\/+/, '').replace(/[-/]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
    module: 'Workspace Guide',
    routePattern: clean,
    audience: 'Signed-In Users & Staff',
    overview:
      'Step-by-step help for using this page, understanding required vs optional fields, and checking how actions affect your records.',
    docPath: defaultDocPath,
    relatedDocs: STAFF_COMMON_DOCS,
    fieldsAndValues: [FIELD_INITIATIVE_STATUS, FIELD_PUBLIC_VISIBILITY, FIELD_DONATION_TYPES],
    useCases: [
      {
        title: 'Find step-by-step instructions for this page',
        steps: ['Switch to the "Full Simple Guide" tab above or search by field name to see what to enter.'],
      },
    ],
    calculationsAndImpact: ['Only actions permitted for your role are shown and saved cleanly.'],
    tipsAndPrecautions: ['You can open "All Website Guides" anytime for the full list of user guides.'],
  };
}
