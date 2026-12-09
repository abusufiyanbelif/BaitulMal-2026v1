/**
 * Default Registry Asset Mapping
 * Maps purposes, categories, and subcategories to high-fidelity photographic background images.
 */

export interface DefaultAsset {
    id: string;
    url: string;
    label: string;
    purpose: string;
    subcategory?: string;
    keywords?: string[];
}

export interface PurposeBackgroundRecord {
    id: string;
    url: string;
    label?: string;
    purpose: string;
    category?: string;
}

export const defaultRegistryAssets: DefaultAsset[] = [
    // =========================================================================
    // MEDICAL (Operations, Critical Diseases, Medication & Hospital Billing)
    // =========================================================================
    {
        id: 'medical_hospital_billing',
        url: '/defaults/images/Medical/hospital_billing_desk.png',
        label: 'Hospital Billing & Medical Invoices',
        purpose: 'Medical',
        subcategory: 'Hospital Bill',
        keywords: ['bill', 'billing', 'invoice', 'receipt', 'discharge', 'doctor fee', 'doctor fees', 'claim', 'settlement']
    },
    {
        id: 'medical_pharmacy_medicines',
        url: '/defaults/images/Medical/pharmacy_prescription_medicines.png',
        label: 'Pharmacy & Prescription Medicines',
        purpose: 'Medical',
        subcategory: 'Medication',
        keywords: ['medicine', 'medicines', 'medication', 'pharmacy', 'prescription', 'tablet', 'tablets', 'syrup', 'insulin', 'drug']
    },
    {
        id: 'medical_medicine_diagnostic',
        url: '/defaults/images/Medical/medicine_diagnostic_aid.png',
        label: 'Diagnostics, Lab Tests & Chronic Care',
        purpose: 'Medical',
        subcategory: 'Doctor Fees',
        keywords: ['diagnostic', 'report', 'mri', 'scan', 'xray', 'blood', 'diabetes', 'thyroid', 'lab', 'checkup']
    },
    {
        id: 'medical_kid_operation',
        url: '/defaults/images/Medical/kid_operation.png',
        label: 'Pediatric / Child Operation',
        purpose: 'Medical',
        subcategory: 'Surgery',
        keywords: ['kid', 'child', 'pediatric', 'baby', 'infant', 'neonatal']
    },
    {
        id: 'medical_heart_operation',
        url: '/defaults/images/Medical/heart_operation.png',
        label: 'Heart & Cardiac Operation',
        purpose: 'Medical',
        subcategory: 'Surgery',
        keywords: ['heart', 'cardiac', 'bypass', 'stent', 'angioplasty', 'valve']
    },
    {
        id: 'medical_eye_cataract',
        url: '/defaults/images/Medical/eye_cataract_operation.png',
        label: 'Eye & Cataract Operation',
        purpose: 'Medical',
        subcategory: 'Surgery',
        keywords: ['eye', 'cataract', 'vision', 'retina', 'cornea', 'ophthalmology']
    },
    {
        id: 'medical_kidney_dialysis',
        url: '/defaults/images/Medical/kidney_dialysis_treatment.png',
        label: 'Kidney & Dialysis Treatment',
        purpose: 'Medical',
        subcategory: 'Hospital Bill',
        keywords: ['kidney', 'dialysis', 'renal', 'transplant', 'nephrology']
    },
    {
        id: 'medical_cancer_critical',
        url: '/defaults/images/Medical/cancer_critical_treatment.png',
        label: 'Cancer & Critical Treatment',
        purpose: 'Medical',
        subcategory: 'Hospital Bill',
        keywords: ['cancer', 'chemo', 'chemotherapy', 'tumor', 'oncology', 'radiation']
    },
    {
        id: 'medical_orthopedic_neuro',
        url: '/defaults/images/Medical/orthopedic_neuro_operation.png',
        label: 'Orthopedic / Brain & Neuro Surgery',
        purpose: 'Medical',
        subcategory: 'Surgery',
        keywords: ['brain', 'neuro', 'orthopedic', 'bone', 'fracture', 'spine', 'rod', 'implant']
    },
    {
        id: 'medical_icu_emergency',
        url: '/defaults/images/Medical/icu_emergency_care.png',
        label: 'ICU & Emergency Hospital Care',
        purpose: 'Medical',
        subcategory: 'Hospital Bill',
        keywords: ['icu', 'emergency', 'ventilator', 'oxygen', 'trauma', 'critical']
    },
    {
        id: 'medical_surgery',
        url: '/defaults/images/medical_surgery.png',
        label: 'Surgical & General Hospital Care',
        purpose: 'Medical',
        subcategory: 'Surgery',
        keywords: ['surgery', 'operation', 'hospital', 'treatment', 'ward']
    },

    // =========================================================================
    // EDUCATION (School, Books/Uniforms, Fee Billing & Higher Study)
    // =========================================================================
    {
        id: 'education_fee_billing',
        url: '/defaults/images/Education/education_fee_billing.png',
        label: 'Tuition, Exam & Hostel Fee Billing',
        purpose: 'Education',
        subcategory: 'School Fees',
        keywords: ['fee', 'fees', 'bill', 'billing', 'invoice', 'receipt', 'tuition', 'exam', 'hostel', 'admission']
    },
    {
        id: 'education_school_books',
        url: '/defaults/images/Education/school_books_uniforms.png',
        label: 'School Children, Books & Uniforms',
        purpose: 'Education',
        subcategory: 'Books & Uniforms',
        keywords: ['school', 'book', 'books', 'uniform', 'uniforms', 'educational materials', 'bag', 'stationery']
    },
    {
        id: 'education_college_study',
        url: '/defaults/images/Education/college_scholarship_study.png',
        label: 'College, Medical & Engineering Study',
        purpose: 'Education',
        subcategory: 'College Fees',
        keywords: ['college', 'university', 'mbbs', 'engineering', 'b.pharm', 'd.pharm', 'degree', 'scholarship', 'library']
    },
    {
        id: 'education_higher',
        url: '/defaults/images/education_higher.png',
        label: 'Higher Education & Libraries',
        purpose: 'Education',
        subcategory: 'University'
    },

    // =========================================================================
    // RELIEF & RATION (Ration Kits, Disaster Shelter & Utility/Rent Billing)
    // =========================================================================
    {
        id: 'relief_ration',
        url: '/defaults/images/relief_ration.png',
        label: 'Food Kits & Ration Aid',
        purpose: 'Relief',
        subcategory: 'Ration Kit',
        keywords: ['ration', 'food', 'kit', 'grocery', 'grain', 'disaster', 'shelter']
    },
    {
        id: 'ration_campaign',
        url: '/defaults/images/relief_ration.png',
        label: 'Ration Kit Distribution',
        purpose: 'Ration',
        subcategory: 'Ration Kit',
        keywords: ['ration', 'food', 'kit', 'grocery']
    },
    {
        id: 'relief_utility_billing',
        url: '/defaults/images/Education/education_fee_billing.png',
        label: 'Utility Bill & Financial Assistance',
        purpose: 'Relief',
        subcategory: 'Utility Bill Payment',
        keywords: ['bill', 'billing', 'utility', 'electricity', 'water', 'rent', 'invoice', 'financial aid', 'debt']
    },
    {
        id: 'relief_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Humanitarian & Emergency Relief',
        purpose: 'Relief',
        keywords: ['relief', 'shelter', 'humanitarian', 'emergency']
    },

    // =========================================================================
    // GENERAL, ZAKAT, SADAQAH & OTHER (All-Round Welfare, Billing & Medicine)
    // =========================================================================
    {
        id: 'sadaqah_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Sadaqah, Zakat & General Charity',
        purpose: 'General',
        keywords: ['zakat', 'sadaqah', 'charity', 'lillah', 'general']
    },
    {
        id: 'general_hospital_billing',
        url: '/defaults/images/Medical/hospital_billing_desk.png',
        label: 'General Medical & Hospital Billing Aid',
        purpose: 'General',
        keywords: ['bill', 'billing', 'invoice', 'receipt', 'hospital', 'medical', 'claim']
    },
    {
        id: 'general_medicine_aid',
        url: '/defaults/images/Medical/pharmacy_prescription_medicines.png',
        label: 'General Pharmacy & Medicine Support',
        purpose: 'General',
        keywords: ['medicine', 'medicines', 'medication', 'pharmacy', 'prescription', 'health']
    },
    {
        id: 'general_fee_billing',
        url: '/defaults/images/Education/education_fee_billing.png',
        label: 'General Bill Payment, Fee & Debt Relief',
        purpose: 'General',
        keywords: ['fee', 'fees', 'rent', 'utility', 'debt', 'loan', 'bill', 'document']
    },
    {
        id: 'general_ration_welfare',
        url: '/defaults/images/relief_ration.png',
        label: 'General Ration & Family Welfare',
        purpose: 'General',
        keywords: ['ration', 'food', 'family', 'grocery', 'kit']
    },
    {
        id: 'general_education_child',
        url: '/defaults/images/Education/school_books_uniforms.png',
        label: 'General Child & School Welfare',
        purpose: 'General',
        keywords: ['child', 'school', 'books', 'education']
    },
    {
        id: 'zakat_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Zakat & Spiritual Charity',
        purpose: 'Zakat'
    },
    {
        id: 'other_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Organization & Community Support',
        purpose: 'Other'
    },
    {
        id: 'other_billing_support',
        url: '/defaults/images/Education/education_fee_billing.png',
        label: 'Miscellaneous Bill & Fee Settlement',
        purpose: 'Other',
        keywords: ['bill', 'billing', 'invoice', 'fee', 'fees', 'rent', 'loan', 'debt', 'receipt']
    },
    {
        id: 'other_medicine_support',
        url: '/defaults/images/Medical/pharmacy_prescription_medicines.png',
        label: 'Miscellaneous Medicine & Care Aid',
        purpose: 'Other',
        keywords: ['medicine', 'medicines', 'medication', 'pharmacy', 'medical']
    },
    {
        id: 'other_hospital_bill_support',
        url: '/defaults/images/Medical/hospital_billing_desk.png',
        label: 'Miscellaneous Hospital Billing Aid',
        purpose: 'Other',
        keywords: ['hospital', 'treatment', 'bill', 'medical']
    },
    {
        id: 'other_ration_support',
        url: '/defaults/images/relief_ration.png',
        label: 'Miscellaneous Ration & Essential Supplies',
        purpose: 'Other',
        keywords: ['ration', 'food', 'supply', 'relief']
    }
];

