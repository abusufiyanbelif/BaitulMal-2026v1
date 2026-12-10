'use server';

import { getAdminServices } from '@/lib/firebase-admin-sdk';
import { Timestamp, FieldValue } from 'firebase-admin/firestore';
import { MessageTemplate, MessageLog, ResourceSettings, PendingVerification, NotificationGroup, UserProfile } from '@/lib/types';
import { cookies } from 'next/headers';
import { generateChanges } from '@/lib/utils';
import { resolveServerBaseUrl } from '@/lib/app-url';
import nodemailer from 'nodemailer';

/**
 * Sovereign Admin UIDs — mirrors Firestore isAdmin() rules.
 * These bypass all permission checks regardless of DB state.
 */
const SOVEREIGN_ADMIN_UIDS = [
    'cyMl1lQME0Yur1YS3VCms1AvrOJ2',
    'S5efNV5jpTPoxYNv6SnAlv3jNPO2',
    '3gKwUE2JrBT8wngoUxTTN6tLJk03',
];

const SOVEREIGN_ADMIN_EMAILS = [
    'baitulmalss.solapur@gmail.com',
    'abusufiyan.belif@gmail.com',
    'maazshaikh.official@gmail.com',
    'admin@example.com',
];

/**
 * Helper to check if the caller is authorized (Admin or specific permission).
 * Mirrors the Firestore isAdmin() sovereign bypass logic for consistency.
 */
async function checkAuth(requiredModule?: string, requiredPerm?: string) {
    const { adminAuth, adminDb } = getAdminServices();
    if (!adminAuth || !adminDb) return { isAuthorized: false };

    const sessionCookie = cookies().get('__session')?.value || cookies().get('auth-token')?.value;
    if (!sessionCookie) {
        console.warn('checkAuth: No valid session cookie found.');
        return { isAuthorized: false };
    }

    try {
        const decodedToken = await adminAuth.verifySessionCookie(sessionCookie).catch(() => adminAuth.verifyIdToken(sessionCookie));

        // --- SOVEREIGN BYPASS ---
        if (SOVEREIGN_ADMIN_UIDS.includes(decodedToken.uid) ||
            (decodedToken.email && SOVEREIGN_ADMIN_EMAILS.includes(decodedToken.email))) {
            return { isAuthorized: true, user: { role: 'Admin', id: decodedToken.uid } };
        }

        // --- DB ROLE CHECK ---
        // Check users collection (Staff)
        const userSnap = await adminDb.collection('users').doc(decodedToken.uid).get();
        if (userSnap.exists) {
            const userData = userSnap.data();
            if (userData?.role === 'Super Admin' || userData?.role === 'Admin') return { isAuthorized: true, user: userData };
            
            if (requiredModule && requiredPerm) {
                const hasPerm = userData?.permissions?.[requiredModule]?.[requiredPerm] === true;
                return { isAuthorized: hasPerm, user: userData };
            }
            return { isAuthorized: true, user: userData };
        }

        // Check donors collection
        const donorSnap = await adminDb.collection('donors').doc(decodedToken.uid).get();
        if (donorSnap.exists) {
            return { isAuthorized: true, user: { ...donorSnap.data(), role: 'Donor' } };
        }

        // Check beneficiaries collection
        const benSnap = await adminDb.collection('beneficiaries').doc(decodedToken.uid).get();
        if (benSnap.exists) {
            return { isAuthorized: true, user: { ...benSnap.data(), role: 'Beneficiary' } };
        }

        return { isAuthorized: false };
    } catch (e: any) {
        console.error('checkAuth: Verification Failed:', e.message);
        return { isAuthorized: false };
    }
}

/**
 * Core utility to send a WhatsApp message using configured resources.
 */
export async function sendWhatsAppAction(params: {
    to: string;
    templateId?: string;
    variables?: Record<string, string>;
    customMessage?: string;
    metadata?: MessageLog['metadata'];
    configOverride?: Partial<ResourceSettings>;
    bypassAutoCheck?: boolean;
    moduleId?: 'campaign' | 'lead' | 'donation' | 'beneficiary' | 'donor' | 'user';
    richData?: {
        title: string;
        cause: string;
        purpose: string;
        oldData?: any;
        newData?: any;
        actionUrl?: string;
    };
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'Administrative Services Unavailable.' };

    // Standard authorization check
    const auth = await checkAuth('messages', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized. Administrative clearance required.' };

    try {
        return await sendWhatsAppCore({ ...params, bypassAutoCheck: true }, auth.user?.name);
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Generates a rich, detailed message payload with context, data changes, and action links.
 */
function generateDetailedPayload(params: {
    title: string;
    cause: string;
    purpose: string;
    oldData?: any;
    newData?: any;
    actionUrl?: string;
    userName?: string;
    isTelegram?: boolean;
}) {
    const changes = params.oldData && params.newData ? generateChanges(params.oldData, params.newData) : [];
    const caseId = params.newData?.caseId || params.oldData?.caseId;
    
    let message = `🔔 *${params.title}*\n\n`;
    if (caseId) {
        message += `🆔 *Case ID:* ${caseId}\n`;
    }
    message += `👤 *Performed by:* ${params.userName || 'System'}\n`;
    message += `🎯 *Purpose:* ${params.purpose}\n`;
    message += `⚠️ *Details:* ${params.cause}\n\n`;
    
    message += `*Action Required:*\n`;
    message += `Please review the proposed modifications below and approve or reject them to proceed.\n\n`;

    if (changes.length > 0) {
        message += `📝 *Data Changes:*\n`;
        changes.forEach(c => {
            message += `• ${c.field}: _${c.old}_ ➔ *${c.new}*\n`;
        });
        message += `\n`;
    }

    const imageLink = params.newData?.image || params.newData?.imageUrl || params.newData?.proofUrl || params.newData?.documentUrl || params.newData?.photoUrl;
    if (imageLink && typeof imageLink === 'string' && imageLink.startsWith('http')) {
        if (params.isTelegram) {
            message += `📸 [View Attached Image/Document](${imageLink})\n\n`;
        } else {
            message += `📸 *Attached Image/Document:* ${imageLink}\n\n`;
        }
    }

    if (params.actionUrl) {
        if (params.isTelegram) {
            message += `🔗 [Click Here to Review & Verify](${params.actionUrl})\n\n`;
        } else {
            message += `🔗 *Review Link:* ${params.actionUrl}\n\n`;
        }
    }

    message += `_This is an organization automated alert._`;
    return message;
}

async function sendWhatsAppCore(params: {
    to: string;
    templateId?: string;
    variables?: Record<string, string>;
    customMessage?: string;
    metadata?: MessageLog['metadata'];
    configOverride?: Partial<ResourceSettings>;
    bypassAutoCheck?: boolean;
    moduleId?: 'campaign' | 'lead' | 'donation' | 'beneficiary' | 'donor' | 'user';
    // Rich Data
    richData?: {
        title: string;
        cause: string;
        purpose: string;
        oldData?: any;
        newData?: any;
        actionUrl?: string;
    }
}, userName?: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'Administrative Services Unavailable.' };

    try {
        // 1. Fetch Resource Config
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const resources = resourceSnap.data() as ResourceSettings;
        
        // --- Subscription Check ---
        if (resources?.waPlanDetails?.status !== 'Active' && !params.bypassAutoCheck) {
            return { 
                success: false, 
                message: `WhatsApp service is ${resources?.waPlanDetails?.status || 'Inactive'}. Please check resource subscription status.`,
                requiresSubscription: true,
                planDetails: resources?.waPlanDetails
            };
        }

        const API_URL = params.configOverride?.whatsappApiUrl || resources?.whatsappApiUrl || process.env.WHATSAPP_API_URL;
        const API_KEY = params.configOverride?.whatsappApiKey || resources?.whatsappApiKey || process.env.WHATSAPP_API_KEY;
        const IS_AUTO_ENABLED = resources?.isAutoWhatsAppEnabled ?? true;

        if (!IS_AUTO_ENABLED && !params.bypassAutoCheck) {
            return { success: false, message: 'Automated notifications are currently disabled in Resource Configuration.' };
        }

        // 2. Check Module-Specific Toggle
        if (params.moduleId && !params.bypassAutoCheck) {
            const moduleConfigSnap = await adminDb.collection('settings').doc(`${params.moduleId}_config`).get();
            const moduleConfig = moduleConfigSnap.data();
            if (moduleConfig && moduleConfig.enableWhatsAppNotifications === false) {
                return { success: false, message: `WhatsApp notifications are disabled for the ${params.moduleId} module.` };
            }
        }

        let finalMessage = params.customMessage || '';

        // 3. Handle Rich Data if provided (Highest Priority)
        if (params.richData) {
            finalMessage = generateDetailedPayload({
                ...params.richData,
                userName: userName
            });
        }
        // 4. Handle Template if provided (Secondary Priority)
        else if (params.templateId) {
            const template = await resolveMessageTemplate(adminDb, params.templateId);
            if (template) {
                finalMessage = interpolateTemplateText(template.body, params.variables);
            }
        }

        if (!finalMessage) return { success: false, message: 'Message content is empty.' };

        // 4. Dispatch or Simulate
        let status: 'Sent' | 'Failed' = 'Sent';
        let error: string | undefined;

        const PROVIDER = params.configOverride?.activeWhatsAppProvider || resources?.activeWhatsAppProvider || 'whapi';

        // Determine recipient target (preserve group IDs like 123@g.us for Whapi)
        let targetRecipient = params.to;
        if (!targetRecipient.includes('@g.us') && !targetRecipient.includes('@s.whatsapp.net')) {
            let cleanPhone = targetRecipient.replace(/\D/g, '');
            if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
            targetRecipient = cleanPhone;
        }

        if (PROVIDER === 'meta') {
            const META_TOKEN = params.configOverride?.metaAccessToken || resources?.metaAccessToken;
            const META_PHONE_ID = params.configOverride?.metaPhoneNumberId || resources?.metaPhoneNumberId;

            if (!META_TOKEN || !META_PHONE_ID) {
                console.log(`[SIMULATED META WHATSAPP] To: ${targetRecipient} | Content: ${finalMessage}`);
            } else {
                try {
                    const response = await fetch(`https://graph.facebook.com/v19.0/${META_PHONE_ID}/messages`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${META_TOKEN}`
                        },
                        body: JSON.stringify({
                            messaging_product: "whatsapp",
                            recipient_type: "individual",
                            to: targetRecipient,
                            type: "text",
                            text: { body: finalMessage }
                        })
                    });

                    if (!response.ok) {
                        const errData = await response.json().catch(() => ({}));
                        status = 'Failed';
                        error = `Meta API Error: ${errData.error?.message || response.statusText}`;
                    }
                } catch (e: any) {
                    status = 'Failed';
                    error = e.message;
                }
            }
        } else {
            // WHAPI (Existing Logic)
            if (!API_URL || !API_KEY) {
                console.log(`[SIMULATED WHAPI WHATSAPP] To: ${targetRecipient} | Content: ${finalMessage}`);
            } else {
                try {
                    const response = await fetch(API_URL, {
                        method: 'POST',
                        headers: { 
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${API_KEY}`
                        },
                        body: JSON.stringify({
                            to: targetRecipient,
                            body: finalMessage
                        })
                    });

                    if (!response.ok) {
                        status = 'Failed';
                        error = `Whapi Error: ${response.statusText}`;
                    }
                } catch (e: any) {
                    status = 'Failed';
                    error = e.message;
                }
            }
        }

        // 5. Log the message
        const logRef = adminDb.collection('message_logs').doc();

        // Clean metadata to remove undefined values for Firestore
        const cleanMetadata = params.metadata ? JSON.parse(JSON.stringify(params.metadata)) : {};

        const log: any = {
            id: logRef.id,
            recipient: params.to,
            content: finalMessage,
            type: 'WhatsApp',
            status,
            timestamp: Timestamp.now(),
            metadata: cleanMetadata
        };
        if (error) log.error = error;
        await logRef.set(log);

        return { 
            success: status === 'Sent', 
            message: status === 'Sent' ? 'Message dispatched successfully.' : `Failed: ${error}`,
            logId: logRef.id
        };
    } catch (e: any) {
        console.error('Messaging Action Error:', e);
        return { success: false, message: `System Error: ${e.message}` };
    }
}


