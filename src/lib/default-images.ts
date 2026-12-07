/**
 * Default Registry Asset Mapping
 * Maps purposes, categories, and subcategories to premium high-fidelity background images.
 */

export interface DefaultAsset {
    id: string;
    url: string;
    label: string;
    purpose: string;
    subcategory?: string;
}

export const defaultRegistryAssets: DefaultAsset[] = [
    {
        id: 'medical_surgery',
        url: '/defaults/images/medical_surgery.png',
        label: 'Surgical & Hospital Care',
        purpose: 'Medical',
        subcategory: 'Surgery'
    },
    {
        id: 'medical_general',
        url: '/defaults/images/medical_surgery.png',
        label: 'General Healthcare',
        purpose: 'Medical'
    },
    {
        id: 'education_higher',
        url: '/defaults/images/education_higher.png',
        label: 'Higher Education & Libraries',
        purpose: 'Education',
        subcategory: 'University'
    },
    {
        id: 'education_general',
        url: '/defaults/images/education_higher.png',
        label: 'Academic Support',
        purpose: 'Education'
    },
    {
        id: 'relief_ration',
        url: '/defaults/images/relief_ration.png',
        label: 'Food Kits & Ration',
        purpose: 'Relief',
        subcategory: 'Ration'
    },
    {
        id: 'relief_general',
        url: '/defaults/images/relief_ration.png',
        label: 'Humanitarian Relief',
        purpose: 'Relief'
    },
    {
        id: 'zakat_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Zakat & Spiritual Charity',
        purpose: 'Zakat'
    },
    {
        id: 'sadaqah_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Sadaqah & General Aid',
        purpose: 'General'
    },
    {
        id: 'other_general',
        url: '/defaults/images/zakat_charity.png',
        label: 'Organization Support',
        purpose: 'Other'
    }
];

/**
 * Returns the most relevant default image based on purpose and subcategory.
 */
export function getDefaultImage(purpose: string, subcategory?: string): string {
    // 1. Try to match purpose AND subcategory
    if (subcategory) {
        const exactMatch = defaultRegistryAssets.find(
            a => a.purpose.toLowerCase() === purpose.toLowerCase() && 
                 a.subcategory?.toLowerCase() === subcategory.toLowerCase()
        );
        if (exactMatch) return exactMatch.url;
    }

    // 2. Try to match purpose
    const purposeMatch = defaultRegistryAssets.find(
        a => a.purpose.toLowerCase() === purpose.toLowerCase()
    );
    if (purposeMatch) return purposeMatch.url;

    // 3. Final fallback
    return '/defaults/images/zakat_charity.png';
}

export interface GalleryImageOption {
    url: string;
    label: string;
}

/**
 * Returns all unique registry background options (all default images + existing uploaded
 * campaign & lead backgrounds), placing the suggested default first.
 */
export function buildRegistryGalleryOptions(
    suggestedUrl: string | null | undefined,
    campaigns?: { imageUrl?: string; name?: string }[] | null,
    leads?: { imageUrl?: string; name?: string }[] | null
): GalleryImageOption[] {
    const map = new Map<string, GalleryImageOption>();

    if (suggestedUrl) {
        const matchedDefault = defaultRegistryAssets.find(a => a.url === suggestedUrl);
        map.set(suggestedUrl, {
            url: suggestedUrl,
            label: matchedDefault?.label || 'Suggested Background',
        });
    }

    defaultRegistryAssets.forEach((asset) => {
        if (!map.has(asset.url)) {
            map.set(asset.url, { url: asset.url, label: asset.label });
        }
    });

    (campaigns || []).forEach((c) => {
        if (c.imageUrl && !c.imageUrl.startsWith('data:') && !map.has(c.imageUrl)) {
            map.set(c.imageUrl, { url: c.imageUrl, label: c.name || 'Campaign Background' });
        }
    });

    (leads || []).forEach((l) => {
        if (l.imageUrl && !l.imageUrl.startsWith('data:') && !map.has(l.imageUrl)) {
            map.set(l.imageUrl, { url: l.imageUrl, label: l.name || 'Appeal Background' });
        }
    });

    return Array.from(map.values());
}