function normalizePurposeKey(val?: string | null): string {
    const clean = (val || '').trim().toLowerCase();
    if (!clean) return 'general';
    if (clean === 'charity' || clean === 'zakat') return 'general';
    return clean;
}

export function doesAssetMatchPurpose(assetPurpose?: string | null, selectedPurpose?: string | null): boolean {
    const target = normalizePurposeKey(selectedPurpose);
    const asset = normalizePurposeKey(assetPurpose);
    if (asset === target) return true;
    // Campaigns use 'Ration' while Leads use 'Relief' (subcategory 'Ration Kit') — share Relief & Ration imagery cleanly
    if ((target === 'ration' && asset === 'relief') || (target === 'relief' && asset === 'ration')) {
        return true;
    }
    return false;
}

/**
 * Returns the most relevant default image based on purpose, typed keyword/disease hint, and subcategory.
 */
export function getDefaultImage(purpose: string, subcategory?: string, keywordHint?: string): string {
    const hintText = (keywordHint || '').trim().toLowerCase();
    const subText = (subcategory || '').trim().toLowerCase();

    // 1. Specific keyword / disease / billing hint match within purpose (e.g. "Kidney", "Medication", "Fee Billing")
    if (hintText) {
        const keywordMatch = defaultRegistryAssets.find(
            (a) =>
                doesAssetMatchPurpose(a.purpose, purpose) &&
                a.keywords?.some((kw) => hintText.includes(kw))
        );
        if (keywordMatch) return keywordMatch.url;
    }

    // 2. Match subcategory cleanly (exact subcategory field OR keyword match on subcategory label)
    if (subText) {
        const exactSubMatch = defaultRegistryAssets.find(
            a => doesAssetMatchPurpose(a.purpose, purpose) &&
                 a.subcategory?.toLowerCase() === subText
        );
        if (exactSubMatch) return exactSubMatch.url;

        const keywordSubMatch = defaultRegistryAssets.find(
            a => doesAssetMatchPurpose(a.purpose, purpose) &&
                 a.keywords?.some((kw) => subText.includes(kw))
        );
        if (keywordSubMatch) return keywordSubMatch.url;
    }

    // 3. Fallback to primary Purpose asset
    const purposeMatch = defaultRegistryAssets.find(
        a => doesAssetMatchPurpose(a.purpose, purpose)
    );
    if (purposeMatch) return purposeMatch.url;

    // 4. Final fallback
    return '/defaults/images/zakat_charity.png';
}