const DEFAULT_MESSAGE_TEMPLATES: MessageTemplate[] = [
    // --- AUTH & OTP (MultiChannel) ---
    {
        id: 'otp_staff',
        name: 'Staff: Portal Login OTP',
        subject: 'Organization Access Code',
        body: '🔐 *Staff Portal Access*\n\nHello {{name}},\n\nYour One-Time Password (OTP) for Staff Dashboard is: *{{otp}}*\n\nThis code expires in {{validity}} minutes. If you did not request this, please secure your account immediately.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Member',
        variables: ['name', 'otp', 'validity'],
        isActive: true
    },
    {
        id: 'otp_donor',
        name: 'Donor: Portal Login OTP',
        subject: 'Donor Portal Access',
        body: '🔐 *Donor Portal Access*\n\nAssalamualaikum {{name}},\n\nYour verification code is: *{{otp}}*\n\nUse this to access your donation history and tax receipts. Valid for {{validity}} minutes.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Donor',
        variables: ['name', 'otp', 'validity'],
        isActive: true
    },
    {
        id: 'otp_beneficiary',
        name: 'Beneficiary: Portal Login OTP',
        subject: 'Beneficiary Portal Access',
        body: '🔐 *Beneficiary Portal Access*\n\nHello {{name}},\n\nYour verification code is: *{{otp}}*\n\nUse this to check your assistance request status. Valid for {{validity}} minutes.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Beneficiary',
        variables: ['name', 'otp', 'validity'],
        isActive: true
    },
    // --- PASSWORD ALERTS ---
    {
        id: 'password_changed_staff',
        name: 'Staff: Password Reset Success',
        subject: 'Security Alert: Password Updated',
        body: '🔐 *Security Update: Staff Portal*\n\nHello {{name}},\n\nYour organization account password was recently changed. If this was not you, please contact the IT department immediately.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Member',
        variables: ['name'],
        isActive: true
    },
    {
        id: 'password_changed_donor',
        name: 'Donor: Password Reset Success',
        subject: 'Security Alert: Password Updated',
        body: '🔐 *Security Update: Donor Portal*\n\nAssalamualaikum {{name}},\n\nYour portal password has been successfully updated. You can now login with your new credentials. Jazakallah Khair for keeping your account secure.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Donor',
        variables: ['name'],
        isActive: true
    },
    {
        id: 'password_changed_beneficiary',
        name: 'Beneficiary: Password Reset Success',
        subject: 'Security Alert: Password Updated',
        body: '🔐 *Security Update: Beneficiary Portal*\n\nHello {{name}},\n\nYour password for the assistance portal has been successfully changed. If you did not authorize this change, please contact us.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Beneficiary',
        variables: ['name'],
        isActive: true
    },
    // --- ADMIN & GENERAL ---
    {
        id: 'otp_admin',
        name: 'Admin: Secure Access OTP',
        subject: 'Admin Dashboard Code',
        body: '🛡️ *Admin Security Alert*\n\nHello {{name}},\n\nYour Administrative Access Code is: *{{otp}}*\n\nThis code is valid for {{validity}} minutes. Do not share this with anyone.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Admin',
        variables: ['name', 'otp', 'validity'],
        isActive: true
    },
    {
        id: 'admin_login_alert',
        name: 'Admin: New Dashboard Login',
        subject: 'Security: Admin Login Detected',
        body: '🛡️ *Admin Access Alert*\n\nHello {{name}},\n\nA successful login to the Admin Dashboard was detected.\n\n*Time:* {{time}}\n*IP:* {{ip}}\n\nIf this was not you, please rotate your API keys and lock your account.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Admin',
        variables: ['name', 'time', 'ip'],
        isActive: true
    },
    {
        id: 'general_announcement',
        name: 'General: Community Update',
        subject: 'Organization Announcement',
        body: '📢 *BaitulMal Announcement*\n\nAssalamualaikum,\n\n{{message}}\n\nStay connected for more updates. Jazakallah Khair. ✨',
        type: 'MultiChannel',
        category: 'Update',
        profileType: 'General',
        variables: ['message'],
        isActive: true
    },
    {
        id: 'registration_welcome',
        name: 'General: Welcome Message',
        subject: 'Welcome to BaitulMal Solapur',
        body: '👋 *Marhaba & Welcome!*\n\nHello {{name}},\n\nThank you for registering with BaitulMal Samajik Sanstha Solapur.\n\n*Profile:* {{profileType}}\n*Next Steps:* {{steps}}\n\nWe are honored to have you in our community. 🤝',
        type: 'MultiChannel',
        category: 'System',
        profileType: 'General',
        variables: ['name', 'profileType', 'steps'],
        isActive: true
    },
    // --- DONOR ACTIONS ---
    {
        id: 'donor_donation_linked',
        name: 'Donor: Donation Linked to Cause',
        subject: 'Your Donation Has Been Allocated',
        body: '📌 *Donation Allocation Update*\n\nAssalamualaikum {{donorName}},\n\nYour contribution of *₹{{amount}}* has been officially linked to:\n\n*Cause:* {{causeName}}\n*Purpose:* {{purpose}}\n\n*Live Progress:* {{percent}}% reached.\n\nThank you for fueling this mission! 🤲',
        type: 'MultiChannel',
        category: 'Donation',
        profileType: 'Donor',
        variables: ['donorName', 'amount', 'causeName', 'purpose', 'percent'],
        isActive: true
    },
    {
        id: 'donor_cause_closed',
        name: 'Donor: Cause Successfully Completed',
        subject: 'Mission Accomplished Update',
        body: '🎉 *Mission Accomplished!*\n\nAssalamualaikum {{donorName}},\n\nThe cause you supported, *{{causeName}}*, has been successfully finalized.\n\n*Total Impact:* {{impactCount}} lives touched\n*Total Raised:* ₹{{totalAmount}}\n\nYour generosity made this possible. Jazakallah Khair! 🌟',
        type: 'MultiChannel',
        category: 'Update',
        profileType: 'Donor',
        variables: ['donorName', 'causeName', 'impactCount', 'totalAmount'],
        isActive: true
    },
    // --- BENEFICIARY ACTIONS ---
    {
        id: 'beneficiary_disbursement',
        name: 'Beneficiary: Funds Released',
        subject: 'Assistance Disbursement Alert',
        body: '💸 *Assistance Disbursement Notification*\n\nHello {{beneficiaryName}},\n\nAssistance funds for your request ({{id}}) have been released.\n\n*Amount:* ₹{{amount}}\n*Method:* {{method}}\n\nPlease verify receipt at your end. 🤝',
        type: 'MultiChannel',
        category: 'Update',
        profileType: 'Beneficiary',
        variables: ['beneficiaryName', 'id', 'amount', 'method'],
        isActive: true
    },
    // --- UPDATING EXISTING (Example) ---
    {
        id: 'lead_created',
        name: 'Internal: New Lead Entry',
        subject: 'New Service Request',
        body: '📍 *New Lead Entry*\n\n*ID:* {{id}}\n*Name:* {{name}}\n*Category:* {{category}}\n*Purpose:* {{purpose}}\n*Details:* {{description}}\n\nReview: {{url}}',
        type: 'MultiChannel',
        category: 'Leads',
        profileType: 'Member',
        variables: ['id', 'name', 'category', 'purpose', 'description', 'url'],
        isActive: true
    },
    {
        id: 'lead_updated',
        name: 'Internal: Lead Modification',
        subject: 'Lead Record Updated',
        body: '🔄 *Lead Record Updated*\n\n*Name:* {{name}}\n*Action:* {{actionType}}\n*Summary:* {{summary}}\n*Details:* {{description}}\n\nReview: {{url}}',
        type: 'MultiChannel',
        category: 'Leads',
        profileType: 'Member',
        variables: ['name', 'actionType', 'summary', 'description', 'url'],
        isActive: true
    },
    // --- ADMIN PASSWORD CHANGE ---
    {
        id: 'password_changed_admin',
        name: 'Admin: Password Reset Success',
        subject: 'Security Alert: Admin Password Changed',
        body: '🛡️ *Admin Security Alert*\n\nHello {{name}},\n\nYour administrator password has been successfully changed.\n\n*Time:* {{time}}\n\nIf you did not authorize this change, please contact the security team immediately and rotate all API keys.',
        type: 'MultiChannel',
        category: 'Security',
        profileType: 'Admin',
        variables: ['name', 'time'],
        isActive: true
    },
    // --- DONOR ADDITIONAL ---
    {
        id: 'donor_receipt',
        name: 'Donor: Donation Receipt',
        subject: 'Official Donation Receipt',
        body: '🧾 *Official Donation Receipt*\n\nAssalamualaikum {{donorName}},\n\nReceipt for your contribution:\n\n*Amount:* ₹{{amount}}\n*Receipt No:* {{receiptNo}}\n*Date:* {{date}}\n*Purpose:* {{purpose}}\n\nYou can download your receipt from the Donor Portal. Jazakallah Khair! 🤲',
        type: 'MultiChannel',
        category: 'Donation',
        profileType: 'Donor',
        variables: ['donorName', 'amount', 'receiptNo', 'date', 'purpose'],
        isActive: true
    },
    {
        id: 'donor_thank_you',
        name: 'Donor: Thank You',
        subject: 'Thank You for Your Generosity',
        body: '💚 *Jazakallah Khair!*\n\nDear {{donorName}},\n\nThank you for your generous contribution of *₹{{amount}}*.\n\nYour support directly helps those in need in our community. May Allah reward you abundantly. 🤲\n\n— {{orgName}} Team',
        type: 'MultiChannel',
        category: 'Donation',
        profileType: 'Donor',
        variables: ['donorName', 'amount', 'orgName'],
        isActive: true
    },
    // --- BENEFICIARY ADDITIONAL ---
    {
        id: 'beneficiary_status_update',
        name: 'Beneficiary: Case Status Update',
        subject: 'Application Status Changed',
        body: '📋 *Case Status Update*\n\nHello {{beneficiaryName}},\n\nYour assistance request *{{caseId}}* has been updated:\n\n*New Status:* {{status}}\n*Updated By:* {{updatedBy}}\n*Notes:* {{notes}}\n\nPlease check your Beneficiary Portal for details.',
        type: 'MultiChannel',
        category: 'Update',
        profileType: 'Beneficiary',
        variables: ['beneficiaryName', 'caseId', 'status', 'updatedBy', 'notes'],
        isActive: true
    },
    // --- MEMBER/STAFF ADDITIONAL ---
    {
        id: 'member_task_assigned',
        name: 'Staff: New Task Assignment',
        subject: 'You Have a New Task',
        body: '📋 *Task Assignment*\n\nHello {{name}},\n\nA new task has been assigned to you:\n\n*Task:* {{taskName}}\n*Module:* {{module}}\n*Priority:* {{priority}}\n*Deadline:* {{deadline}}\n\nPlease review in the Dashboard.',
        type: 'MultiChannel',
        category: 'System',
        profileType: 'Member',
        variables: ['name', 'taskName', 'module', 'priority', 'deadline'],
        isActive: true
    },
    // --- GENERAL ADDITIONAL ---
    {
        id: 'general_maintenance',
        name: 'General: System Maintenance',
        subject: 'Scheduled Maintenance Notice',
        body: '🔧 *Maintenance Notice*\n\nAssalamualaikum,\n\nThe portal will be undergoing scheduled maintenance:\n\n*Start:* {{startTime}}\n*End:* {{endTime}}\n*Affected:* {{services}}\n\nWe apologize for any inconvenience. Services will be restored as soon as possible.',
        type: 'MultiChannel',
        category: 'System',
        profileType: 'General',
        variables: ['startTime', 'endTime', 'services'],
        isActive: true
    }
];

