/**
 * Comprehensive route-aware Help Guide Registry for all non-public pages.
 * Documents purpose, fields, possible values, use cases, calculations, and DB/Storage effects.
 */

export interface PageHelpFieldSpec {
  name: string;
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

const PUBLIC_PREFIXES = ['/campaign-public', '/leads-public', '/info'];

/** Returns true for guest-facing / login routes where the in-app Help button stays hidden. */
export function isPublicRoute(pathname?: string | null): boolean {
  if (!pathname) return true;
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (EXACT_PUBLIC_ROUTES.has(normalized)) return true;
  return PUBLIC_PREFIXES.some((prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`));
}

function normalizeRouteKey(pathname: string): string {
  return pathname.replace(/^\/+|\/+$/g, '').replace(/\//g, '-') || 'home';
}

const SHARED_INITIATIVE_STATUS_FIELD: PageHelpFieldSpec = {
  name: 'Initiative Status (status)',
  possibleValues: ['Upcoming', 'Active', 'Completed'],
  meaning:
    'Upcoming = queued/planned; Active = currently accepting support & ongoing; Completed = finished/closed (legacy DB values "Archived" / "Closed" normalize to Completed via Data Health).',
};

const SHARED_PUBLIC_VISIBILITY_FIELD: PageHelpFieldSpec = {
  name: 'Public Visibility (publicVisibility)',
  possibleValues: ['Hold', 'Ready to Publish', 'Published'],
  meaning:
    'Hold = internal working draft hidden from website; Ready to Publish = vetted internal queue; Published = visible on /campaign-public, /leads-public, Home, and Donor Portal.',
};

const SHARED_AUTHENTICITY_FIELD: PageHelpFieldSpec = {
  name: 'Authenticity Verification (authenticityStatus)',
  possibleValues: ['Pending Verification', 'Verified', 'Rejected', 'On Hold', 'Need More Details'],
  meaning:
    'Controls trust separation in /campaign-members and /leads-members tabs and gates whether an item can go live as Published.',
};

const SHARED_PRIORITY_FIELD: PageHelpFieldSpec = {
  name: 'Urgency / Priority (priority)',
  possibleValues: ['Urgent', 'High', 'Medium', 'Low'],
  meaning:
    'Drives public display ordering via priority weight (Urgent=4, High=3, Medium=2, Low=1) so life-saving or urgent appeals appear first.',
};

const SHARED_DONATION_TYPES_FIELD: PageHelpFieldSpec = {
  name: 'Allowed Donation Types (allowedDonationTypes)',
  possibleValues: ['Fitra', 'Zakat', 'Sadaqah', 'Fidiya', 'Interest', 'Lillah', 'Loan', 'Monthly Contribution'],
  meaning:
    'Only Verified donations matching at least one selected category count toward this initiative goal progress bar; other categories count under Apart From Goal.',
};

const SHARED_ZAKAT_GOAL_CALCULATION =
  'Goal Progress: Only Verified donations matching allowedDonationTypes add to the progress bar. Zakat Surplus = max(0, allowedZakatDonations - separateZakatAllocatedToBeneficiaries). Both collectedAmount and zakatAllocatedAmount stay synced in Firestore.';

const SHARED_CASE_ID_RULE =
  'Case ID Format (DDMMYYYYXX): Auto-generated globally unique 10-digit code across both Campaigns & Appeals. Changing Case ID cascades to linked donations (caseId / linkCaseId) and renames per-record Storage document folders.';

const SHARED_BACKGROUND_STORAGE_RULE =
  'Header Backgrounds: Stored once per SHA-256 hash inside shared Firebase Storage backgrounds/{Purpose}/... and indexed in Firestore purpose_backgrounds so Campaigns & Appeals link without duplicate files. Documents store privately inside {module}/{caseId}_{docId}/documents/.';

const PAGE_HELP_MAP: Record<string, Omit<PageHelpEntry, 'docPath'>> = {
  '/dashboard': {
    id: 'dashboard',
    title: 'Operations Command Center (Dashboard)',
    module: 'Core Workspace',
    routePattern: '/dashboard',
    audience: 'Organization Staff, Admin & Super Admin',
    overview:
      'Central hub displaying live organization metrics, priority queues (Pending Verifications, Appeals needing attention), and role-filtered quick navigation cards for every permitted module.',
    fieldsAndValues: [
      {
        name: 'Quick Action Modules',
        possibleValues: ['Campaigns', 'Appeals / Leads', 'Donations', 'Donors', 'Beneficiaries', 'Users', 'Verifications', 'Analytics', 'Settings'],
        meaning: 'Cards dynamically appear or hide based on your user role (Super Admin / Admin / User) and module read/create permissions.',
      },
      {
        name: 'Organization Impact Totals',
        possibleValues: ['Total Verified Donations', 'Active Campaigns', 'Urgent Appeals', 'Pending Approvals'],
        meaning: 'Calculated live from verified donations, active initiatives, and open verification queue requests.',
      },
    ],
    useCases: [
      {
        title: 'Start daily operations check',
        steps: [
          'Check Pending Verifications count in the top alerts or header bell.',
          'Review Urgent Appeals and Active Campaigns requiring funding or disbursement.',
          'Jump directly into Donations, Beneficiaries, or Settings via module cards.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Pulls aggregate stats safely via public/session hooks without modifying Firestore documents.',
      'Module cards enforce read permissions from User Profile before routing.',
    ],
    tipsAndPrecautions: [
      'Super Admin & Admin users see all core operational cards; Admin without User Creation permission sees User Management restricted.',
    ],
  },

  '/profile': {
    id: 'profile',
    title: 'My Profile & Active Sessions',
    module: 'Account',
    routePattern: '/profile',
    audience: 'Any Signed-In Organization Member',
    overview:
      'Allows signed-in users to inspect their personal account details, assigned Organization Group/Title, effective Role & Permissions, linked Donor/Beneficiary portal accounts, and active sign-in sessions.',
    fieldsAndValues: [
      {
        name: 'Account Status',
        possibleValues: ['Active', 'Inactive'],
        meaning: 'Only Active members can sign in and perform operations.',
      },
      {
        name: 'Access Role',
        possibleValues: ['Super Admin', 'Admin', 'User', 'Donor', 'Beneficiary'],
        meaning: 'Determines module-level create, read, update, delete access and Admin System Settings clearance.',
      },
    ],
    useCases: [
      {
        title: 'Verify permissions & linked portals',
        steps: [
          'Open Profile from top-right avatar dropdown -> My Profile.',
          'Verify your Login ID, Organization Group, and linked Donor/Beneficiary IDs.',
          'Inspect active device sessions and revoke unfamiliar sessions if needed.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Sensitive fields (role, status, permissions, organizationGroup) are protected in Firestore rules so only User Managers/Super Admins can alter them.',
    ],
    tipsAndPrecautions: ['Always log out from shared devices or revoke old sessions from the Session table.'],
  },

  '/analytics': {
    id: 'analytics',
    title: 'Analytics & Financial Intelligence',
    module: 'Analytics',
    routePattern: '/analytics',
    audience: 'Staff with Analytics Read Permission / Admin / Super Admin',
    overview:
      'Visualizes donation cashflow across categories, Zakat vs Sadaqah vs Ration utilization, database growth metrics, and cloud storage trends across configurable time windows.',
    fieldsAndValues: [
      {
        name: 'Analytics Tabs',
        possibleValues: ['General / Overview', 'Database', 'Storage'],
        meaning: 'Switches between financial fundraising charts, Firestore collection distributions, and storage asset summaries.',
      },
      {
        name: 'Period & Granularity Filters',
        possibleValues: ['All Time', 'This Month', 'This Year', 'Last 3 Months', 'Daily', 'Weekly', 'Monthly'],
        meaning: 'Slices donation trends, donor signups, and beneficiary growth charts.',
      },
    ],
    useCases: [
      {
        title: 'Audit Zakat & Category Totals',
        steps: [
          'Select This Month or This Year from the timeframe filter.',
          'Compare Fitra, Zakat, Sadaqah, Fidiya, Interest, Lillah, and Loan collections.',
          'Cross-check totals against /donations/summary Goal Raised figures.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Only Verified donations feed official collection charts; Pending and Canceled rows are excluded from raised totals.',
    ],
    tipsAndPrecautions: ['Use Sticky table headers in breakdown grids to inspect category totals on narrow viewports.'],
  },

  '/verifications': {
    id: 'verifications',
    title: 'Verification Pipeline & Audit History',
    module: 'Verifications',
    routePattern: '/verifications',
    audience: 'Assigned Verifiers, Admin & Super Admin',
    overview:
      'Governs maker-checker approvals when updates to Campaigns, Leads, Beneficiaries, or Donations require organizational quorum before committing to Firestore.',
    fieldsAndValues: [
      {
        name: 'Pipeline Tabs',
        possibleValues: ['My Tasks', 'Global Pipeline', 'Audit History'],
        meaning: 'My Tasks = awaiting your vote; Global Pipeline = all open requests; Audit History = compact table with Review Audit modal.',
      },
      {
        name: 'Request Status',
        possibleValues: ['Pending', 'Approved', 'Rejected'],
        meaning: 'Approved applies queued changes and runs cascading sync; Rejected closes request without modifying main record.',
      },
    ],
    useCases: [
      {
        title: 'Approve a Campaign/Lead summary or Case ID change',
        steps: [
          'Open My Tasks or Global Pipeline and click Review.',
          'Compare old vs new field diffs highlighted inside the Audit modal.',
          'Approve to commit changes; system automatically renames Storage folders if Case ID changed and recalculates goals.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Approving campaigns/leads syncs linked donation metadata, triggers renameStorageFolderAction when caseId changed, and reconciles collectedAmount + zakatAllocatedAmount.',
      'Approving donations triggers bulkRecalculateInitiativeTotalsAction.',
    ],
    tipsAndPrecautions: [
      'In Data Settings, verificationMode can be set to Mandatory, Optional (bypassable), or Disabled.',
    ],
  },

  '/campaigns': {
    id: 'campaigns-redirect',
    title: 'Campaigns Hub',
    module: 'Campaigns',
    routePattern: '/campaign-members',
    audience: 'Staff with Campaigns Access',
    overview: 'Manages all organizational campaigns grouped by Live Website status, readiness, hold/rejected review state, and Year/Month completed groups.',
    fieldsAndValues: [SHARED_INITIATIVE_STATUS_FIELD, SHARED_PUBLIC_VISIBILITY_FIELD, SHARED_AUTHENTICITY_FIELD, SHARED_PRIORITY_FIELD],
    useCases: [],
    calculationsAndImpact: [SHARED_ZAKAT_GOAL_CALCULATION],
    tipsAndPrecautions: [],
  },

  '/campaign-members': {
    id: 'campaign-members',
    title: 'Campaigns Management Hub',
    module: 'Campaigns',
    routePattern: '/campaign-members',
    audience: 'Staff with Campaigns Read Permission / Admin / Super Admin',
    overview:
      'Organizes every campaign into actionable operational buckets: Live on Website, Working / Ready to Publish, On Hold Campaigns, Rejected Campaigns, Completed Campaigns (Published), and Completed Campaigns (Not Published).',
    fieldsAndValues: [
      {
        name: 'Campaign Sections',
        possibleValues: [
          'Live on Website',
          'Working / Ready to Publish',
          'On Hold Campaigns',
          'Rejected Campaigns',
          'Completed Campaigns (Published)',
          'Completed Campaigns (Not Published)',
        ],
        meaning: 'Classified automatically from status, authenticityStatus, and publicVisibility via classifyMemberInitiativeSection.',
      },
      {
        name: 'Campaign Category',
        possibleValues: ['Ration', 'Relief', 'General', 'Medical', 'Education'],
        meaning: 'Filterable campaign theme matching the Purpose Background library.',
      },
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
    ],
    useCases: [
      {
        title: 'Publish a verified campaign to website',
        steps: [
          'Verify the campaign Authenticity is Verified and Status is Active or Upcoming.',
          'Open Summary -> set Public Visibility to Published.',
          'Campaign immediately moves from Working / Ready to Publish to Live on Website and appears on /campaign-public.',
        ],
      },
      {
        title: 'Inspect Completed Campaigns by Year & Month',
        steps: [
          'Scroll to Completed Campaigns (Published) or (Not Published).',
          'Expand any Year or Month accordion row to inspect Goal Funded totals per period.',
        ],
      },
    ],
    calculationsAndImpact: [
      SHARED_ZAKAT_GOAL_CALCULATION,
      'Completed groups aggregate both yearly and monthly Goal Funded: Rs. collected / Rs. target.',
    ],
    tipsAndPrecautions: [
      'Hold and Rejected campaigns remain separated so drafts or declined items never publish prematurely.',
    ],
  },

  '/campaign-members/create': {
    id: 'campaign-members-create',
    title: 'Create New Campaign',
    module: 'Campaigns',
    routePattern: '/campaign-members/create',
    audience: 'Staff with Campaigns Create Permission / Admin / Super Admin',
    overview:
      'Registers a new community campaign with Case ID (DDMMYYYYXX), financial target, allowed donation categories, website visibility, Purpose-filtered shared background image, and supporting documents.',
    fieldsAndValues: [
      {
        name: 'Case ID (caseId)',
        possibleValues: ['Auto DDMMYYYYXX', 'Custom Unique 10-Digit ID'],
        meaning: SHARED_CASE_ID_RULE,
      },
      {
        name: 'Category (category)',
        possibleValues: ['Ration', 'Relief', 'General', 'Medical', 'Education'],
        meaning: 'Automatically filters Header Background options and suggests matching visual artwork.',
      },
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PRIORITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_DONATION_TYPES_FIELD,
      {
        name: 'Campaign Header Background & Documents',
        possibleValues: ['Built-in Purpose Gallery', 'Shared backgrounds/{Purpose}/ Upload', 'Show All Purposes Toggle', 'Supporting Files (isPublic flag)'],
        meaning: SHARED_BACKGROUND_STORAGE_RULE,
      },
    ],
    useCases: [
      {
        title: 'Launch a Ramadan Ration or Medical Campaign',
        steps: [
          'Enter Title, Description, Start/End Dates, and verify auto-generated Case ID.',
          'Select Category (e.g. Ration or Medical) and Target Amount.',
          'Pick Allowed Donation Types (e.g. Zakat, Sadaqah, Lillah) and set Visibility / Authenticity.',
          'Choose a Purpose-filtered cover image below Public Visibility (or upload one shared PNG) and attach proof documents.',
        ],
      },
    ],
    calculationsAndImpact: [
      'New uploads run SHA-256 deduplication in backgrounds/{Category}/ and register into Firestore purpose_backgrounds so identical images are never stored twice.',
      'Document attachments store inside campaigns/{caseId}_{campaignId}/documents/.',
    ],
    tipsAndPrecautions: [
      'Mandatory fields configured in Settings -> Campaign Settings must be filled before saving.',
    ],
  },

  '/campaign-members/[campaignId]': {
    id: 'campaign-detail-workspace',
    title: 'Campaign Workspace & Ration / Item List Manager',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]',
    audience: 'Staff with Campaigns Read / Update Permission',
    overview:
      'Manages Campaign item categories, Ration Kit master unit prices, and family size tiers (Member 1, Members 2-4, etc.), automatically computing Target Requirement.',
    fieldsAndValues: [
      {
        name: 'Item Price List vs Family Tiers',
        possibleValues: ['Master Item Price List', 'Custom Tier Categories'],
        meaning: 'Updating a unit price in the Master Item Price List cascades unit cost updates across linked tiers.',
      },
      {
        name: 'Sub-Navigation Tabs',
        possibleValues: ['Summary', 'Plan & Goal / Item Lists', 'Beneficiaries', 'Donations', 'Audit'],
        meaning: 'Quickly switch between summary metadata, item cost calculation, linked recipients, donations, and audit trail.',
      },
    ],
    useCases: [
      {
        title: 'Update Ration Kit commodity pricing',
        steps: [
          'Open Item Lists / Master Price List and adjust quantity or unit rate.',
          'Save changes to recalculate each beneficiary tier kit cost automatically.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Ration Kit Unit Cost * Linked Beneficiaries = Estimated Kit Requirement; tracks separately from cash Zakat allocations.',
    ],
    tipsAndPrecautions: ['Check Settings -> Campaign Settings for Mandatory vs Optional verification rules on updates.'],
  },

  '/campaign-members/[campaignId]/summary': {
    id: 'campaign-summary',
    title: 'Campaign Summary, Financial Breakdown & Editor',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/summary',
    audience: 'Staff with Campaigns Read / Update Permission',
    overview:
      'Shows complete Campaign goal progress, Ration Kit vs Separate Cash Zakat disbursement totals, public documents, and full edit controls (positioned with Background & Documents below Show on Website).',
    fieldsAndValues: [
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
      SHARED_PRIORITY_FIELD,
      SHARED_DONATION_TYPES_FIELD,
      {
        name: 'Financial Breakdown Cards',
        possibleValues: ['Goal Progress (collectedAmount / targetAmount)', 'Total Collected (All Types)', 'Apart From Goal', 'Separate Zakat Cash'],
        meaning: 'Keeps Ration Goal funds separate from cash Zakat disbursed directly to eligible beneficiaries.',
      },
    ],
    useCases: [
      {
        title: 'Edit Case ID or Cover Background',
        steps: [
          'Click Modify / Edit mode, update Case ID or select/upload a Purpose background below Show on Website.',
          'Save directly (or route through Verification Pipeline if Mandatory mode is active).',
        ],
      },
    ],
    calculationsAndImpact: [
      SHARED_CASE_ID_RULE,
      SHARED_ZAKAT_GOAL_CALCULATION,
      SHARED_BACKGROUND_STORAGE_RULE,
    ],
    tipsAndPrecautions: ['Changing Case ID automatically migrates Storage document folders and linked donations.'],
  },

  '/campaign-members/[campaignId]/beneficiaries': {
    id: 'campaign-beneficiaries',
    title: 'Campaign Beneficiary Allocations & Zakat Cash',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/beneficiaries',
    audience: 'Staff with Campaign Beneficiaries Access',
    overview:
      'Links verified Master Beneficiaries into the campaign, assigns Kit / Item Tiers, records Separate Cash Zakat disbursements, and tracks delivery status.',
    fieldsAndValues: [
      {
        name: 'Aid Delivery Status',
        possibleValues: ['Pending', 'Given'],
        meaning: 'Marks whether assistance/ration/cash has been physically handed over to the family.',
      },
      {
        name: 'Zakat Eligibility & Cash Allocation',
        possibleValues: ['isEligibleForZakat: true | false', 'zakatAllocation (Rs.)'],
        meaning: 'Only Zakat-eligible beneficiaries can receive cash Zakat allocations; sums into campaign zakatAllocatedAmount.',
      },
    ],
    useCases: [
      {
        title: 'Assign beneficiaries and record Zakat cash',
        steps: [
          'Click Add / Link Beneficiary from the Master Registry.',
          'Assign Ration Tier / Kit Value and optional Zakat Cash amount.',
          'Mark status Given once distributed (bulk or per row).',
        ],
      },
    ],
    calculationsAndImpact: [
      'Every Zakat cash change updates zakatAllocatedAmount and deducts Zakat surplus from collectedAmount cleanly.',
    ],
    tipsAndPrecautions: ['Ensure Referral and Zakat eligibility flags are accurate in /beneficiaries before linking.'],
  },

  '/campaign-members/[campaignId]/donations': {
    id: 'campaign-donations',
    title: 'Campaign Linked Donations & Batch Actions',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/donations',
    audience: 'Staff with Campaign Donations Access',
    overview:
      'Displays all donations linked to this campaign with multi-select batch toolbar (DonationBatchBar) for Donor Mapping, Allocate/Relink Cause, Unlink from Campaign or All Causes, and Authentication status.',
    fieldsAndValues: [
      {
        name: 'Donation Authentication Status',
        possibleValues: ['Verified', 'Pending', 'Canceled'],
        meaning: 'Only Verified amounts count toward collectedAmount.',
      },
      {
        name: 'Multi-Select Batch Actions (DonationBatchBar)',
        possibleValues: ['Auto-Map Donor', 'Manual Map Donor', 'Unmap Donor', 'Allocate to Cause', 'Unlink This Cause / All Causes', 'Verify / Pending / Cancel'],
        meaning: 'Supports selecting multiple rows simultaneously via checkboxes on desktop or mobile.',
      },
    ],
    useCases: [
      {
        title: 'Bulk verify or deallocate multiple donations',
        steps: [
          'Check multiple donation rows in the table.',
          'Use Authentication -> Verify Selection or Deallocate / Unlink from the top DonationBatchBar.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Linking/Unlinking/Status updates automatically rename donation Storage filenames/paths and recalculate campaign collectedAmount.',
    ],
    tipsAndPrecautions: ['Unlinking from All Causes moves the donation cleanly to the unallocated/ pool.'],
  },

  '/campaign-members/[campaignId]/audit': {
    id: 'campaign-audit',
    title: 'Campaign Audit Trail',
    module: 'Campaigns',
    routePattern: '/campaign-members/[campaignId]/audit',
    audience: 'Staff with Campaigns Read Access',
    overview: 'Shows chronological field-level audit history (who changed what, old -> new values, approvals, and Case ID changes) for accountability.',
    fieldsAndValues: [
      {
        name: 'Audit Action Types',
        possibleValues: ['CREATE', 'UPDATE', 'DELETE', 'LINK', 'UNLINK', 'APPROVE', 'REJECT'],
        meaning: 'Identifies what operation modified the campaign record or Storage links.',
      },
    ],
    useCases: [
      {
        title: 'Trace edits and approvals',
        steps: ['Filter or inspect timestamps and user attribution for every recorded modification.'],
      },
    ],
    calculationsAndImpact: ['Read-only audit viewer reading audit_logs for targetId == campaignId.'],
    tipsAndPrecautions: ['Audit logs are immutable from standard UI controls.'],
  },

  '/leads-members': {
    id: 'leads-members',
    title: 'Appeals / Leads Management Hub',
    module: 'Leads / Appeals',
    routePattern: '/leads-members',
    audience: 'Staff with Leads Read Permission / Admin / Super Admin',
    overview:
      'Separates all beneficiary Appeals into Live on Website, Working / Ready to Publish, On Hold Appeals, Rejected Appeals, Completed Appeals (Published), and Completed Appeals (Not Published) with Year & Month Goal Funded totals.',
    fieldsAndValues: [
      {
        name: 'Appeal Sections',
        possibleValues: [
          'Live on Website',
          'Working / Ready to Publish',
          'On Hold Appeals',
          'Rejected Appeals',
          'Completed Appeals (Published)',
          'Completed Appeals (Not Published)',
        ],
        meaning: 'Prevents Hold/Rejected or Completed-unpublished records from mixing into Live public appeals.',
      },
      {
        name: 'Appeal Purpose',
        possibleValues: ['Medical', 'Education', 'Relief', 'General', 'Other'],
        meaning: 'Categorizes appeal type (Hospital/Medicine, Fees/Books, Ration/Utility, General Welfare).',
      },
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
      SHARED_PRIORITY_FIELD,
    ],
    useCases: [
      {
        title: 'Review Hold vs Rejected vs Completed appeals',
        steps: [
          'Use section accordions or filter controls to inspect On Hold or Rejected cases.',
          'Check Completed Appeals (Published) vs (Not Published) to audit closed cases by Year & Month.',
        ],
      },
    ],
    calculationsAndImpact: [SHARED_ZAKAT_GOAL_CALCULATION],
    tipsAndPrecautions: ['Completed appeals remain viewable internally regardless of publicVisibility.'],
  },

  '/leads-members/create': {
    id: 'leads-members-create',
    title: 'Create Appeal / Lead Record',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/create',
    audience: 'Staff with Leads Create Permission / Admin / Super Admin',
    overview:
      'Registers an individual or family help Appeal (Medical operation/medicine/hospital billing, Education fee/books/college, Relief ration/utility bills, General aid) with auto Case ID, priority, visibility, Purpose-filtered cover gallery, and proof files.',
    fieldsAndValues: [
      {
        name: 'Purpose & Category Sub-Options',
        possibleValues: [
          'Medical -> Hospital Bill | Doctor Fees | Medication | Surgery | Other',
          'Education -> School Fees | College Fees | Tuition Fees | Exam Fees | Hostel Fees | Books & Uniforms | Educational Materials | Other',
          'Relief -> Ration Kit | Financial Aid | Disaster Relief | Shelter Assistance | Utility Bill Payment | Other',
          'General / Other Welfare',
        ],
        meaning: 'Selecting Purpose & Category filters clinical/academic fields AND auto-selects matching realistic background images.',
      },
      {
        name: 'Case ID (caseId)',
        possibleValues: ['Auto DDMMYYYYXX', 'Custom Unique 10-Digit ID'],
        meaning: SHARED_CASE_ID_RULE,
      },
      {
        name: 'Medical Disease & Seriousness',
        possibleValues: ['Seriousness: High | Moderate | Low', 'Disease Keyword (e.g. Heart, Kidney, Kid, Eye, Cancer, Medicine, Bill)'],
        meaning: 'Entering disease or treatment keywords auto-matches the most relevant realistic cover image.',
      },
      {
        name: 'Education Details',
        possibleValues: ['Degree (SSC..MBBS/B.Pharm/M.E.)', 'Year (First..Final)', 'Semester (1st..8th / Annual)'],
        meaning: 'Shown automatically when Purpose is Education.',
      },
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PRIORITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_DONATION_TYPES_FIELD,
      {
        name: 'Appeal Header Background & Lead Documents',
        possibleValues: ['Purpose-Filtered Gallery', 'Show All Purposes Toggle', 'Upload Custom Image -> backgrounds/{Purpose}/', 'Proof Documents'],
        meaning: SHARED_BACKGROUND_STORAGE_RULE,
      },
    ],
    useCases: [
      {
        title: 'Create a Medical Operation or Medicine Billing Appeal',
        steps: [
          'Enter Appeal Title, Date Range, and confirm the auto-generated Case ID.',
          'Select Purpose = Medical and Category = Surgery / Medication / Hospital Bill, then fill Disease & Seriousness.',
          'Set Required/Target Goal, Allowed Donation Types, Authenticity, and Public Visibility.',
          'Pick a matched Medical background below Public Visibility (or upload one) and attach hospital bills/reports.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Custom cover images upload once into backgrounds/{Purpose}/ via SHA-256 deduplication in purpose_backgrounds.',
      'Supporting documents store under leads/{caseId}_{leadId}/documents/ with Privacy flags.',
    ],
    tipsAndPrecautions: [
      'Fields marked mandatory in Settings -> Lead Settings cannot be skipped.',
    ],
  },

  '/leads-members/[leadId]': {
    id: 'lead-detail-workspace',
    title: 'Appeal Item List & Requirement Workspace',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/[leadId]',
    audience: 'Staff with Leads Read / Update Permission',
    overview: 'Configures itemized costs (Medicines, Surgery Estimate, Fees, Ration Kits) for the appeal and links navigation across Summary, Beneficiaries, Donations, and Audit.',
    fieldsAndValues: [
      {
        name: 'Item Categories & Requirement Total',
        possibleValues: ['Single/Multi Category Cost Items', 'Item Price List Sync'],
        meaning: 'Sums unit prices x quantity x beneficiary tiers into calculated financial requirement.',
      },
    ],
    useCases: [
      {
        title: 'Break down medical/educational expenses cleanly',
        steps: ['Add line items (e.g., Surgery Charge, Medicines, Lab Tests) so donors and verifiers see exact cost breakdowns.'],
      },
    ],
    calculationsAndImpact: ['Updates lead itemCategories in Firestore without altering verified donation balances.'],
    tipsAndPrecautions: ['Use Summary tab to edit goal target, Case ID, cover background, and visibility.'],
  },

  '/leads-members/[leadId]/summary': {
    id: 'lead-summary',
    title: 'Appeal Summary, Goal Reconciliation & Editor',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/[leadId]/summary',
    audience: 'Staff with Leads Read / Update Permission',
    overview:
      'Comprehensive view & editor for an Appeal: live Goal Progress, Separate Zakat Cash vs Direct Goal pools, Case ID editor, Authenticity & Show on Website selectors, Purpose-filtered background gallery, and Proof Documents.',
    fieldsAndValues: [
      SHARED_INITIATIVE_STATUS_FIELD,
      SHARED_PRIORITY_FIELD,
      SHARED_AUTHENTICITY_FIELD,
      SHARED_PUBLIC_VISIBILITY_FIELD,
      SHARED_DONATION_TYPES_FIELD,
      {
        name: 'Document Visibility Flag (isPublic)',
        possibleValues: ['Public (Visible on /leads-public)', 'Private (Staff Only)'],
        meaning: 'Controls whether sensitive hospital bills or ID proofs are shared publicly.',
      },
    ],
    useCases: [
      {
        title: 'Publish, update cover image, or mark appeal Completed',
        steps: [
          'Click Edit / Modify to adjust Status, AuthenticityStatus, Show on Website, or Background below Visibility.',
          'When Active or Completed under Optional verification mode, you can save directly or queue for verification.',
        ],
      },
    ],
    calculationsAndImpact: [SHARED_ZAKAT_GOAL_CALCULATION, SHARED_CASE_ID_RULE, SHARED_BACKGROUND_STORAGE_RULE],
    tipsAndPrecautions: ['Always check isPublic on medical documents before publishing an appeal to the public site.'],
  },

  '/leads-members/[leadId]/beneficiaries': {
    id: 'lead-beneficiaries',
    title: 'Appeal Beneficiary Assignment & Zakat Cash',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/[leadId]/beneficiaries',
    audience: 'Staff with Lead Beneficiaries Access',
    overview: 'Assigns recipients from the Master Beneficiary Registry to this Appeal, sets Kit/Aid values and Separate Zakat Cash disbursements, and marks aid as Given or Pending.',
    fieldsAndValues: [
      {
        name: 'Assistance Status',
        possibleValues: ['Pending', 'Given'],
        meaning: 'Tracks whether approved funds/aid reached the beneficiary.',
      },
      {
        name: 'Separate Cash Zakat (zakatAllocation)',
        possibleValues: ['Eligible Only (Rs. >= 0)'],
        meaning: 'Recorded separately from Ration/Direct goal targets and deducted from Zakat Goal surplus.',
      },
    ],
    useCases: [
      {
        title: 'Mark aid distributed & sync Zakat totals',
        steps: ['Select linked beneficiary row(s) -> set zakatAllocation (if Zakat eligible) and update status to Given.'],
      },
    ],
    calculationsAndImpact: ['Updates leads/{leadId}/beneficiaries and triggers syncInitiativeCollectedTotals for collectedAmount & zakatAllocatedAmount.'],
    tipsAndPrecautions: ['Verify beneficiary Master KYC status in /beneficiaries before final disbursement.'],
  },

  '/leads-members/[leadId]/donations': {
    id: 'lead-donations',
    title: 'Appeal Donations Ledger & Multi-Select Actions',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/[leadId]/donations',
    audience: 'Staff with Lead Donations Access',
    overview: 'Lists every contribution linked to this Appeal and supports multi-select DonationBatchBar actions (Auto/Manual Map Donor, Allocate/Relink Cause, Unlink from Appeal or All Causes, Verify/Pending/Cancel).',
    fieldsAndValues: [
      {
        name: 'Batch Actions (Multi-Select)',
        possibleValues: ['Auto-Map Profiles', 'Manual Map Donor', 'Unmap Donor', 'Allocate to Cause', 'Deallocate / Unlink', 'Verify Selection', 'Revert to Pending', 'Set to Canceled'],
        meaning: 'Works identically to Donation Registry for 1 or multiple selected donations.',
      },
    ],
    useCases: [
      {
        title: 'Unlink or verify multiple donations at once',
        steps: [
          'Check multiple donation rows.',
          'Choose Deallocate / Unlink (this Appeal or All Causes) or Authentication -> Verify Selection.',
        ],
      },
    ],
    calculationsAndImpact: ['Immediately updates donation Storage paths, linkSplit, and Lead collectedAmount.'],
    tipsAndPrecautions: ['Unlinking keeps the money safely in donations rather than deleting financial history.'],
  },

  '/leads-members/[leadId]/audit': {
    id: 'lead-audit',
    title: 'Appeal Audit Log',
    module: 'Leads / Appeals',
    routePattern: '/leads-members/[leadId]/audit',
    audience: 'Staff with Leads Read Access',
    overview: 'Complete immutable history of edits, status changes, approvals, and Case ID migrations on this Appeal.',
    fieldsAndValues: [
      {
        name: 'Logged Events',
        possibleValues: ['CREATE', 'UPDATE', 'APPROVE', 'REJECT', 'LINK', 'UNLINK'],
        meaning: 'Records performer identity, timestamp, and before/after field diffs.',
      },
    ],
    useCases: [{ title: 'Inspect change history', steps: ['Review any status, goal, or document modification for audit transparency.'] }],
    calculationsAndImpact: ['Read-only audit log query scoped to this Appeal ID.'],
    tipsAndPrecautions: [],
  },

  '/donations': {
    id: 'donations',
    title: 'Donation Registry',
    module: 'Donations',
    routePattern: '/donations',
    audience: 'Staff with Donations Read/Write Access',
    overview:
      'Master financial ledger for every incoming contribution. Supports recording donations, splitting across donation categories & multiple initiatives, linking/mapping Donor profiles, OCR receipt scanning, and full batch operations.',
    fieldsAndValues: [
      {
        name: 'Donation Status (status)',
        possibleValues: ['Pending', 'Verified', 'Canceled'],
        meaning: 'Pending = unconfirmed; Verified = confirmed & counted in goal totals and Donor receipts; Canceled = excluded from totals.',
      },
      SHARED_DONATION_TYPES_FIELD,
      {
        name: 'Initiative Allocation (linkSplit)',
        possibleValues: ['Linked to Campaign/Lead ID(s)', 'unallocated (General Pool)'],
        meaning: 'Allows 1 donation to fund multiple causes or hold in unallocated until assigned.',
      },
      {
        name: 'Multi-Select Toolbar (DonationBatchBar)',
        possibleValues: ['Auto-Map', 'Manual Map', 'Unmap Donor', 'Allocate to Cause', 'Unlink Causes', 'Verify / Pending / Cancel'],
        meaning: 'Acts cleanly across 1 or dozens of checked donation records.',
      },
    ],
    useCases: [
      {
        title: 'Map unlinked donations to Donors and Campaigns',
        steps: [
          'Filter unmapped or unallocated donations using the sticky header search & multi-select filters.',
          'Select rows and click Auto-Map Profiles or Allocate to Cause.',
          'Verify transactions via Authentication -> Verify Selection after confirming receipt/UTR.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Changing status, donorId, or linkSplit automatically renames Cloud Storage folders/files (donations/{caseIdsTag}_{donationId}/...) and recalculates initiative collectedAmount.',
    ],
    tipsAndPrecautions: [
      'Always verify payment screenshot / UTR before setting status to Verified.',
    ],
  },

  '/donations/summary': {
    id: 'donations-summary',
    title: 'Organization Financial Summary',
    module: 'Donations',
    routePattern: '/donations/summary',
    audience: 'Staff with Donations Read Access',
    overview:
      'Compares total Linked vs Unlinked Board funds against Initiative Goal Raised totals (excluding surplus Zakat already disbursed as separate cash).',
    fieldsAndValues: [
      {
        name: 'Summary Metrics',
        possibleValues: ['Total Linked & Unlinked Funds', 'Total Raised For Initiative Goals', 'Category Split (Fitra..Monthly)'],
        meaning: 'Prevents Zakat cash surpluses or excluded categories (e.g. Interest) from inflating campaign goal completion metrics.',
      },
    ],
    useCases: [
      {
        title: 'Reconcile financial board with initiative goals',
        steps: ['Filter date range and compare Linked Pool vs Goal Raised across active initiatives.'],
      },
    ],
    calculationsAndImpact: [SHARED_ZAKAT_GOAL_CALCULATION],
    tipsAndPrecautions: ['Run Recalculate Totals in Settings -> Data Health if historical imports ever drift.'],
  },

  '/donations/[donationId]': {
    id: 'donation-detail',
    title: 'Donation Record Detail & Split View',
    module: 'Donations',
    routePattern: '/donations/[donationId]',
    audience: 'Staff with Donations Access',
    overview: 'Shows full payment transactions, receipt screenshots, Donor identity link, Category & Cause Split allocations, and Audit Trail for one donation.',
    fieldsAndValues: [
      {
        name: 'Tabs',
        possibleValues: ['Summary', 'Item Split', 'Audit Trail'],
        meaning: 'Switch between core payment details, typeSplit/linkSplit breakdown, and modification history.',
      },
    ],
    useCases: [
      {
        title: 'Edit split or inspect transaction screenshot',
        steps: ['Open Item Split to inspect category amounts and linked initiatives; click Edit to adjust allocations.'],
      },
    ],
    calculationsAndImpact: ['Updates Storage filenames and synced initiative totals when links or donor IDs change.'],
    tipsAndPrecautions: ['Check Interest vs Zakat splits carefully so Zakat-ineligible initiatives are not misallocated.'],
  },

  '/donors': {
    id: 'donors',
    title: 'Donor Registry',
    module: 'Donors',
    routePattern: '/donors',
    audience: 'Staff with Donors Access',
    overview: 'Master directory of community contributors storing contact numbers, UPI IDs, bank account handles (used for automatic donation mapping), KYC/PAN flags, and profile status.',
    fieldsAndValues: [
      {
        name: 'Donor Profile Status',
        possibleValues: ['Active', 'Inactive'],
        meaning: 'Active = operational donor profile & portal enabled; Inactive = historical/paused record.',
      },
      {
        name: 'Identity & KYC Badges',
        possibleValues: ['KYC Verified / No KYC', 'PAN Logged / No PAN', 'UPI & Bank Handles'],
        meaning: 'Used by Auto-Map in Donations to match incoming UTR/UPI payments back to donor profiles.',
      },
    ],
    useCases: [
      {
        title: 'Maintain UPI/Phone handles for auto-mapping',
        steps: [
          'Search donor by name, email, or phone in the sticky-header table.',
          'Open Donor Profile -> add known UPI IDs and Bank Details so future donations map automatically.',
        ],
      },
    ],
    calculationsAndImpact: ['Note: Creating an Organization User automatically mirrors a corresponding Donor profile.'],
    tipsAndPrecautions: ['Avoid duplicate donor profiles for the same phone number so lifetime history stays unified.'],
  },

  '/donors/summary': {
    id: 'donors-summary',
    title: 'Donors Summary & Contribution Analytics',
    module: 'Donors',
    routePattern: '/donors/summary',
    audience: 'Staff with Donors Read Access',
    overview: 'Aggregates donor retention, active vs historical donor counts, and verified contribution metrics across the organization.',
    fieldsAndValues: [
      {
        name: 'Donor KPIs',
        possibleValues: ['Verified Donors', 'Operational Support', 'Historical Profiles'],
        meaning: 'Tracks total verified contributor coverage.',
      },
    ],
    useCases: [{ title: 'Review active contributor trends', steps: ['Compare total active donors against recent Verified donation counts.'] }],
    calculationsAndImpact: ['Reads donors & verified donations collections.'],
    tipsAndPrecautions: [],
  },

  '/donors/[donorId]': {
    id: 'donor-detail',
    title: 'Donor Profile, Contribution Log & Audit',
    module: 'Donors',
    routePattern: '/donors/[donorId]',
    audience: 'Staff with Donors Access',
    overview: 'Displays full donor profile, KYC/PAN info, saved UPI/Bank details, complete Contribution Log, and Audit History.',
    fieldsAndValues: [
      {
        name: 'Profile Tabs',
        possibleValues: ['Donor Details', 'Contribution Log', 'Audit History'],
        meaning: 'View/update UPI handles, view every mapped donation receipt, and inspect profile changes.',
      },
    ],
    useCases: [{ title: 'Map UPI handle or inspect lifetime receipts', steps: ['Add/edit UPI ID in Donor Details or jump to any linked Donation in Contribution Log.'] }],
    calculationsAndImpact: ['Donor name/phone updates are reflected when resolving linked records.'],
    tipsAndPrecautions: [],
  },

  '/beneficiaries': {
    id: 'beneficiaries',
    title: 'Beneficiaries Master Registry',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries',
    audience: 'Staff with Beneficiaries Access',
    overview:
      'Central vetted registry of individuals/families receiving aid. Includes Master Registry vs Repeat Beneficiaries tabs, Referral source multi-select filter, Zakat eligibility toggles, and bulk status actions.',
    fieldsAndValues: [
      {
        name: 'Registry Tabs',
        possibleValues: ['Master Registry', 'Repeat Beneficiaries'],
        meaning: 'Repeat Beneficiaries highlights families linked across multiple causes (>1 initiative) for fair distribution oversight.',
      },
      {
        name: 'Verification Status',
        possibleValues: ['Verified', 'Pending', 'Hold', 'Rejected'],
        meaning: 'Controls whether beneficiary passes KYC verification.',
      },
      {
        name: 'Zakat Eligibility (isEligibleForZakat)',
        possibleValues: ['Eligible (true)', 'Not Eligible (false)'],
        meaning: 'Required before allocating separate cash Zakat in Campaigns or Appeals.',
      },
    ],
    useCases: [
      {
        title: 'Filter by Referral Source & bulk verify',
        steps: [
          'Use the clickable Referral / Status / Date Range filters (supports mouse click, touch tap, and keyboard Enter).',
          'Check multiple rows and apply bulk Verification or Zakat Eligibility updates.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Master records are reused by Campaigns and Appeals without duplicating Aadhaar/ID proof files.',
    ],
    tipsAndPrecautions: ['Beneficiary data is internal-only in Firestore rules and never exposed publicly without redaction.'],
  },

  '/beneficiaries/create': {
    id: 'beneficiaries-create',
    title: 'Register Master Beneficiary',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/create',
    audience: 'Staff with Beneficiaries Create Permission',
    overview: 'Adds a new recipient family to the Master Beneficiary Registry with Aadhaar/ID proofs, family size, referral details, and Zakat eligibility.',
    fieldsAndValues: [
      {
        name: 'Master Beneficiary Fields',
        possibleValues: ['Full Name', 'Phone', 'Family Members Count', 'ID / Aadhaar Number', 'Referral Source', 'isEligibleForZakat'],
        meaning: 'Family size and Zakat eligibility determine Ration Kit tier matching and cash Zakat eligibility.',
      },
    ],
    useCases: [
      {
        title: 'Verify a family for Zakat & Ration aid',
        steps: ['Fill family size, referral, ID proof upload, and Zakat eligibility -> save to Master Registry before linking to a Campaign/Appeal.'],
      },
    ],
    calculationsAndImpact: ['Stores ID proof images inside Firebase Storage beneficiaries/{beneficiaryId}/.'],
    tipsAndPrecautions: ['Respect mandatory field configuration from Settings -> Beneficiary Settings.'],
  },

  '/beneficiaries/summary': {
    id: 'beneficiaries-summary',
    title: 'Beneficiary Registry Summary',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/summary',
    audience: 'Staff with Beneficiaries Read Access',
    overview: 'High-level metrics across total vetted families, Zakat-eligible count, pending verifications, and total aid recipients served.',
    fieldsAndValues: [
      {
        name: 'Summary Counters',
        possibleValues: ['Verified Beneficiaries', 'Zakat Eligible', 'Repeat Recipients'],
        meaning: 'Aggregated live from Master Registry and campaign/lead sub-collections.',
      },
    ],
    useCases: [{ title: 'Audit Zakat-eligible coverage', steps: ['Inspect Zakat eligibility vs total Master Registry distribution before Ramadan drives.'] }],
    calculationsAndImpact: ['Read-only aggregation over beneficiaries.'],
    tipsAndPrecautions: [],
  },

  '/beneficiaries/[beneficiaryId]': {
    id: 'beneficiary-detail',
    title: 'Beneficiary Profile, Assistance & Financials',
    module: 'Beneficiaries',
    routePattern: '/beneficiaries/[beneficiaryId]',
    audience: 'Staff with Beneficiaries Access',
    overview: 'Displays full beneficiary profile, KYC/ID proofs, Assistance history across every linked Campaign/Appeal, Zakat cash totals received, and Audit Trail.',
    fieldsAndValues: [
      {
        name: 'Detail Tabs',
        possibleValues: ['Core Profile', 'Assistance', 'Financials', 'Audit Trail'],
        meaning: 'Switch between personal/KYC profile, past cause links, Zakat/Kit amounts received, and edit audit history.',
      },
    ],
    useCases: [{ title: 'Review full assistance history before approving new aid', steps: ['Open Assistance & Financials tabs to verify recent rations or cash disbursements received.'] }],
    calculationsAndImpact: ['Totals sum across all linked campaign/lead beneficiary sub-collections.'],
    tipsAndPrecautions: [],
  },

  '/users': {
    id: 'users',
    title: 'Organization User Management',
    module: 'User Management',
    routePattern: '/users',
    audience: 'Super Admin or Admin with User Creation / Management Access',
    overview: 'Manages staff, Admin, Super Admin, and linked Portal profiles across Management, Audit, and Duplicate Identity Resolution tabs.',
    fieldsAndValues: [
      {
        name: 'Tabs',
        possibleValues: ['Management', 'Audit', 'Duplicates'],
        meaning: 'Manage active/inactive members, review user access logs, or merge duplicate profile records.',
      },
      {
        name: 'Access Role Badges',
        possibleValues: ['Super Admin', 'Admin', 'User', 'Donor', 'Beneficiary'],
        meaning: 'Super Admin has full unrestricted clearance; Admin has full core module access with optional User Creation & System Settings toggles.',
      },
    ],
    useCases: [
      {
        title: 'Audit or promote a team member',
        steps: ['Click any member row to open /users/[userId] -> adjust Role, User Creation access, or granular submodule permissions.'],
      },
    ],
    calculationsAndImpact: ['Role & permission flags immediately enforce UI guards and Firestore Security Rules.'],
    tipsAndPrecautions: ['Inactive status immediately blocks sign-in across active sessions.'],
  },

  '/users/create': {
    id: 'users-create',
    title: 'Create Organization User',
    module: 'User Management',
    routePattern: '/users/create',
    audience: 'Super Admin or Admin with User Creation Enabled',
    overview: 'Creates a Firebase Auth + Firestore user profile with custom Login ID, Role (`Super Admin`, `Admin`, `User`), optional User Creation & Settings popup for Admin role, granular permissions, and mirrored Donor profile.',
    fieldsAndValues: [
      {
        name: 'Access Role (role)',
        possibleValues: ['Super Admin (Superuser)', 'Admin (Core Modules + Optional User Creation)', 'User (Standard)', 'Donor (Portal Only)', 'Beneficiary (Portal Only)'],
        meaning: 'Selecting Admin opens a popup checkbox to grant/deny optional User Creation and System Settings access.',
      },
      {
        name: 'Organization Group (organizationGroup)',
        possibleValues: ['founder', 'co-founder', 'finance', 'member'],
        meaning: 'Controls Organization Members public listing & institutional grouping.',
      },
    ],
    useCases: [
      {
        title: 'Onboard a Finance Admin without User Creation powers',
        steps: [
          'Fill name, email, 10-digit phone, Login ID, and Organization Title.',
          'Select Access Role = Admin -> uncheck User Creation in the popup if desired.',
          'Save to create user credentials, user_lookups index, and mirrored donor profile.',
        ],
      },
    ],
    calculationsAndImpact: ['Writes users/{uid}, user_lookups/{loginId|phone}, and auto-mirrors a donor document in donors.'],
    tipsAndPrecautions: ['Follow password & mandatory field settings configured in Settings -> User Settings.'],
  },

  '/users/[userId]': {
    id: 'user-detail',
    title: 'User Profile, Role & Granular Permissions',
    module: 'User Management',
    routePattern: '/users/[userId]',
    audience: 'Super Admin or User Manager',
    overview:
      'Manages Organization User details, Donor Profile link, and Beneficiary Profile link. Includes expandable/collapsible Permissions sub-modules (with scrollable matrix) and Admin optional User Creation popup.',
    fieldsAndValues: [
      {
        name: 'Top-Level Profile Modes',
        possibleValues: ['Organization User', 'Donor Profile', 'Beneficiary Profile'],
        meaning: 'Inspect or manage multi-role identity links for the same person.',
      },
      {
        name: 'Sub-Tabs',
        possibleValues: ['Profile', 'Organization', 'Permissions'],
        meaning: 'Edit KYC/status, adjust Access Role / Group / Optional Admin User Creation, or toggle per-module & sub-module CRUD checkboxes.',
      },
      {
        name: 'Permission Actions',
        possibleValues: ['Create', 'Read', 'Update', 'Delete'],
        meaning: 'Parent modules (e.g., Campaigns, Leads, Settings) expand/collapse to configure fine-grained sub-modules cleanly.',
      },
    ],
    useCases: [
      {
        title: 'Grant read-only Campaign Donations access to a Volunteer',
        steps: [
          'Switch to Organization User -> Permissions tab.',
          'Click the Campaigns parent row chevron to expand Summary, Ration Details, Beneficiary List, and Donations.',
          'Toggle only the specific sub-module checkboxes needed and save.',
        ],
      },
    ],
    calculationsAndImpact: ['Updates Firestore users/{userId}; active session monitors reload permissions automatically.'],
    tipsAndPrecautions: ['Remember Admin automatically covers all core modules unless downgraded to Standard User.'],
  },

  '/settings': {
    id: 'settings-hub',
    title: 'System Settings Hub',
    module: 'Settings',
    routePattern: '/settings',
    audience: 'Super Admin or Staff with Settings Access',
    overview: 'Central configuration portal controlling branding, themes, mandatory fields, verification rules, payment QR/UPI gateways, notifications, Data Health repair tools, and Cloud Usage.',
    fieldsAndValues: [
      {
        name: 'Settings Modules',
        possibleValues: ['App Settings', 'Organization Members', 'Info Pages', 'Guidance Settings', 'Display & UI', 'Campaign / Lead / Donation / Beneficiary / Donor / User Settings', 'Resource Config', 'Notifications', 'Data Health', 'System Diagnostics', 'Cloud Usage'],
        meaning: 'Each tab governs one domain inside Firestore settings/* documents.',
      },
    ],
    useCases: [
      {
        title: 'Configure Verification or Payment QR',
        steps: ['Use the top Settings navigation grid to jump to Campaign/Lead Settings or Payment Gateways.'],
      },
    ],
    calculationsAndImpact: ['Changes immediately propagate to public views, create forms, and verification checks via live Firestore listeners.'],
    tipsAndPrecautions: ['Always review Data Health & System Logs before running bulk maintenance utilities.'],
  },

  '/settings/data-health': {
    id: 'settings-data-health',
    title: 'Data Health Scanner, Repair & Storage Migration',
    module: 'Settings',
    routePattern: '/settings/data-health',
    audience: 'Super Admin / System Maintainer',
    overview:
      'Runs full-database diagnostics across Donations, Campaigns, Leads, Beneficiaries, Donors, and Settings; auto-fixes missing fields, normalizes legacy "Archived"/"Closed" statuses to "Completed", migrates Case IDs (DDMMYYYYXX), deduplicates legacy cover images into shared backgrounds/{Purpose}/, and recalculates all initiative totals.',
    fieldsAndValues: [
      {
        name: 'Utility Actions',
        possibleValues: ['Run Health Scan', 'Fix Selected Issues', 'Migrate Case IDs (DDMMYYYYXX)', 'Migrate Storage Folders (Case ID)', 'Init Default Passwords', 'Recalculate Totals'],
        meaning: 'Performs server-side Admin SDK maintenance cleanly with batch commits and path revalidation.',
      },
      {
        name: 'Issue Severities',
        possibleValues: ['critical', 'warning', 'info'],
        meaning: 'Categorizes severity of missing fields, legacy status names ("Archived" -> "Completed"), legacy cover image paths, or calculation drift.',
      },
    ],
    useCases: [
      {
        title: 'Deduplicate & migrate legacy cover images to shared Purpose folders',
        steps: [
          'Click Run Health Scan (to review individual records) OR Migrate Storage Folders (Case ID).',
          'Auto-Fix hashes legacy cover PNGs (SHA-256), consolidates duplicates into backgrounds/{Purpose}/, indexes purpose_backgrounds, and deletes redundant copies.',
        ],
      },
    ],
    calculationsAndImpact: [
      'Recalculate Totals aligns all collectedAmount and zakatAllocatedAmount values using computeInitiativeCollectedBreakdown + Zakat Surplus deduction.',
    ],
    tipsAndPrecautions: ['Check severity filters before bulk fixing; only auto-fixable issues are applied by Fix Selected.'],
  },

  '/settings/usage': {
    id: 'settings-usage',
    title: 'Cloud Usage & Billing Monitor',
    module: 'Settings',
    routePattern: '/settings/usage',
    audience: 'Admin & Super Admin',
    overview:
      'Tracks estimated Firestore reads/writes, Firebase Storage file footprint, hosting egress bandwidth, tier cost breakdowns, and daily/monthly Spark vs Blaze quota utilization.',
    fieldsAndValues: [
      {
        name: 'Monitor Tabs',
        possibleValues: ['Storage & Database', 'Billing Breakdown', 'Quota Limits'],
        meaning: 'Inspects collection storage distribution, itemized tier billing projections, and daily/monthly free-tier quota headroom.',
      },
    ],
    useCases: [
      {
        title: 'Check free-tier storage & Firestore read headroom',
        steps: [
          'Review top tier KPI cards for Firestore, Cloud Storage (5 GB limit), and Egress (10 GB/month).',
          'Switch across Storage & Database, Billing Breakdown, and Quota Limits tabs to inspect usage thresholds.',
        ],
      },
    ],
    calculationsAndImpact: ['Read-only infrastructure telemetry aggregated via Admin SDK collection counts and storage estimates.'],
    tipsAndPrecautions: ['Use shared backgrounds/{Purpose}/ uploads and Data Health deduplication to minimize Storage growth.'],
  },

  '/donor-portal': {
    id: 'donor-portal',
    title: 'Donor Portal Dashboard',
    module: 'Donor Portal',
    routePattern: '/donor-portal',
    audience: 'Signed-In Donors (and Multi-Role Staff)',
    overview: 'Self-service hub for contributors to track lifetime donations, download verified receipts, view active/completed causes, and maintain KYC/UPI handles.',
    fieldsAndValues: [
      {
        name: 'Portal Sections',
        possibleValues: ['Dashboard', 'My Contributions', 'Causes', 'Profile & KYC', 'Security'],
        meaning: 'Provides private read access scoped strictly to your Donor profile and contribution records.',
      },
    ],
    useCases: [
      {
        title: 'Download an official verified receipt',
        steps: ['Open My Contributions (/donor-portal/donations) -> select any Verified donation -> print or save Receipt.'],
      },
    ],
    calculationsAndImpact: ['Totals reflect donations mapped to your donorId and verified by organization finance staff.'],
    tipsAndPrecautions: ['Pending donations remain visible while finance reconciles bank/UPI proof.'],
  },

  '/beneficiary-portal': {
    id: 'beneficiary-portal',
    title: 'Beneficiary Portal Dashboard',
    module: 'Beneficiary Portal',
    routePattern: '/beneficiary-portal',
    audience: 'Signed-In Beneficiaries',
    overview: 'Self-service portal allowing aid recipients to monitor linked assistance requests, Zakat/Ration aid delivery status (Pending vs Given), and personal KYC verification.',
    fieldsAndValues: [
      {
        name: 'Assistance Delivery Status',
        possibleValues: ['Pending', 'Given'],
        meaning: 'Shows whether scheduled Ration Kit or financial aid has been marked as distributed.',
      },
    ],
    useCases: [
      {
        title: 'Track help status & update account security',
        steps: ['Check Dashboard for active assistance links; use Profile & Settings to verify contact info or update password.'],
      },
    ],
    calculationsAndImpact: ['Strictly isolated in Firestore rules to your authenticated beneficiary UID.'],
    tipsAndPrecautions: ['Contact organization support if your Aadhaar/KYC status shows Hold or Pending.'],
  },

  '/registry-index': {
    id: 'registry-index',
    title: 'Site Map & Operational User Guides (Doc Mode)',
    module: 'Documentation',
    routePattern: '/registry-index',
    audience: 'Signed-In Organization Users',
    overview: 'Interactive directory of all 93 pages, System Info & Data Maps, and Operational User Guides with collapsible sections, Expand/Collapse All, and full Markdown Doc Mode reader.',
    fieldsAndValues: [
      {
        name: 'View Modes',
        possibleValues: ['Doc Mode (Formatted)', 'Raw Markdown'],
        meaning: 'Reads live documentation files from docs/ via readRegistryDocAction with Prev/Next navigation.',
      },
    ],
    useCases: [
      {
        title: 'Read technical architecture or system manuals',
        steps: ['Expand System Info & Data Maps or Operational User Guides -> click any guide pill to open Doc Mode.'],
      },
    ],
    calculationsAndImpact: ['Read-only documentation viewer traced cleanly into standalone builds via next.config.js.'],
    tipsAndPrecautions: [],
  },

  '/extractor': {
    id: 'extractor',
    title: 'AI Document Extractor (Genkit OCR)',
    module: 'AI Tools',
    routePattern: '/extractor',
    audience: 'Staff with AI Extractor Access',
    overview: 'Extracts structured fields from payment screenshots, identity documents, medical bills, clinical reports, and academic transcripts using Gemini/Genkit AI flows.',
    fieldsAndValues: [
      {
        name: 'Extraction Modes',
        possibleValues: ['General OCR', 'Identity Auth', 'Financials', 'Clinical Data', 'Academic', 'Custom Logic'],
        meaning: 'Selects specialized prompt schema for the document category.',
      },
    ],
    useCases: [
      {
        title: 'Extract UTR & Amount from a payment receipt',
        steps: ['Select Financials tab -> upload UPI/bank screenshot -> review extracted fields before entry.'],
      },
    ],
    calculationsAndImpact: ['Runs Genkit extraction flows on uploaded preview without writing database records directly unless submitted.'],
    tipsAndPrecautions: ['Always verify extracted amounts and dates visually against the uploaded screenshot.'],
  },

  '/messages': {
    id: 'messages',
    title: 'Messaging & Notification Dispatch',
    module: 'Messaging',
    routePattern: '/messages',
    audience: 'Staff with Messaging Access / Admin / Super Admin',
    overview: 'Sends structured updates & notifications for donations, appeals, campaigns, and verification approvals across WhatsApp/Telegram/In-App channels and inspects delivery logs.',
    fieldsAndValues: [
      {
        name: 'Message Templates & Logs',
        possibleValues: ['lead_created', 'campaign_created', 'donation_verified', 'verification_required', 'Template Config'],
        meaning: 'Uses customizable templates configured at /messages/templateconfig.',
      },
    ],
    useCases: [
      {
        title: 'Inspect or customize outgoing message copy',
        steps: ['Review recent message_logs status or open /messages/templateconfig to update placeholder templates.'],
      },
    ],
    calculationsAndImpact: ['Logs dispatch history cleanly to message_logs collection.'],
    tipsAndPrecautions: [],
  },

  '/story-creator': {
    id: 'story-creator',
    title: 'Impact Story & Visual Update Creator',
    module: 'Communications',
    routePattern: '/story-creator',
    audience: 'Staff with Communications / Content Access',
    overview: 'Drafts and formats visual success stories across Medical and Education impact areas for community sharing.',
    fieldsAndValues: [
      {
        name: 'Story Categories',
        possibleValues: ['medical', 'education'],
        meaning: 'Tailors story prompts and visual layout framing by cause category.',
      },
    ],
    useCases: [{ title: 'Create a post-assistance impact update', steps: ['Choose Medical or Education tab -> fill patient/student outcome milestones while preserving privacy.'] }],
    calculationsAndImpact: ['Produces structured content drafts without exposing private Aadhaar/KYC numbers.'],
    tipsAndPrecautions: ['Never include private phone numbers or unmasked identity proofs in public story cards.'],
  },
};

const SETTINGS_SUB_HELP: Record<string, { title: string; overview: string; fields: PageHelpFieldSpec[]; useCases: PageHelpUseCase[]; impact: string[] }> = {
  app: {
    title: 'Settings: App Branding & Maintenance',
    overview: 'Configures Organization Name, custom Logo URL (flipped every 3s across headers/receipts), Mission Hero text, and Under Construction banner/maintenance settings.',
    fields: [
      { name: 'Branding & Hero Settings', possibleValues: ['Organization Name', 'Logo Upload + Dimensions', 'Hero Title & Description', 'Under Construction Flag'], meaning: 'Saved in settings/branding and reflected immediately across Public Home, Header, Footer, and Receipts.' },
    ],
    useCases: [{ title: 'Update logo or maintenance banner', steps: ['Upload square/landscape logo -> adjust logoWidth/logoHeight -> Save Branding Settings.'] }],
    impact: ['Updates settings/branding in Firestore and Storage /settings/logo.'],
  },
  members: {
    title: 'Settings: Organization Members Directory',
    overview: 'Controls Board, Founder, Co-Founder, Finance Team, and Member visibility on the public /info/members directory.',
    fields: [{ name: 'Member Directory Flags', possibleValues: ['Founders', 'Co-Founders', 'Finance Team', 'Members'], meaning: 'Groups active team profiles for institutional transparency.' }],
    useCases: [{ title: 'Publish team roster cleanly', steps: ['Toggle visibility rules and verify member titles from User Management.'] }],
    impact: ['Syncs public /info/members directory visibility.'],
  },
  info: {
    title: 'Settings: Public Info Pages Editor',
    overview: 'Maintains organization About Us, Guiding Principles, Zakat/Sadaqah/Fidiya educational definitions, and public transparency statements.',
    fields: [{ name: 'Info Documents', possibleValues: ['settings/info', 'settings/guidingPrinciples', 'settings/donationInfo'], meaning: 'Powers /info/* public pages cleanly.' }],
    useCases: [{ title: 'Update charity definitions', steps: ['Edit donation descriptions (Zakat, Sadaqah, Interest rules) and save to publish live.'] }],
    impact: ['Updates public-readable settings/* info docs.'],
  },
  guidance: {
    title: 'Settings: Hospital & NGO Guidance Directory',
    overview: 'Manages trusted partner hospitals, educational trusts, and external aid desks displayed on public /guidance and /info/guidance.',
    fields: [{ name: 'Directory Entries', possibleValues: ['Medical Centers', 'Educational Trusts', 'Relief Agencies'], meaning: 'Helps applicants connect with specialized partner institutions.' }],
    useCases: [{ title: 'Add a partner hospital desk', steps: ['Enter institution name, specialty, phone, and address -> save to guidance settings.'] }],
    impact: ['Updates settings/guidance in Firestore.'],
  },
  viewport: {
    title: 'Settings: Display, Theme & UI Controls',
    overview: 'Selects global color themes (bms3-a, bms3, steel-blue, green-warm, ocean-blue, midnight-dark, midnight-ramadan, etc.), font pairings, and public component toggles.',
    fields: [{ name: 'Theme & Font Presets', possibleValues: ['Light Themes (bms3-a..lavender-mint)', 'Dark Themes (midnight-dark, midnight-ramadan, midnight-emerald)'], meaning: 'Sets CSS custom properties for background, card, primary, and table headers.' }],
    useCases: [{ title: 'Switch active organization theme', steps: ['Preview theme swatches and save default theme/font preset.'] }],
    impact: ['Updates global theme variables across all workspaces.'],
  },
  campaign: {
    title: 'Settings: Campaign Rules & Verification Mode',
    overview: 'Configures mandatory form fields for Campaigns and selects approval workflow mode (Mandatory / Optional / Disabled).',
    fields: [
      { name: 'verificationMode', possibleValues: ['Mandatory', 'Optional', 'Disabled'], meaning: 'Mandatory routes edits through /verifications; Optional lets staff bypass verification for Active/Completed campaigns; Disabled saves directly.' },
    ],
    useCases: [{ title: 'Require approval on new campaigns', steps: ['Set verificationMode = Mandatory and toggle mandatory fields -> Save.'] }],
    impact: ['Controls create/summary save paths in campaigns and pending_verifications.'],
  },
  lead: {
    title: 'Settings: Lead / Appeal Rules & Verification Mode',
    overview: 'Configures mandatory Appeal fields (Purpose, Disease, Seriousness, Dates, etc.), Verification Mode, and Lead visibility defaults.',
    fields: [
      { name: 'verificationMode', possibleValues: ['Mandatory', 'Optional', 'Disabled'], meaning: 'Governs maker-checker verification on Appeal edits; Active/Completed appeals become Optional when not Disabled.' },
    ],
    useCases: [{ title: 'Enforce medical proof or verification mode', steps: ['Toggle required fields in settings/lead_config and save.'] }],
    impact: ['Enforced immediately on /leads-members/create and /leads-members/[leadId]/summary.'],
  },
  donation: {
    title: 'Settings: Donation Payment & Receipt Rules',
    overview: 'Configures allowed payment methods, mandatory transaction/screenshot fields, and verification requirements for incoming donations.',
    fields: [{ name: 'Donation Modes & Rules', possibleValues: ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Mandatory Proof Flags'], meaning: 'Customizes donation form validation across public & internal forms.' }],
    useCases: [{ title: 'Require UTR screenshot on UPI transfers', steps: ['Enable mandatory screenshot proof and save donation config.'] }],
    impact: ['Updates DonationForm & public /donate validations.'],
  },
  beneficiary: {
    title: 'Settings: Beneficiary KYC & Portal Rules',
    overview: 'Configures mandatory identity fields, Zakat eligibility verification guidelines, and Beneficiary Self-Service Portal visibility.',
    fields: [{ name: 'Beneficiary Portal & Mandatory Flags', possibleValues: ['isBeneficiaryLoginEnabled', 'Mandatory Aadhaar/Phone/Address'], meaning: 'Enables/disables /beneficiary-portal access and Master Registry checks.' }],
    useCases: [{ title: 'Toggle Beneficiary Portal maintenance', steps: ['Switch portal login flag cleanly without altering existing Master Beneficiary data.'] }],
    impact: ['Controls /portal-login Beneficiary tab and /beneficiaries/create validation.'],
  },
  donor: {
    title: 'Settings: Donor KYC & Portal Controls',
    overview: 'Configures mandatory Donor fields (Phone, PAN/KYC rules) and toggles Donor Self-Service Portal login.',
    fields: [{ name: 'Donor Portal Flags', possibleValues: ['isDonorLoginEnabled', 'Mandatory PAN/Phone Checks'], meaning: 'Governs /donor-portal availability and donor form rules.' }],
    useCases: [{ title: 'Enable KYC or PAN tracking', steps: ['Toggle donor config flags and save settings/donor_config.'] }],
    impact: ['Updates /donors, /portal-login Donor tab, and public receipt display.'],
  },
  user: {
    title: 'Settings: User Creation & Password Policy',
    overview: 'Configures Login ID rules, minimum password complexity, default role assignments, and session security controls.',
    fields: [{ name: 'User Security Policies', possibleValues: ['Password Rules', 'Default Group/Status', 'Session Limits'], meaning: 'Applied when creating or editing staff accounts.' }],
    useCases: [{ title: 'Harden staff login defaults', steps: ['Review password and login ID rules and update settings/user_config.'] }],
    impact: ['Enforced during user registration and credential resets.'],
  },
  resources: {
    title: 'Settings: Resource & Fundraising Config',
    overview: 'Manages internal infrastructure fundraising settings and downloadable/organizational resource definitions.',
    fields: [{ name: 'Resource Settings', possibleValues: ['Fundraising Thresholds', 'Internal Project Settings'], meaning: 'Supports operational resource tracking and internal campaigns.' }],
    useCases: [{ title: 'Adjust internal fundraising parameters', steps: ['Edit active target rules and save settings/resources.'] }],
    impact: ['Updates internal_fundraising and settings/resources.'],
  },
  notifications: {
    title: 'Settings: Notification Groups & Channels',
    overview: 'Configures notification recipient groups (Founders, Verifiers, Finance Team) for automated WhatsApp, Telegram, Email, and In-App alerts.',
    fields: [{ name: 'Notification Groups', possibleValues: ['Group Members', 'Alert Event Triggers'], meaning: 'Routes operational events like new Appeals or Donations to active staff.' }],
    useCases: [{ title: 'Assign Finance team to donation alerts', steps: ['Edit Notification Group -> check member users -> save group mapping.'] }],
    impact: ['Updates notification_groups and settings/notifications.'],
  },
  logs: {
    title: 'Settings: System Diagnostics & Activity Logs',
    overview: 'Inspects recent audit_logs, activity traces, Firebase Admin SDK health, and system diagnostics.',
    fields: [{ name: 'Log Streams', possibleValues: ['Audit Logs', 'Activity Logs', 'System Diagnostics'], meaning: 'Helps trace errors, rule denials, or financial updates.' }],
    useCases: [{ title: 'Investigate a recent record change or error', steps: ['Filter logs by module or user to verify exact timestamps and payloads.'] }],
    impact: ['Read-only telemetry viewer over audit_logs and diagnostic checks.'],
  },
  migration: {
    title: 'Settings: Schema & Legacy Data Migration',
    overview: 'Provides administrative utilities to migrate legacy schema structures cleanly to current 2026 formats.',
    fields: [{ name: 'Migration Utilities', possibleValues: ['Batch Normalizers', 'Schema Upgrades'], meaning: 'Used during version upgrades with Data Health verification.' }],
    useCases: [{ title: 'Upgrade legacy records safely', steps: ['Run Data Health Scan first, then execute targeted migrations as needed.'] }],
    impact: ['Modifies targeted Firestore documents cleanly via Admin SDK.'],
  },
  'payment-gateways': {
    title: 'Settings: Payment Gateways, UPI & Bank Account',
    overview: 'Configures official Organization UPI ID, Bank Name/Account/IFSC, and scannable QR code image stored under /settings/payment_qr.',
    fields: [{ name: 'Payment Details', possibleValues: ['UPI ID', 'Bank Name & Account No.', 'IFSC', 'Payment QR Image'], meaning: 'Rendered publicly on /donate and donor receipts.' }],
    useCases: [{ title: 'Update official UPI QR code', steps: ['Upload crisp QR code image -> verify UPI ID & IFSC -> Save Payment Settings.'] }],
    impact: ['Updates settings/payment and Storage /settings/payment_qr.'],
  },
};

/**
 * Resolves a rich PageHelpEntry for any non-public pathname (returning null for public pages).
 */
export function resolvePageHelp(pathname?: string | null): PageHelpEntry | null {
  if (!pathname || isPublicRoute(pathname)) return null;
  const clean = pathname.replace(/\/+$/, '') || '/';
  const defaultDocPath = `docs/user-guides/${normalizeRouteKey(clean)}.md`;

  const commonDocs = [
    { label: 'Page Mapping & Business Logic', path: 'docs/system_manual/09-page-mapping-and-logic.md' },
    { label: 'Database Schema', path: 'docs/system_manual/08-database-schema.md' },
    { label: 'Storage & File Management', path: 'docs/system_manual/07-storage-and-file-management.md' },
    { label: 'Technical Standards', path: 'docs/system_manual/13-technical-standards-and-patterns.md' },
  ];

  // Exact match first
  if (PAGE_HELP_MAP[clean]) {
    return {
      ...PAGE_HELP_MAP[clean],
      docPath: defaultDocPath,
      relatedDocs: commonDocs,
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
        audience: 'Super Admin / Staff with Settings Access',
        overview: subSpec.overview,
        docPath: defaultDocPath,
        relatedDocs: commonDocs,
        fieldsAndValues: subSpec.fields,
        useCases: subSpec.useCases,
        calculationsAndImpact: subSpec.impact,
        tipsAndPrecautions: ['Switch Settings tabs at the top to configure adjacent modules cleanly.'],
      };
    }
    return {
      ...PAGE_HELP_MAP['/settings'],
      routePattern: clean,
      docPath: defaultDocPath,
      relatedDocs: commonDocs,
    };
  }

  // Dynamic routes pattern matching
  if (/^\/campaign-members\/[^/]+\/donations\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/summary'],
      id: 'campaign-donations-summary',
      title: 'Campaign Donations Summary',
      module: 'Campaigns',
      routePattern: '/campaign-members/[campaignId]/donations/summary',
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations-summary.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      id: 'campaign-donation-detail',
      title: 'Campaign Donation Record Detail',
      module: 'Campaigns',
      routePattern: '/campaign-members/[campaignId]/donations/[donationId]',
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations-[donationId].md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+\/donations$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/donations'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-donations.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+\/beneficiaries$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/beneficiaries'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-beneficiaries.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/summary'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-summary.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+\/audit$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]/audit'],
      docPath: 'docs/user-guides/campaign-members-[campaignId]-audit.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/campaign-members\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/campaign-members/[campaignId]'],
      docPath: 'docs/user-guides/campaign-members-[campaignId].md',
      relatedDocs: commonDocs,
    };
  }

  if (/^\/leads-members\/[^/]+\/donations\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/summary'],
      id: 'lead-donations-summary',
      title: 'Appeal Donations Summary',
      module: 'Leads / Appeals',
      routePattern: '/leads-members/[leadId]/donations/summary',
      docPath: 'docs/user-guides/leads-members-[leadId]-donations-summary.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      id: 'lead-donation-detail',
      title: 'Appeal Donation Record Detail',
      module: 'Leads / Appeals',
      routePattern: '/leads-members/[leadId]/donations/[donationId]',
      docPath: 'docs/user-guides/leads-members-[leadId]-donations-[donationId].md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+\/donations$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/donations'],
      docPath: 'docs/user-guides/leads-members-[leadId]-donations.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+\/beneficiaries$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/beneficiaries'],
      docPath: 'docs/user-guides/leads-members-[leadId]-beneficiaries.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+\/summary$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/summary'],
      docPath: 'docs/user-guides/leads-members-[leadId]-summary.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+\/audit$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]/audit'],
      docPath: 'docs/user-guides/leads-members-[leadId]-audit.md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/leads-members\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/leads-members/[leadId]'],
      docPath: 'docs/user-guides/leads-members-[leadId].md',
      relatedDocs: commonDocs,
    };
  }

  if (/^\/donations\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donations/[donationId]'],
      docPath: 'docs/user-guides/donations-[donationId].md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/donors\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/donors/[donorId]'],
      docPath: 'docs/user-guides/donors-[donorId].md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/beneficiaries\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/beneficiaries/[beneficiaryId]'],
      docPath: 'docs/user-guides/beneficiaries-[beneficiaryId].md',
      relatedDocs: commonDocs,
    };
  }
  if (/^\/users\/[^/]+$/.test(clean)) {
    return {
      ...PAGE_HELP_MAP['/users/[userId]'],
      docPath: 'docs/user-guides/users-[userId].md',
      relatedDocs: commonDocs,
    };
  }

  if (clean.startsWith('/donor-portal')) {
    return {
      ...PAGE_HELP_MAP['/donor-portal'],
      id: `donor-portal-${normalizeRouteKey(clean)}`,
      routePattern: clean,
      docPath: defaultDocPath,
      relatedDocs: commonDocs,
    };
  }
  if (clean.startsWith('/beneficiary-portal')) {
    return {
      ...PAGE_HELP_MAP['/beneficiary-portal'],
      id: `beneficiary-portal-${normalizeRouteKey(clean)}`,
      routePattern: clean,
      docPath: defaultDocPath,
      relatedDocs: commonDocs,
    };
  }
  if (clean.startsWith('/messages')) {
    return {
      ...PAGE_HELP_MAP['/messages'],
      routePattern: clean,
      docPath: defaultDocPath,
      relatedDocs: commonDocs,
    };
  }

  // Diagnostics / Env-check / Seed / fallback non-public route
  return {
    id: normalizeRouteKey(clean),
    title: `Page Guide: ${clean}`,
    module: 'Application Module',
    routePattern: clean,
    audience: 'Signed-In Organization User',
    overview:
      'Operational application page protected by authentication and role permissions. Check the Field Values and Technical User Guide tab for route-specific controls and Firestore mappings.',
    docPath: defaultDocPath,
    relatedDocs: commonDocs,
    fieldsAndValues: [SHARED_INITIATIVE_STATUS_FIELD, SHARED_PUBLIC_VISIBILITY_FIELD, SHARED_DONATION_TYPES_FIELD],
    useCases: [
      {
        title: 'Inspect available page documentation',
        steps: ['Switch to the Full User Guide (.md) tab or search keywords above to inspect technical details for this route.'],
      },
    ],
    calculationsAndImpact: ['Reads/writes enforce active user role and module CRUD flags in both UI and Firestore Rules.'],
    tipsAndPrecautions: ['Visit /registry-index for the complete interactive documentation map.'],
  };
}