export interface GalleryImageOption {
    url: string;
    label: string;
    purpose?: string;
}

/**
 * Returns unique registry background options filtered by Purpose/Category (unless `includeAllPurposes` is true),
 * combining built-in Purpose assets, shared `purpose_backgrounds` uploads, and matching Campaign/Lead backgrounds.
 */
export function buildRegistryGalleryOptions(
    suggestedUrl: string | null | undefined,
    campaigns?: { imageUrl?: string; name?: string; category?: string }[] | null,
    leads?: { imageUrl?: string; name?: string; purpose?: string }[] | null,
    options?: {
        purposeFilter?: string | null;
        purposeBackgrounds?: PurposeBackgroundRecord[] | null;
        includeAllPurposes?: boolean;
    }
): GalleryImageOption[] {
    const map = new Map<string, GalleryImageOption>();
    const filterPurpose = options?.purposeFilter;
    const includeAll = options?.includeAllPurposes ?? !filterPurpose;

    if (suggestedUrl && !suggestedUrl.startsWith('data:')) {
        const matchedDefault = defaultRegistryAssets.find(a => a.url === suggestedUrl);
        map.set(suggestedUrl, {
            url: suggestedUrl,
            label: matchedDefault?.label || 'Current / Suggested Background',
            purpose: matchedDefault?.purpose || filterPurpose || undefined,
        });
    }

    defaultRegistryAssets.forEach((asset) => {
        if (!includeAll && filterPurpose && !doesAssetMatchPurpose(asset.purpose, filterPurpose)) return;
        if (!map.has(asset.url)) {
            map.set(asset.url, { url: asset.url, label: asset.label, purpose: asset.purpose });
        }
    });

    (options?.purposeBackgrounds || []).forEach((bg) => {
        if (!bg.url || bg.url.startsWith('data:')) return;
        if (!includeAll && filterPurpose && !doesAssetMatchPurpose(bg.purpose, filterPurpose)) return;
        if (!map.has(bg.url)) {
            map.set(bg.url, { url: bg.url, label: bg.label || `${bg.purpose} Background`, purpose: bg.purpose });
        }
    });

    (campaigns || []).forEach((c) => {
        if (!c.imageUrl || c.imageUrl.startsWith('data:')) return;
        if (!includeAll && filterPurpose && !doesAssetMatchPurpose(c.category || 'General', filterPurpose)) return;
        if (!map.has(c.imageUrl)) {
            map.set(c.imageUrl, { url: c.imageUrl, label: c.name || 'Campaign Background', purpose: c.category || 'General' });
        }
    });

    (leads || []).forEach((l) => {
        if (!l.imageUrl || l.imageUrl.startsWith('data:')) return;
        if (!includeAll && filterPurpose && !doesAssetMatchPurpose(l.purpose || 'General', filterPurpose)) return;
        if (!map.has(l.imageUrl)) {
            map.set(l.imageUrl, { url: l.imageUrl, label: l.name || 'Appeal Background', purpose: l.purpose || 'General' });
        }
    });

    return Array.from(map.values());
}