function interpolateTemplateText(text: string, variables?: Record<string, string>): string {
    let output = text || '';
    if (variables) {
        Object.entries(variables).forEach(([key, value]) => {
            output = output.split(`{{${key}}}`).join(value ?? '');
        });
    }
    return output;
}

/**
 * Fetches a template from Firestore, automatically falling back to and seeding
 * matching built-in DEFAULT_MESSAGE_TEMPLATES when missing or empty.
 */
async function resolveMessageTemplate(adminDb: any, templateId: string): Promise<MessageTemplate | null> {
    const ref = adminDb.collection('settings').doc('message_templates').collection('templates').doc(templateId);
    const snap = await ref.get();
    if (snap.exists) {
        const existing = snap.data() as MessageTemplate;
        if (existing?.body && existing.body.trim().length > 0) {
            return existing;
        }
    }

    const fallback = DEFAULT_MESSAGE_TEMPLATES.find((t) => t.id === templateId) || null;
    if (fallback) {
        await ref.set({ ...fallback, updatedAt: Timestamp.now() }, { merge: true }).catch(() => {});
    }
    return fallback;
}

/**
 * Seed default templates if they don't exist
 */
export async function seedDefaultTemplatesAction() {
    const { adminDb } = getAdminServices();
    if (!adminDb) return;

    const auth = await checkAuth('settings', 'update');
    if (!auth.isAuthorized) throw new Error('Unauthorized');

    const batch = adminDb.batch();
    for (const t of DEFAULT_MESSAGE_TEMPLATES) {
        const ref = adminDb.collection('settings').doc('message_templates').collection('templates').doc(t.id);
        batch.set(ref, { ...t, updatedAt: Timestamp.now() }, { merge: true });
    }
    await batch.commit();
}

/**
 * Send a direct notification to a specific donor (by donor doc ID).
 * Looks up phone + telegramChatId from donors collection (and users collection as fallback).
 */
export async function notifyDonorDirectAction(donorId: string, params: {
    templateId?: string;
    variables?: Record<string, string>;
    customMessage?: string;
    metadata?: any;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        // Try donors collection first, then users
        let phone = '';
        let telegramChatId = '';
        let customBotToken = '';
        let donorName = '';

        const donorSnap = await adminDb.collection('donors').doc(donorId).get();
        if (donorSnap.exists) {
            const d = donorSnap.data() as any;
            phone = d.phone || '';
            telegramChatId = d.telegramChatId || '';
            customBotToken = d.customTelegramBotToken || '';
            donorName = d.name || '';
        }

        // Fallback: check users collection (same doc ID may exist there)
        if (!phone || !telegramChatId) {
            const userSnap = await adminDb.collection('users').doc(donorId).get();
            if (userSnap.exists) {
                const u = userSnap.data() as UserProfile;
                if (!phone) phone = u.phone || '';
                if (!telegramChatId) telegramChatId = u.telegramChatId || '';
                if (!customBotToken) customBotToken = u.customTelegramBotToken || '';
                if (!donorName) donorName = u.name || '';
            }
        }

        let whatsAppResult = null;
        let telegramResult = null;

        // Send WhatsApp
        if (phone && phone.length >= 10) {
            whatsAppResult = await sendWhatsAppAction({
                to: phone,
                templateId: params.templateId,
                variables: params.variables,
                customMessage: params.customMessage,
                metadata: params.metadata,
                bypassAutoCheck: true
            });
        }

        // Send Telegram
        if (telegramChatId) {
            telegramResult = await sendTelegramAction({ 
                templateId: params.templateId,
                variables: params.variables,
                message: params.customMessage, 
                chatId: telegramChatId, 
                bypassAutoCheck: true,
                configOverride: customBotToken ? { telegramBotToken: customBotToken } : undefined,
                metadata: params.metadata
            });
        }

        // Write in-app notification
        const notifTitle = params.variables?.donorName ? `Update for ${params.variables.donorName}` : 'Notification';
        const notifBody = params.customMessage 
            || (params.variables?.amount ? `Donation of ₹${params.variables.amount} recorded` : '')
            || 'You have a new update';

        await writeInAppNotificationAction({
            userId: donorId,
            title: notifTitle,
            body: notifBody,
            module: (params.metadata?.moduleId as any) || 'donations',
            linkUrl: params.metadata?.url || '',
        });

        return {
            success: !!(whatsAppResult?.success || telegramResult?.success),
            message: `WhatsApp: ${whatsAppResult?.success ? 'Sent' : 'Skipped'} | Telegram: ${telegramResult?.success ? 'Sent' : 'Skipped'}`
        };
    } catch (e: any) {
        console.error('Direct donor notification failed:', e);
        return { success: false, message: e.message };
    }
}

/**
 * Write an in-app notification to Firestore for the notification bell.
 */
export async function writeInAppNotificationAction(params: {
    userId: string;
    title: string;
    body: string;
    module: 'donations' | 'beneficiaries' | 'campaigns' | 'leads' | 'donors' | 'users' | 'approvals' | 'system';
    linkUrl?: string;
    metadata?: Record<string, any>;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return;

    try {
        const ref = adminDb.collection('notifications').doc();
        await ref.set({
            id: ref.id,
            userId: params.userId,
            title: params.title,
            body: params.body,
            module: params.module,
            linkUrl: params.linkUrl || '',
            isRead: false,
            createdAt: Timestamp.now(),
            metadata: params.metadata || {},
        });
    } catch (e) {
        console.error('In-app notification write failed:', e);
    }
}

/**
 * Write in-app notifications to multiple admin users.
 */
export async function notifyAdminUsersInAppAction(params: {
    title: string;
    body: string;
    module: 'donations' | 'beneficiaries' | 'campaigns' | 'leads' | 'donors' | 'users' | 'approvals' | 'system';
    linkUrl?: string;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return;

    try {
        const adminsSnap = await adminDb.collection('users').where('role', '==', 'Admin').where('status', '==', 'Active').get();
        const batch = adminDb.batch();
        
        for (const adminDoc of adminsSnap.docs) {
            const ref = adminDb.collection('notifications').doc();
            batch.set(ref, {
                id: ref.id,
                userId: adminDoc.id,
                title: params.title,
                body: params.body,
                module: params.module,
                linkUrl: params.linkUrl || '',
                isRead: false,
                createdAt: Timestamp.now(),
            });
        }
        
        await batch.commit();
    } catch (e) {
        console.error('Admin notification write failed:', e);
    }
}

/**
 * Notify all donors about a new initiative (campaign/lead) via Telegram.
 */
export async function notifyAllDonorsNewInitiativeAction(initiativeType: 'campaign' | 'lead', id: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const collectionName = initiativeType === 'campaign' ? 'campaigns' : 'leads';
        const snap = await adminDb.collection(collectionName).doc(id).get();
        if (!snap.exists) return { success: false, message: 'Initiative not found' };
        const data = snap.data() as any;

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);
        const publicPath = initiativeType === 'campaign' ? 'campaign-public' : 'leads-public';

        // Fetch all active donors with telegramChatId
        const donorsSnap = await adminDb.collection('donors').where('status', '==', 'Active').get();
        let sentCount = 0;

        for (const donorDoc of donorsSnap.docs) {
            const donor = donorDoc.data();
            const telegramId = donor.telegramChatId;
            if (!telegramId) continue;

            const message = `🆕 *New ${initiativeType === 'campaign' ? 'Campaign' : 'Appeal'} Launched!*\n\n` +
                `*${data.name}*\n` +
                `*Goal:* ₹${(data.targetAmount || 0).toLocaleString('en-IN')}\n` +
                `*Duration:* ${data.startDate || 'TBD'} to ${data.endDate || 'TBD'}\n` +
                `${data.description ? `*Details:* ${data.description.slice(0, 150)}...\n` : ''}` +
                `\nContribute: ${baseUrl}/${publicPath}/${id}/summary`;

            await sendTelegramAction({ message, chatId: telegramId, bypassAutoCheck: true });
            sentCount++;
        }

        return { success: true, message: `Notified ${sentCount} donors via Telegram.` };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Delete a message template
 */
export async function deleteTemplateAction(templateId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('settings', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        await adminDb.collection('settings').doc('message_templates').collection('templates').doc(templateId).delete();
        return { success: true };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Fetch WhatsApp Account Info from Gateway
 */
export async function getWhatsAppAccountInfoAction(configOverride?: Partial<ResourceSettings>) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('settings', 'read');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const resources = resourceSnap.data() as ResourceSettings;
        
        const API_KEY = configOverride?.whatsappApiKey || resources?.whatsappApiKey || process.env.WHATSAPP_API_KEY;
        const API_URL = configOverride?.whatsappApiUrl || resources?.whatsappApiUrl || process.env.WHATSAPP_API_URL;

        if (!API_KEY) return { success: false, message: 'API Key not configured.' };

        // Whapi.cloud health endpoint
        let baseUrl = API_URL?.split('/messages')[0] || 'https://gate.whapi.cloud';
        // Remove trailing slash if present
        if (baseUrl.endsWith('/')) {
            baseUrl = baseUrl.slice(0, -1);
        }
        
        console.log(`Checking WhatsApp Health at: ${baseUrl}/health`);

        const response = await fetch(`${baseUrl}/health`, {
            method: 'GET',
            headers: { 'Authorization': `Bearer ${API_KEY}` }
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`WhatsApp Gateway Error (${response.status}):`, errorText);
            throw new Error(`Gateway Error: ${response.statusText}`);
        }
        
        const data = await response.json();
        return { success: true, data };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Send a Telegram Message
 */
export async function sendTelegramAction(params: {
    message?: string;
    chatId?: string;
    templateId?: string;
    variables?: Record<string, string>;
    configOverride?: Partial<ResourceSettings>;
    bypassAutoCheck?: boolean;
    moduleId?: 'campaign' | 'lead' | 'donation' | 'beneficiary' | 'donor' | 'user';
    // Rich Data
    richData?: {
        title: string;
        cause: string;
        purpose: string;
        oldData?: any;
        newData?: any;
        actionUrl?: string;
    }
    metadata?: any;
}) {
    try {
        const { adminDb } = getAdminServices();
        if (!adminDb) return { success: false, message: 'DB Unavailable' };

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const resources = resourceSnap.data() as ResourceSettings;

        let TOKEN = (params.configOverride?.telegramBotToken || resources?.telegramBotToken || '').trim();
        let CHAT_ID = (params.chatId || params.configOverride?.telegramChatId || resources?.telegramChatId || '').toString().trim();
        const IS_ENABLED = resources?.isTelegramEnabled ?? true;

        if (!IS_ENABLED && !params.configOverride?.isTelegramEnabled && !params.bypassAutoCheck) {
            return { success: false, message: 'Telegram alerts are disabled.' };
        }

        // Check Module-Specific Toggle
        if (params.moduleId && !params.bypassAutoCheck) {
            const moduleConfigSnap = await adminDb.collection('settings').doc(`${params.moduleId}_config`).get();
            const moduleConfig = moduleConfigSnap.data();
            if (moduleConfig && moduleConfig.enableTelegramNotifications === false) {
                return { success: false, message: `Telegram notifications are disabled for the ${params.moduleId} module.` };
            }
        }

        let finalMessage = params.message || '';

        // Handle Rich Data if provided (Highest Priority)
        if (params.richData) {
            finalMessage = generateDetailedPayload({
                ...params.richData,
                isTelegram: true
            });
        }
        // Handle Template if provided (Secondary Priority)
        else if (params.templateId) {
            const template = await resolveMessageTemplate(adminDb, params.templateId);
            if (template) {
                finalMessage = interpolateTemplateText(template.body, params.variables);
            }
        }

        if (!TOKEN || !CHAT_ID) {
            console.log(`[SIMULATED TELEGRAM] Chat: ${CHAT_ID} | Content: ${finalMessage}`);
            return { success: true, message: 'Telegram simulated (keys missing).' };
        }

        // Ensure TOKEN doesn't start with 'bot' because we add it in the URL
        if (TOKEN.toLowerCase().startsWith('bot')) {
            TOKEN = TOKEN.substring(3);
        }

        if (!finalMessage) {
            const missingId = params.templateId || 'unknown';
            return { success: false, message: `Telegram Message content is empty. Template "${missingId}" was not found or has no body. Please go to Message Settings > Template Config and click "Restore Defaults" to seed templates.` };
        }

        const response = await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                chat_id: CHAT_ID,
                text: finalMessage,
                parse_mode: 'Markdown'
            })
        });

        let status: 'Sent' | 'Failed' = 'Sent';
        let error: string | undefined;

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            status = 'Failed';
            
            const telegramDesc = errData.description || response.statusText;
            if (telegramDesc.includes('chat not found')) {
                error = "Target Chat ID not found. Ensure the user has started a conversation with the bot.";
            } else if (telegramDesc.includes('Unauthorized')) {
                error = "Telegram Bot Token is invalid or revoked. Please check your Resource Settings.";
            } else if (telegramDesc.includes('Forbidden') || telegramDesc.includes('bot can\'t initiate conversation')) {
                error = "Telegram Authorization Required: Please open the bot on Telegram and click 'START' to enable notifications.";
            } else {
                error = `Telegram API Error: ${telegramDesc}`;
            }
        }

        // --- Persistent Logging ---
        try {
            const logRef = adminDb.collection('message_logs').doc();
            const cleanMetadata = params.metadata ? JSON.parse(JSON.stringify(params.metadata)) : {};
            
            const log: any = {
                id: logRef.id,
                recipient: CHAT_ID,
                content: finalMessage,
                type: 'Telegram',
                status,
                timestamp: Timestamp.now(),
                metadata: {
                    ...cleanMetadata,
                    moduleId: params.moduleId || cleanMetadata.moduleId || 'system'
                }
            };
            if (error) log.error = error;
            await logRef.set(log);
        } catch (logErr) {
            console.error('Failed to log Telegram message:', logErr);
        }

        if (status === 'Failed') {
            return { success: false, message: error || 'Failed to send Telegram message' };
        }

        return { success: true };
    } catch (e: any) {
        if (e.message?.includes('Forbidden') || e.message?.includes('initiate')) {
            console.warn(`[Telegram Delivery Warning] Skipped individual chatId ${params.chatId || 'unassigned'}. Reason: Individual must start bot interaction directly.`);
        } else {
            console.error('Telegram Action Error:', e);
        }
        return { success: false, message: e.message };
    }
}

/**
 * Fetch basic info about the Telegram Bot using the provided token.
 */
export async function getTelegramBotInfoAction(configOverride?: Partial<ResourceSettings>) {
    try {
        const { adminDb } = getAdminServices();
        if (!adminDb) return { success: false, message: 'DB Unavailable' };

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const resources = resourceSnap.data() as ResourceSettings;

        let TOKEN = (configOverride?.telegramBotToken || resources?.telegramBotToken || '').trim();
        if (!TOKEN) return { success: false, message: 'Bot Token missing.' };

        if (TOKEN.toLowerCase().startsWith('bot')) TOKEN = TOKEN.substring(3);

        const response = await fetch(`https://api.telegram.org/bot${TOKEN}/getMe`);
        const data = await response.json();

        if (data.ok) {
            return { 
                success: true, 
                data: {
                    id: data.result.id,
                    username: data.result.username,
                    name: data.result.first_name
                }
            };
        } else {
            return { success: false, message: data.description || 'Failed to fetch bot info' };
        }
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Send a Test WhatsApp Message
 */
export async function sendTestWhatsAppAction(to: string, configOverride?: Partial<ResourceSettings>) {
    const auth = await checkAuth('settings', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    return await sendWhatsAppCore({
        to,
        customMessage: '🧪 *BaitulMal Resource Test*\n\nThis is a diagnostic message to verify your WhatsApp API configuration.\n\n*Status:* Verified ✅\n*Timestamp:* ' + new Date().toLocaleString(),
        metadata: {
            moduleId: 'settings',
            userId: auth.user?.id || 'system'
        },
        configOverride,
        bypassAutoCheck: true // Test messages should always bypass the toggle
    });
}

/**
 * User-Specific Connectivity Test for WhatsApp
 */
export async function sendUserWhatsAppTestAction() {
    try {
        const { adminDb, adminAuth } = getAdminServices();
        if (!adminDb || !adminAuth) return { success: false, message: 'DB Unavailable' };

        const sessionCookie = cookies().get('__session')?.value;
        if (!sessionCookie) return { success: false, message: 'Unauthorized' };

        const decodedToken = await adminAuth.verifySessionCookie(sessionCookie);
        const userSnap = await adminDb.collection('users').doc(decodedToken.uid).get();
        if (!userSnap.exists) return { success: false, message: 'User Record Not Found' };
        
        const userData = userSnap.data() as UserProfile;
        if (!userData.phone) return { success: false, message: 'Phone Number Missing in Profile' };

        return await sendWhatsAppCore({
            to: userData.phone,
            customMessage: `🧪 *BaitulMal Connectivity Test*\n\nHello *${userData.name}*,\n\nYour WhatsApp connectivity is verified for system alerts.\n\n*Test OTP:* ${Math.floor(100000 + Math.random() * 900000)}\n\n*Status:* Success ✅`,
            metadata: {
                moduleId: 'user',
                userId: userData.id,
                type: 'connectivity_test'
            },
            bypassAutoCheck: true
        });
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * User-Specific Connectivity Test for Telegram
 */
export async function sendUserTelegramTestAction() {
    try {
        const { adminAuth, adminDb } = getAdminServices();
        if (!adminAuth || !adminDb) return { success: false, message: 'DB Unavailable' };
        const sessionCookie = cookies().get('__session')?.value || cookies().get('auth-token')?.value;
        if (!sessionCookie) return { success: false, message: 'Unauthorized' };

        // Verify either session cookie or ID token
        let decodedToken;
        try {
            decodedToken = await adminAuth.verifySessionCookie(sessionCookie);
        } catch (e) {
            decodedToken = await adminAuth.verifyIdToken(sessionCookie);
        }

        if (!decodedToken) return { success: false, message: 'Session Invalid' };

        // Identity Resolution (Unified Search)
        let userData: any = null;
        
        // 1. Try Users (Staff)
        const userSnap = await adminDb.collection('users').doc(decodedToken.uid).get();
        if (userSnap.exists) {
            userData = userSnap.data();
        }

        // 2. Try Donors
        if (!userData) {
            const donorSnap = await adminDb.collection('donors').doc(decodedToken.uid).get();
            if (donorSnap.exists) userData = donorSnap.data();
        }

        // 3. Try Beneficiaries
        if (!userData) {
            const benSnap = await adminDb.collection('beneficiaries').doc(decodedToken.uid).get();
            if (benSnap.exists) userData = benSnap.data();
        }

        if (!userData) return { success: false, message: 'Identity profile not found.' };
        if (!userData.telegramChatId) return { success: false, message: 'Telegram Chat ID not linked to your profile.' };

        return await sendTelegramAction({
            message: `🧪 *BaitulMal Telegram Connectivity Test*\n\nHello *${userData.name || 'User'}*,\n\nYour Telegram integration is verified.\n\n*Status:* Active ✅\n*Chat ID:* \`${userData.telegramChatId}\``,
            chatId: userData.telegramChatId,
            bypassAutoCheck: true,
            configOverride: {
                telegramBotToken: userData.customTelegramBotToken || undefined
            }
        });

    } catch (error: any) {
        console.error('sendUserTelegramTestAction error:', error);
        return { success: false, message: `System error during test: ${error.message || 'Unknown Error'}` };
    }
}

/**
 * Send a Donation Receipt via WhatsApp
 */
export async function sendDonationReceiptAction(donationId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('donations', 'read');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        const donationSnap = await adminDb.collection('donations').doc(donationId).get();
        if (!donationSnap.exists) return { success: false, message: 'Donation Not Found' };
        
        const donation = donationSnap.data() as any;
        if (!donation.donorPhone) return { success: false, message: 'Donor Phone Number Missing' };

        // Get Base URL from Firestore / request origin if available
        let configuredUrl: string | undefined;
        try {
            const resourceSnap = await adminDb.collection('settings').doc('resources').get();
            if (resourceSnap.exists) {
                configuredUrl = resourceSnap.data()?.baseUrl;
            }
        } catch (e) {}
        const baseUrl = await resolveServerBaseUrl(configuredUrl);

        const campaignId = donation.linkSplit?.[0]?.linkId?.replace('campaign_', '') || 'general';
        const receiptUrl = `${baseUrl}/campaign-public/${campaignId}/donations/${donationId}`;

        const primaryCaseId = donation.caseId || donation.linkSplit?.[0]?.caseId || donationId;

        return await sendWhatsAppAction({
            to: donation.donorPhone,
            templateId: 'donation_receipt',
            variables: {
                donorName: donation.donorName,
                amount: `₹${donation.amount.toFixed(2)}`,
                donationId: donationId,
                caseId: primaryCaseId,
                date: donation.donationDate,
                url: receiptUrl
            },
            metadata: {
                moduleId: 'donations',
                recordId: donationId,
                templateId: 'donation_receipt'
            }
        });
    } catch (e: any) {
        console.error('Failed to send donation receipt:', e);
        return { success: false, message: e.message };
    }
}

/**
 * Notify admins about a new Lead or Campaign
 */
export async function notifyNewInitiativeAction(type: 'lead' | 'campaign', id: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const collectionName = type === 'lead' ? 'leads' : 'campaigns';
        const snap = await adminDb.collection(collectionName).doc(id).get();
        if (!snap.exists) return { success: false, message: 'Record not found' };

        const data = snap.data() as any;
        
        // Get Base URL
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        let message = '';
        let templateId = '';
        let variables: any = {};

        if (type === 'lead') {
            message = `📍 *New Lead Entry (Registry)*\n*Name:* ${data.name}\n*Need:* ${data.purpose || 'General Assistance'}\n*Phone:* ${data.shopContact || 'N/A'}\n\nReview: ${baseUrl}/leads-members/${id}/summary`;
            templateId = 'lead_alert';
            variables = {
                adminName: 'Registry Admin',
                leadName: data.name,
                phone: data.shopContact || 'N/A',
                need: data.purpose || 'General Assistance',
                url: `${baseUrl}/leads-members/${id}/summary`
            };
        } else {
            message = `🚀 *New Campaign Launched*\n*Campaign:* ${data.name}\n*Target:* ₹${data.targetAmount}\n\nPortal: ${baseUrl}/campaign-members/${id}/summary`;
            templateId = 'campaign_milestone';
            variables = {
                campaignName: data.name,
                amount: '₹0 (New Entry)',
                percent: '0',
                url: `${baseUrl}/campaign-members/${id}/summary`
            };
        }

        const res = await dispatchNotificationToGroups({
            module: type === 'lead' ? 'leads' : 'campaigns',
            message,
            whatsappTemplate: {
                id: templateId,
                variables
            },
            richData: {
                title: type === 'lead' ? 'New Registry Lead' : 'New Initiative Launched',
                cause: data.description || 'Community Welfare Initiative',
                purpose: type === 'lead' ? (data.purpose || 'General Assistance') : (data.category || 'Humanitarian Aid'),
                newData: data,
                actionUrl: variables.url
            },
            metadata: { moduleId: type === 'lead' ? 'leads' : 'campaigns', recordId: id }
        });

        return { 
            success: res.success,
            message: `Alerts dispatched to ${res.sentCount} recipients/groups.`
        };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Dispatch a notification to all relevant Notification Groups
 */
export async function dispatchNotificationToGroups(params: {
    module: NotificationGroup['enabledModules'][number];
    message: string;
    whatsappTemplate?: {
        id: string;
        variables: Record<string, string>;
    };
    richData?: {
        title: string;
        cause: string;
        purpose: string;
        oldData?: any;
        newData?: any;
        actionUrl?: string;
    };
    metadata?: any;
    excludeUserIds?: string[];
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, sentCount: 0 };

    try {
        // 1. Fetch ALL groups and filter in memory to avoid missing index/field issues
        const allGroupsSnap = await adminDb.collection('notification_groups').get();
        
        const groups = allGroupsSnap.docs
            .map((doc: any) => doc.data() as NotificationGroup)
            .filter((g: any) => {
                // Check if group is active (default to true if missing for backward compatibility)
                const isActive = g.isActive !== false;
                // Check if module is enabled
                const hasModule = Array.isArray(g.enabledModules) && g.enabledModules.includes(params.module);
                return isActive && hasModule;
            });

        if (groups.length === 0) {
            console.log(`No active notification groups found for module: ${params.module}`);
            return { success: true, sentCount: 0 };
        }

        let sentCount = 0;

        for (const group of groups) {
            if (group.type === 'Telegram') {
                if (group.channelType === 'Group' && group.targetId) {
                    await sendTelegramAction({ message: params.message, chatId: group.targetId, bypassAutoCheck: true, richData: params.richData });
                    sentCount++;
                } else if (group.channelType === 'Individual') {
                    if (!group.memberIds || group.memberIds.length === 0) continue;
                    
                    const filteredMemberIds = group.memberIds.filter((id: string) => !params.excludeUserIds?.includes(id));
                    if (filteredMemberIds.length === 0) continue;

                    const { FieldPath } = require('firebase-admin/firestore');
                    
                    const memberConfigs: Array<{ chatId: string; token?: string }> = [];
                    const chunkSize = 10;
                    for (let i = 0; i < filteredMemberIds.length; i += chunkSize) {
                        const chunk = filteredMemberIds.slice(i, i + chunkSize);
                        const membersSnap = await adminDb.collection('users')
                            .where(FieldPath.documentId(), 'in', chunk)
                            .get();
                        
                        membersSnap.docs.forEach((doc: any) => {
                            const data = doc.data() as UserProfile;
                            if (data.telegramChatId) {
                                memberConfigs.push({ 
                                    chatId: data.telegramChatId, 
                                    token: data.customTelegramBotToken 
                                });
                            }
                        });
                    }

                    for (const config of memberConfigs) {
                        await sendTelegramAction({ 
                            message: params.message, 
                            chatId: config.chatId, 
                            bypassAutoCheck: true, 
                            richData: params.richData,
                            configOverride: config.token ? { telegramBotToken: config.token } : undefined
                        });
                        sentCount++;
                    }
                }
            } else if (group.type === 'WhatsApp') {
                if (group.channelType === 'Group' && group.targetId) {
                    await sendWhatsAppAction({
                        to: group.targetId,
                        templateId: params.whatsappTemplate?.id,
                        variables: params.whatsappTemplate?.variables,
                        customMessage: params.whatsappTemplate || params.richData ? undefined : params.message,
                        metadata: params.metadata,
                        bypassAutoCheck: true,
                        richData: params.richData
                    });
                    sentCount++;
                } else if (group.channelType === 'Individual') {
                    if (!group.memberIds || group.memberIds.length === 0) continue;
                    
                    const filteredMemberIds = group.memberIds.filter((id: string) => !params.excludeUserIds?.includes(id));
                    if (filteredMemberIds.length === 0) continue;

                    const { FieldPath } = require('firebase-admin/firestore');
                    
                    // Fetch member phone numbers using document IDs safely
                    // Batch query if more than 10 members (in operator limit)
                    const memberPhones: string[] = [];
                    const chunkSize = 10;
                    for (let i = 0; i < filteredMemberIds.length; i += chunkSize) {
                        const chunk = filteredMemberIds.slice(i, i + chunkSize);
                        const membersSnap = await adminDb.collection('users')
                            .where(FieldPath.documentId(), 'in', chunk)
                            .get();
                        
                        membersSnap.docs.forEach((doc: any) => {
                            const p = (doc.data() as UserProfile).phone;
                            if (p && p.length >= 10) memberPhones.push(p);
                        });
                    }

                    for (const phone of memberPhones) {
                        await sendWhatsAppAction({
                            to: phone,
                            templateId: params.whatsappTemplate?.id,
                            variables: params.whatsappTemplate?.variables,
                            customMessage: params.whatsappTemplate || params.richData ? undefined : params.message,
                            metadata: params.metadata,
                            bypassAutoCheck: true, // Staff alerts bypass the "isAutoWhatsAppEnabled" toggle if coming via group
                            richData: params.richData
                        });
                        sentCount++;
                    }
                }
            }
        }

        return { success: true, sentCount };
    } catch (error) {
        console.error('Dispatch Notification Error:', error);
        return { success: false, sentCount: 0 };
    }
}

/**
 * Delete specific message logs
 */
export async function deleteMessageLogsAction(logIds: string[]) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('messages', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        const batch = adminDb.batch();
        logIds.forEach(id => {
            batch.delete(adminDb.collection('message_logs').doc(id));
        });
        await batch.commit();
        return { success: true, message: `${logIds.length} records purged.` };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Retry a failed message
 */
export async function retryMessageAction(logId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('messages', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        const logSnap = await adminDb.collection('message_logs').doc(logId).get();
        if (!logSnap.exists) return { success: false, message: 'Log record not found.' };

        const log = logSnap.data() as MessageLog;
        
        if (log.type === 'WhatsApp') {
            return await sendWhatsAppAction({
                to: log.recipient,
                customMessage: log.content,
                metadata: { ...log.metadata, retriedFrom: logId },
                bypassAutoCheck: true
            });
        } else {
            return await sendTelegramAction({
                chatId: log.recipient,
                message: log.content,
                metadata: { ...log.metadata, retriedFrom: logId },
                bypassAutoCheck: true
            });
        }
    } catch (e: any) {
        return { success: false, message: `Retry failed: ${e.message}` };
    }
}

/**
 * Clear all message logs (Bulk Cleanup)
 */
export async function clearAllMessageLogsAction() {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    const auth = await checkAuth('messages', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    try {
        // We delete in batches to avoid timeout
        const logs = await adminDb.collection('message_logs').limit(100).get();
        if (logs.empty) return { success: true, message: 'Log database is already clean.' };

        const batch = adminDb.batch();
        logs.docs.forEach((doc: any) => batch.delete(doc.ref));
        await batch.commit();
        return { success: true, message: 'Initial batch of 100 logs cleared. Repeat if necessary for large datasets.' };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Notify about Lead operations (Create, Update)
 */
export async function notifyLeadAction(leadId: string, templateId: 'lead_created' | 'lead_updated', extra?: { actionType?: string, summary?: string, oldData?: any, newData?: any }) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const leadSnap = await adminDb.collection('leads').doc(leadId).get();
        if (!leadSnap.exists) return { success: false, message: 'Lead not found' };
        const data = leadSnap.data() as any;

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        const variables: Record<string, string> = {
            id: leadId,
            name: data.name,
            purpose: data.purpose || 'General Assistance',
            purposeDetails: data.purposeDetails || 'Community Support',
            category: data.category || '',
            subCategory: data.subCategory || '',
            targetAmount: (data.targetAmount || 0).toString(),
            requiredAmount: (data.requiredAmount || 0).toString(),
            receivedAmount: (data.collectedAmount || 0).toString(),
            phone: data.shopContact || 'N/A',
            status: data.status,
            url: `${baseUrl}/leads-members/${leadId}/summary`,
            actionType: extra?.actionType || 'Record Modification',
            summary: extra?.summary || 'Data integrity update',
            description: data.description || 'No description provided'
        };

        const res = await dispatchNotificationToGroups({
            module: 'leads',
            message: `🔄 *Lead Update: ${variables.name}*\n*Action:* ${variables.actionType}\n*Purpose:* ${variables.purpose}\n*Details:* ${variables.description}\n\nReview: ${variables.url}`,
            whatsappTemplate: {
                id: templateId,
                variables
            },
            richData: {
                title: templateId === 'lead_created' ? 'New Lead Registered' : 'Lead Modification Alert',
                cause: variables.description,
                purpose: variables.purpose,
                oldData: extra?.oldData,
                newData: extra?.newData || data,
                actionUrl: variables.url
            },
            metadata: { moduleId: 'leads', recordId: leadId, templateId }
        });

        await notifyAdminUsersInAppAction({
            title: templateId === 'lead_created' ? 'New Lead Registered' : 'Lead Record Updated',
            body: `${variables.name} (${variables.purpose}) - ${extra?.summary || 'Record modified'}`,
            module: 'leads',
            linkUrl: `/leads-members?id=${leadId}`
        });

        return res;
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Notify about Campaign operations
 */
export async function notifyCampaignAction(campaignId: string, templateId: 'campaign_created' | 'campaign_milestone' | 'campaign_updated', extra?: { actionType?: string, summary?: string, oldData?: any, newData?: any }) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const campSnap = await adminDb.collection('campaigns').doc(campaignId).get();
        if (!campSnap.exists) return { success: false, message: 'Campaign not found' };
        const data = campSnap.data() as any;

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        const collected = data.collectedAmount || 0;
        const target = data.targetAmount || 1; // avoid div by zero
        const percent = Math.round((collected / target) * 100);

        const variables: Record<string, string> = {
            id: campaignId,
            name: data.name,
            campaignName: data.name,
            category: data.category || '',
            targetAmount: target.toString(),
            amount: collected.toString(),
            remainingAmount: (target - collected).toString(),
            startDate: data.startDate || '',
            endDate: data.endDate || '',
            purpose: data.category || 'Humanitarian Aid',
            percent: percent.toString(),
            url: `${baseUrl}/campaign-members/${campaignId}/summary`,
            actionType: extra?.actionType || 'Initiative Update',
            summary: extra?.summary || 'Record synchronization',
            description: data.description || 'Organization Relief Campaign'
        };

        const res = await dispatchNotificationToGroups({
            module: 'campaigns',
            message: `📈 *Campaign Update: ${variables.name}*\n*Action:* ${variables.actionType}\n*Purpose:* ${variables.purpose}\n*Details:* ${variables.description}\n\nPortal: ${variables.url}`,
            whatsappTemplate: {
                id: templateId === 'campaign_updated' ? 'campaign_created' : templateId,
                variables
            },
            richData: {
                title: templateId === 'campaign_created' ? 'New Campaign Launched' : templateId === 'campaign_updated' ? 'Campaign Record Updated' : 'Campaign Milestone Alert',
                cause: variables.description,
                purpose: variables.purpose,
                oldData: extra?.oldData,
                newData: extra?.newData || data,
                actionUrl: variables.url
            },
            metadata: { moduleId: 'campaigns', recordId: campaignId, templateId }
        });

        await notifyAdminUsersInAppAction({
            title: templateId === 'campaign_created' ? 'New Campaign Launched' : templateId === 'campaign_updated' ? 'Campaign Record Updated' : 'Campaign Milestone Alert',
            body: `${variables.name} (${variables.purpose}) - ${extra?.summary || 'Record modified'}`,
            module: 'campaigns',
            linkUrl: `/campaign-members?id=${campaignId}`
        });

        return res;
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Notify internal about Donation Verification
 */
export async function notifyDonationVerifiedAction(donationId: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const donSnap = await adminDb.collection('donations').doc(donationId).get();
        if (!donSnap.exists) return { success: false, message: 'Donation not found' };
        const data = donSnap.data() as any;

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        const variables: Record<string, string> = {
            donationId,
            donationType: data.donationType || 'Sadaqah',
            amount: `₹${data.amount?.toLocaleString('en-IN') || '0'}`,
            donorName: data.donorName || 'Anonymous',
            linkName: data.linkName || 'General Fund',
            linkId: data.linkId || 'general',
            url: `${baseUrl}/donations/receipt/${donationId}`
        };

        // 1. Send Receipt to Donor (if phone available)
        if (data.donorPhone && data.donorPhone.length >= 10) {
            try {
                await sendWhatsAppAction({
                    to: data.donorPhone,
                    templateId: 'donation_receipt',
                    variables,
                    metadata: { moduleId: 'donations', recordId: donationId, templateId: 'donation_receipt' },
                    bypassAutoCheck: true
                });
            } catch (donorErr) {
                console.error('Failed to send receipt to donor:', donorErr);
            }
        }

        // 2. Dispatch to internal groups
        await dispatchNotificationToGroups({
            module: 'donations',
            message: `✅ *Donation Verified*\n*Donor:* ${variables.donorName}\n*Amount:* ${variables.amount}\n*Allocated:* ${variables.linkName}\n\nView: ${variables.url}`,
            whatsappTemplate: {
                id: 'donation_verified_internal',
                variables
            },
            richData: {
                title: 'Donation Successfully Verified',
                cause: `Contribution to ${variables.linkName}`,
                purpose: 'Donation Fulfillment',
                newData: data,
                actionUrl: variables.url
            },
            metadata: { moduleId: 'donations', recordId: donationId, templateId: 'donation_verified_internal' }
        });

        return { success: true };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}

/**
 * Notify about Beneficiary status changes
 */
export async function notifyBeneficiaryStatusAction(beneficiaryId: string, status: string, initiativeId?: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const benSnap = await adminDb.collection('beneficiaries').doc(beneficiaryId).get();
        if (!benSnap.exists) return { success: false, message: 'Beneficiary not found' };
        const data = benSnap.data() as any;

        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        const variables: Record<string, string> = {
            beneficiaryName: data.name,
            initiativeName: data.initiativeName || 'Registry Initiative',
            status: status,
            itemName: data.itemName || 'Direct Assistance',
            itemCategory: data.itemCategory || 'General',
            url: `${baseUrl}/beneficiaries`
        };

        const phone = data.phone;
        const telegramId = data.telegramChatId;
        const customBotToken = data.customTelegramBotToken;

        let whatsappRes = null;
        if (phone && phone.length >= 10) {
            whatsappRes = await sendWhatsAppAction({
                to: phone,
                templateId: 'beneficiary_status_changed',
                variables,
                metadata: { moduleId: 'beneficiaries', recordId: beneficiaryId, templateId: 'beneficiary_status_changed' },
                bypassAutoCheck: false,
                moduleId: 'beneficiary',
                richData: {
                    title: 'Assistance Case Update',
                    cause: variables.itemName,
                    purpose: variables.itemCategory,
                    newData: data,
                    actionUrl: variables.url
                }
            });
        }

        let telegramRes = null;
        if (telegramId) {
            telegramRes = await sendTelegramAction({
                chatId: telegramId,
                templateId: 'beneficiary_status_changed',
                variables,
                metadata: { moduleId: 'beneficiaries', recordId: beneficiaryId },
                bypassAutoCheck: false,
                moduleId: 'beneficiary',
                configOverride: customBotToken ? { telegramBotToken: customBotToken } : undefined,
                richData: {
                    title: 'Assistance Case Update',
                    cause: variables.itemName,
                    purpose: variables.itemCategory,
                    newData: data,
                    actionUrl: variables.url
                }
            });
        }

        return whatsappRes || telegramRes || { success: false, message: 'No valid contact method found for beneficiary.' };
    } catch (e: any) {
        return { success: false, message: e.message };
    }
}
/**
 * Notify internal groups about a finalized Approval with full details
 */
export async function notifyApprovalFinalizedAction(params: {
    module: string;
    targetId: string;
    requestedBy: string;
    approvedBy: string;
    changes: { field: string; old: any; new: any }[];
    description: string;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        // 1. Format changes into a readable string
        let changeDetails = '';
        if (params.changes.length > 0) {
            changeDetails = params.changes.map(c => {
                const oldVal = typeof c.old === 'object' ? 'Record Detail' : (c.old || 'None');
                const newVal = typeof c.new === 'object' ? 'Record Detail' : (c.new || 'None');
                return `• *${c.field}:* ${oldVal} → ${newVal}`;
            }).join('\n');
        } else {
            changeDetails = '• No specific field changes detected (Data synchronization).';
        }

        // 2. Fetch Initiative Statistics for high-impact modules
        let statsInfo = '';
        if (params.module === 'donations' || params.module === 'beneficiaries' || params.module === 'campaigns' || params.module === 'leads') {
            try {
                // Try to find the associated campaign or lead
                const donSnap = await adminDb.collection('donations').doc(params.targetId).get();
                const don = donSnap.data();
                
                let linkId = params.targetId;
                let linkType = params.module === 'leads' ? 'leads' : 'campaigns';
                
                if (don && don.linkId) {
                    linkId = don.linkId;
                    linkType = don.linkType === 'lead' ? 'leads' : 'campaigns';
                }

                const moduleSnap = await adminDb.collection(linkType).doc(linkId).get();
                if (moduleSnap.exists) {
                    const m = moduleSnap.data() as any;
                    const target = Number(m.targetAmount || 0);
                    const collected = Number(m.collectedAmount || 0);
                    const percent = target > 0 ? Math.round((collected / target) * 100) : 0;
                    statsInfo = `\n📊 *Initiative Snapshot:*\n` +
                        `• Progress: ${percent}%\n` +
                        `• Raised: ₹${collected.toLocaleString('en-IN')}\n` +
                        `• Target: ₹${target.toLocaleString('en-IN')}`;
                }
            } catch (e) {}
        }

        const targetCaseId = (params.changes.find(c => c.field === 'caseId')?.new) || (params as any).caseId || params.targetId;

        const message = `🏛️ *Organization Registry Updated*\n\n` +
            `*Action:* Final Approval Granted\n` +
            `*Module:* ${params.module.toUpperCase()}\n` +
            `*Case / Record ID:* ${targetCaseId}\n` +
            `*Description:* ${params.description}\n\n` +
            `🔄 *Modifications:*\n${changeDetails}\n` +
            `${statsInfo}\n\n` +
            `👤 *Requested By:* ${params.requestedBy}\n` +
            `⚖️ *Approved By:* ${params.approvedBy}\n` +
            `⏰ *Finalized:* ${new Date().toLocaleString('en-IN')}\n\n` +
            `🔗 Manage Record: ${baseUrl}/${params.module}/${params.targetId}`;

        return await dispatchNotificationToGroups({
            module: params.module as any,
            message,
            metadata: { 
                moduleId: params.module, 
                recordId: params.targetId,
                type: 'approval_finalized'
            }
        });

    } catch (e: any) {
        console.error('Failed to notify approval finalized:', e);
        return { success: false, message: e.message };
    }
}


/**
 * Notify internal groups about a Verification Step (Request, Partial Approval, or Rejection)
 */
export async function notifyVerificationUpdateAction(params: {
    request: PendingVerification;
    action: 'REQUEST' | 'APPROVE' | 'REJECT';
    performedBy: { id: string; name: string };
    reason?: string;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        const { request, action, performedBy } = params;
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const baseUrl = await resolveServerBaseUrl(resourceSnap.data()?.baseUrl);

        // 1. Format Approver Board
        const approverBoard = (request.assignedVerifiers || []).map(v => {
            let icon = '⏳';
            if (v.status === 'Approved') icon = '✅';
            if (v.status === 'Rejected') icon = '❌';
            
            // Safe Date Parsing
            let dateStr = '';
            if (v.updatedAt) {
                const dateObj = v.updatedAt.toDate ? v.updatedAt.toDate() : new Date(v.updatedAt);
                if (!isNaN(dateObj.getTime())) {
                    dateStr = ` (${dateObj.toLocaleDateString()})`;
                }
            }
            return `• ${v.name}: ${icon}${dateStr}`;
        }).join('\n');

        // 2. Fetch Module Statistics (if Donation or Beneficiary)
        let statsInfo = '';
        if (request.module === 'donations' || request.module === 'beneficiaries') {
            try {
                // Determine actual collection from targetCollection path
                let linkType = 'campaigns';
                if (request.targetCollection.includes('leads')) linkType = 'leads';
                else if (request.targetCollection.includes('campaigns')) linkType = 'campaigns';
                
                // For sub-collections (like campaigns/ID/beneficiaries), get the parent ID
                const pathParts = request.targetCollection.split('/');
                const linkId = pathParts.length > 1 ? pathParts[1] : request.targetId;
                
                const moduleSnap = await adminDb.collection(linkType).doc(linkId).get();
                if (moduleSnap.exists) {
                    const m = moduleSnap.data() as any;
                    const target = Number(m.targetAmount || 0);
                    const collected = Number(m.raisedAmount || 0);
                    const percent = target > 0 ? Math.round((collected / target) * 100) : 0;
                    statsInfo = `\n📊 *Initiative Stats:*\n` +
                        `• Progress: ${percent}%\n` +
                        `• Raised: ₹${collected.toLocaleString()}\n` +
                        `• Target: ₹${target.toLocaleString()}`;
                }
            } catch (e) {}
        }

        // 3. Format Changes (for Approvals/Requests)
        let changeSummary = '';
        if (action !== 'REJECT') {
            const changes = generateChanges(request.originalValue, request.newValue);
            if (changes.length > 0) {
                changeSummary = `\n🔄 *Changes Detected:*\n` + changes.map(c => {
                    const oldV = typeof c.old === 'object' ? 'OBJ' : (c.old || 'None');
                    const newV = typeof c.new === 'object' ? 'OBJ' : (c.new || 'None');
                    return `• ${c.field}: ${oldV} → ${newV}`;
                }).join('\n');
            }
        }

        // 4. Construct Header
        let header = '🔔 *New Verification Request*';
        if (action === 'APPROVE') header = '🟡 *Partial Approval Recorded*';
        if (action === 'REJECT') header = '🔴 *Modification Rejected*';

        const createdAtDate = (request.createdAt as any)?.toDate ? (request.createdAt as any).toDate() : new Date(request.createdAt as any);
        const dateString = !isNaN(createdAtDate.getTime()) ? createdAtDate.toLocaleDateString() : 'Unknown';

        const targetCaseId = (request.newValue as any)?.caseId || (request.originalValue as any)?.caseId || request.targetId;

        const message = `${header}\n\n` +
            `*Module:* ${request.module.toUpperCase()}\n` +
            `*Case / Record ID:* ${targetCaseId}\n` +
            `*Request Date:* ${dateString}\n` +
            `*Description:* ${request.description || 'Data update'}\n` +
            (params.reason ? `*Reason:* ${params.reason}\n` : '') +
            `${changeSummary}\n` +
            `${statsInfo}\n\n` +
            `⚖️ *Approval Board:* (Total ${(request.assignedVerifiers || []).length})\n${approverBoard}\n\n` +
            `👤 *Action By:* ${performedBy.name}\n` +
            `🔗 Review: ${baseUrl}/verifications?requestId=${request.id}`;

        return await dispatchNotificationToGroups({
            module: request.module as any,
            message,
            metadata: { 
                moduleId: request.module, 
                recordId: request.targetId,
                requestId: request.id,
                type: `verification_${action.toLowerCase()}`
            },
            excludeUserIds: [performedBy.id]
        });
    } catch (e: any) {
        console.error('Failed to notify verification update:', e);
        return { success: false, message: e.message };
    }
}

/**
 * Core function to send an email using SMTP
 */
async function sendEmailCore(params: {
    to: string;
    subject: string;
    body: string;
    html?: string;
    configOverride?: Partial<ResourceSettings>;
    metadata?: any;
    bypassAutoCheck?: boolean;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        // Fetch configuration (Firestore Settings > Resources with env fallback)
        const resourceSnap = await adminDb.collection('settings').doc('resources').get();
        const storedConfig = (resourceSnap.data() || {}) as Partial<ResourceSettings>;
        const config = {
            ...storedConfig,
            smtpHost: storedConfig.smtpHost || process.env.SMTP_HOST || '',
            smtpPort: storedConfig.smtpPort || Number(process.env.SMTP_PORT || 587),
            smtpUser: storedConfig.smtpUser || process.env.SMTP_USER || '',
            smtpPass: storedConfig.smtpPass || process.env.SMTP_PASS || '',
            fromName: storedConfig.fromName || process.env.SMTP_FROM_NAME || 'BaitulMal Alerts',
            fromEmail: storedConfig.fromEmail || process.env.SMTP_FROM_EMAIL || '',
            ...params.configOverride,
        };

        if (!params.bypassAutoCheck && !config.isEmailEnabled) {
            return { success: false, message: 'Email Service is globally disabled.' };
        }

        if (!config.smtpHost || !config.smtpUser || !config.smtpPass) {
            return { success: false, message: 'SMTP configuration is incomplete.' };
        }

        const transporter = nodemailer.createTransport({
            host: config.smtpHost,
            port: Number(config.smtpPort) || 587,
            secure: Number(config.smtpPort) === 465,
            auth: {
                user: config.smtpUser,
                pass: config.smtpPass
            }
        });

        const info = await transporter.sendMail({
            from: `"${config.fromName || 'BaitulMal Alerts'}" <${config.fromEmail || config.smtpUser}>`,
            to: params.to,
            subject: params.subject,
            text: params.body,
            html: params.html || params.body.replace(/\n/g, '<br>')
        });

        // Log the message
        await adminDb.collection('message_logs').add({
            recipient: params.to,
            content: `Subject: ${params.subject}\n\n${params.body}`,
            type: 'Email',
            status: 'Sent',
            timestamp: FieldValue.serverTimestamp(),
            metadata: params.metadata || {}
        } as MessageLog);

        return { success: true, messageId: info.messageId };
    } catch (e: any) {
        console.error('Email dispatch failed:', e);
        
        // Log failure
        await adminDb.collection('message_logs').add({
            recipient: params.to,
            content: `Subject: ${params.subject}\n\n${params.body}`,
            type: 'Email',
            status: 'Failed',
            error: e.message,
            timestamp: FieldValue.serverTimestamp(),
            metadata: params.metadata || {}
        } as MessageLog);

        return { success: false, message: e.message };
    }
}

/**
 * Public action for sending email via templates or direct message
 */
export async function sendEmailAction(params: {
    to: string;
    subject?: string;
    body?: string;
    templateId?: string;
    variables?: Record<string, string>;
    metadata?: any;
    configOverride?: Partial<ResourceSettings>;
    bypassAutoCheck?: boolean;
}) {
    let finalSubject = params.subject || '';
    let finalBody = params.body || '';

    if (params.templateId) {
        const { adminDb } = getAdminServices();
        if (adminDb) {
            const template = await resolveMessageTemplate(adminDb, params.templateId);
            if (template) {
                finalSubject = interpolateTemplateText(template.subject || 'Notification', params.variables);
                finalBody = interpolateTemplateText(template.body, params.variables);
            }
        }
    }

    if (!finalBody) return { success: false, message: 'Message content is empty.' };

    return await sendEmailCore({
        to: params.to,
        subject: finalSubject || 'Organization Alert',
        body: finalBody,
        configOverride: params.configOverride,
        metadata: params.metadata,
        bypassAutoCheck: params.bypassAutoCheck
    });
}

/**
 * Dispatcher for Multi-Channel notifications
 */
export async function sendMultiChannelNotificationAction(params: {
    userId: string;
    templateId: string;
    variables?: Record<string, string>;
    metadata?: any;
    bypassAutoCheck?: boolean;
}) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return { success: false, message: 'DB Unavailable' };

    try {
        // 1. Fetch User Profile
        let userSnap = await adminDb.collection('users').doc(params.userId).get();
        if (!userSnap.exists) {
            userSnap = await adminDb.collection('donors').doc(params.userId).get();
        }
        if (!userSnap.exists) {
            userSnap = await adminDb.collection('beneficiaries').doc(params.userId).get();
        }

        if (!userSnap.exists) return { success: false, message: 'Target user profile not found.' };
        const user = userSnap.data() as UserProfile;

        // 2. Fetch Template (falling back to built-in default template if unseeded)
        const template = await resolveMessageTemplate(adminDb, params.templateId);
        if (!template) return { success: false, message: `Template "${params.templateId}" not found. Please seed defaults in Message Settings.` };

        const results: any[] = [];

        // 3. Dispatch via WhatsApp if enabled
        if (user.phone && (user.whatsappNotificationsEnabled !== false)) {
            results.push(await sendWhatsAppAction({
                to: user.phone,
                templateId: params.templateId,
                variables: params.variables,
                metadata: { ...params.metadata, channel: 'WhatsApp' },
                bypassAutoCheck: params.bypassAutoCheck
            }));
        }

        // 4. Dispatch via Telegram if enabled
        if (user.telegramChatId && (user.notificationsEnabled !== false)) {
            results.push(await sendTelegramAction({
                templateId: params.templateId,
                variables: params.variables,
                chatId: user.telegramChatId,
                configOverride: user.customTelegramBotToken ? { telegramBotToken: user.customTelegramBotToken } : undefined,
                metadata: { ...params.metadata, channel: 'Telegram' },
                bypassAutoCheck: params.bypassAutoCheck
            }));
        }

        // 5. Dispatch via Email if enabled
        if (user.email && !user.email.includes('@donor.demo.local')) {
            results.push(await sendEmailAction({
                to: user.email,
                templateId: params.templateId,
                variables: params.variables,
                metadata: { ...params.metadata, channel: 'Email' },
                bypassAutoCheck: params.bypassAutoCheck
            }));
        }

        const successCount = results.filter(r => r.success).length;
        return { 
            success: successCount > 0, 
            message: `Dispatched via ${successCount}/${results.length} active channels.`,
            details: results 
        };

    } catch (e: any) {
        console.error('Multi-channel dispatch failed:', e);
        return { success: false, message: e.message };
    }
}

/**
 * Diagnostic Email Test
 */
export async function sendTestEmailAction(to: string, configOverride?: Partial<ResourceSettings>) {
    const auth = await checkAuth('settings', 'update');
    if (!auth.isAuthorized) return { success: false, message: 'Unauthorized' };

    return await sendEmailCore({
        to,
        subject: '🧪 BaitulMal SMTP Diagnostic',
        body: `This is a test message to verify your SMTP configuration.\n\nStatus: Online ✅\nTimestamp: ${new Date().toLocaleString()}\n\nIf you received this, your email service is correctly configured.`,
        configOverride,
        metadata: {
            moduleId: 'settings',
            userId: auth.user?.id || 'system',
            type: 'diagnostic_test'
        },
        bypassAutoCheck: true
    });
}

/**
 * Search users for messaging tests across all collections
 */
export async function searchMessagingUsersAction(query: string) {
    const { adminDb } = getAdminServices();
    if (!adminDb) return [];

    try {
        const q = query.trim().toLowerCase();
        if (q.length < 2) return [];

        // Fetch from all 3 main identity collections
        const [usersSnap, donorsSnap, benSnap] = await Promise.all([
            adminDb.collection('users').limit(20).get(),
            adminDb.collection('donors').limit(20).get(),
            adminDb.collection('beneficiaries').limit(20).get()
        ]);

        const allUsers: any[] = [];
        const seenIds = new Set();

        const processSnap = (snap: any, role: string) => {
            snap.forEach((doc: any) => {
                const data = doc.data();
                const id = doc.id;
                if (seenIds.has(id)) return;

                const name = (data.name || '').toLowerCase();
                const phone = (data.phone || '').toLowerCase();
                const email = (data.email || '').toLowerCase();

                if (name.includes(q) || phone.includes(q) || email.includes(q)) {
                    allUsers.push({
                        id,
                        name: data.name,
                        phone: data.phone,
                        email: data.email,
                        telegramChatId: data.telegramChatId,
                        role: data.role || role,
                        customTelegramBotToken: data.customTelegramBotToken
                    });
                    seenIds.add(id);
                }
            });
        };

        processSnap(usersSnap, 'Member');
        processSnap(donorsSnap, 'Donor');
        processSnap(benSnap, 'Beneficiary');

        return allUsers.slice(0, 10);
    } catch (e) {
        console.error('User search failed:', e);
        return [];
    }
}

/**
 * Generates a Firebase Password Reset code on the server, rewrites the link to our
 * active custom domain `/auth/action` handler (eliminating generic `*.firebaseapp.com` URLs),
 * and dispatches a branded email via configured SMTP. If SMTP is unavailable, instructs
 * the caller to fall back cleanly to Firebase Auth with the branded continue URL.
 */
export async function sendPasswordResetEmailCustomAction(email: string, continuePath = '/login') {
    const cleanEmail = (email || '').trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { success: false, fallbackToFirebase: false, message: 'Please provide a valid email address.' };
    }

    const { adminAuth, adminDb } = getAdminServices();
    if (!adminDb || !adminAuth) {
        return { success: false, fallbackToFirebase: true, continueUrl: continuePath, message: 'Server auth unavailable.' };
    }

    try {
        const [resourceSnap, brandingSnap] = await Promise.all([
            adminDb.collection('settings').doc('resources').get(),
            adminDb.collection('settings').doc('branding').get(),
        ]);

        const resources = resourceSnap.data() as ResourceSettings | undefined;
        const branding = brandingSnap.data() as any;
        const orgName = branding?.name || 'Baitulmal Samajik Sanstha (Solapur)';
        const baseUrl = await resolveServerBaseUrl(resources?.baseUrl);
        const safePath = continuePath.startsWith('/') ? continuePath : `/${continuePath}`;
        const continueUrl = `${baseUrl}${safePath}`;

        // Call without actionCodeSettings so Firebase never rejects localhost / custom domains
        // before we rewrite the oobCode link onto our own branded /auth/action route.
        const rawFirebaseLink = await adminAuth.generatePasswordResetLink(cleanEmail);

        const parsedLink = new URL(rawFirebaseLink);
        const oobCode = parsedLink.searchParams.get('oobCode');
        if (!oobCode) {
            return { success: false, fallbackToFirebase: true, continueUrl, message: 'Could not extract reset token.' };
        }

        const apiKey = parsedLink.searchParams.get('apiKey') || process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '';
        const customResetUrl = `${baseUrl}/__/auth/action?mode=resetPassword&oobCode=${encodeURIComponent(oobCode)}${apiKey ? `&apiKey=${encodeURIComponent(apiKey)}` : ''}&lang=en&continueUrl=${encodeURIComponent(continueUrl)}`;

        // Best-effort recipient name lookup
        let displayName = 'Member';
        const userByEmail = await adminDb.collection('users').where('email', '==', cleanEmail).limit(1).get().catch(() => null);
        if (userByEmail && !userByEmail.empty) {
            displayName = userByEmail.docs[0].data()?.name || displayName;
        }

        const subject = `Reset Your Password - ${orgName}`;
        const plainBody =
            `Assalamualaikum ${displayName},\n\n` +
            `We received a request to reset the password for your ${orgName} account (${cleanEmail}).\n\n` +
            `Reset your password using the link below:\n${customResetUrl}\n\n` +
            `After updating your password, you will be redirected back to Sign In (${continueUrl}).\n\n` +
            `If you did not request this, you can safely ignore this email.`;

        const htmlBody = `
            <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden; color: #0f172a;">
                <div style="background: #14532d; color: #ffffff; padding: 20px 24px;">
                    <h2 style="margin: 0; font-size: 18px;">${orgName}</h2>
                    <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">Password Reset Instructions</p>
                </div>
                <div style="padding: 24px; background: #ffffff;">
                    <p style="margin-top: 0;">Assalamualaikum <strong>${displayName}</strong>,</p>
                    <p style="line-height: 1.6; color: #334155;">We received a request to reset the password for your account (<strong>${cleanEmail}</strong>).</p>
                    <p style="margin: 24px 0; text-align: center;">
                        <a href="${customResetUrl}" style="display: inline-block; background: #15803d; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 10px;">
                            Reset Password Now
                        </a>
                    </p>
                    <p style="font-size: 12px; color: #64748b; word-break: break-all;">Or copy and paste this link into your browser:<br/><a href="${customResetUrl}" style="color: #15803d;">${customResetUrl}</a></p>
                    <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
                    <p style="font-size: 12px; color: #64748b; margin-bottom: 0;">If you did not request this password reset, you can safely ignore this message.</p>
                </div>
            </div>
        `;

        const emailRes = await sendEmailCore({
            to: cleanEmail,
            subject,
            body: plainBody,
            html: htmlBody,
            bypassAutoCheck: true,
            metadata: { type: 'password_reset', moduleId: 'auth' },
        });

        if (emailRes.success) {
            return { success: true, customUrlUsed: true, resetUrl: customResetUrl, continueUrl };
        }

        // SMTP not configured yet -> fallback cleanly to Firebase Auth with branded continueUrl
        return {
            success: false,
            fallbackToFirebase: true,
            continueUrl,
            message: emailRes.message || 'SMTP not configured.',
        };
    } catch (error: any) {
        if (error?.code === 'auth/user-not-found') {
            return { success: false, fallbackToFirebase: false, message: 'No user account found with this email address.' };
        }
        return {
            success: false,
            fallbackToFirebase: true,
            continueUrl: continuePath,
            message: error?.message || 'Failed to generate custom reset email.',
        };
    }
}
