import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../theme/cafeTheme';
import apiClient from '../services/apiClient';
import { toast } from '../services/cafeToastService';

export type LegalDocKey =
  | 'privacy-policy'
  | 'terms-and-conditions'
  | 'subscription-policy'
  | 'refund-policy'
  | 'cancellation-policy'
  | 'account-deletion';

export const LEGAL_META = {
  productName: 'Aajaika Cafe Billing & POS SaaS',
  legalEntityPlaceholder: '[Aajaika Cafe Software Technologies / Legal Entity Name - Update Prior to Store Submission]',
  cinPlaceholder: '[CIN / MSME Registration Number]',
  gstinPlaceholder: '[Provider GSTIN]',
  registeredAddressPlaceholder: '[Registered Office Address, City, Maharashtra, India - PIN]',
  grievanceOfficerPlaceholder: '[Designated Grievance & Data Protection Officer Name]',
  grievanceEmailPlaceholder: '[privacy@aajaikacafe.example.com]',
  supportPhonePlaceholder: '[+91-XXXXXXXXXX]',
  websiteBaseUrlPlaceholder: '[https://app.aajaikacafe.example.com]',
  effectiveDate: '26 December 2026',
  version: '1.0',
};

interface LegalSection {
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

interface LegalDocumentContent {
  key: LegalDocKey;
  title: string;
  subtitle: string;
  sections: LegalSection[];
}

export const MOBILE_LEGAL_DOCS: Record<Exclude<LegalDocKey, 'account-deletion'>, LegalDocumentContent> = {
  'privacy-policy': {
    key: 'privacy-policy',
    title: 'Privacy Policy',
    subtitle: 'Digital Personal Data Protection Act, 2023 (India), Google Play & Apple App Store',
    sections: [
      {
        heading: '1. Data Fiduciary & Scope',
        paragraphs: [
          `${LEGAL_META.legalEntityPlaceholder} acts as Data Fiduciary for Cafe Owner SaaS accounts and billing records, and processes customer/guest POS data submitted by Cafe Owners on their business instructions.`,
          `Grievance Officer: ${LEGAL_META.grievanceOfficerPlaceholder} (${LEGAL_META.grievanceEmailPlaceholder}). Effective Date: ${LEGAL_META.effectiveDate} (v${LEGAL_META.version}).`,
        ],
      },
      {
        heading: '2. Personal & Business Data Actually Collected',
        paragraphs: ['Only data required to operate POS billing, multi-branch synchronization, and subscriptions is processed:'],
        bullets: [
          'Registration & Login: fullName, username, email, phone, bcrypt password hash, Email OTP 2-Step Verification state (twoFactorEnabled), refresh tokens (SHA-256 hashed), and login IP/device session metadata.',
          'Business & Branches: business name, GSTIN, branch code/address, receipt header/footer, tax rates, and optional settlement UPI VPA / bank details.',
          'Orders, KOT & Bills: table orders, QR orders, item pricing, GST breakdowns, payment mode, and optional customer name/phone/notes.',
          'Menu & Settings Media: uploaded cafe logo and menu item images stored for receipt/POS rendering.',
        ],
      },
      {
        heading: '3. Mobile App Permissions & Usage',
        paragraphs: ['Permissions requested in Android/iOS builds correspond strictly to the following implemented functions:'],
        bullets: [
          'Bluetooth (BLUETOOTH, BLUETOOTH_CONNECT, BLUETOOTH_SCAN / NSBluetoothAlwaysUsageDescription): Discover and print receipts/KOT on paired ESC/POS thermal printers.',
          'Location on Android (ACCESS_FINE_LOCATION / ACCESS_COARSE_LOCATION): Requested solely because Android OS requires Location permission to scan nearby Bluetooth Classic thermal printers; no background GPS or geofencing is stored.',
          'Photo Library (NSPhotoLibraryUsageDescription / MediaLibrary): Select menu item images/logos from gallery and save QR posters.',
          'Local Network (NSLocalNetworkUsageDescription): Connect the app to a local LAN Spring Boot server URL configured by the cafe.',
          'Camera (NSCameraUsageDescription): Declared in iOS binary configuration; current POS workflows use Photo Library selection.',
          'Third-Party Services: Razorpay API (server-side web checkout), SMTP mail (OTPs/invoices), and qrserver QR image URLs in plan upgrade screens. Zero ad or third-party behavioral analytics SDKs.',
        ],
      },
      {
        heading: '4. Security, Retention, Deletion & User Rights',
        paragraphs: [
          'Passwords use BCrypt hashing; gateway credentials use AES-256-GCM encryption; tenant records enforce businessId/branchId isolation on Microsoft SQL Server 2022.',
          'Upon verified Account Deletion, user identity/login PII and sessions are anonymized/revoked immediately while statutory GST tax invoices and financial ledger records are retained as mandated under Indian GST and tax law.',
        ],
      },
    ],
  },
  'terms-and-conditions': {
    key: 'terms-and-conditions',
    title: 'Terms & Conditions',
    subtitle: 'SaaS Subscription, POS Operations, Acceptable Use & Governing Law (India)',
    sections: [
      {
        heading: '1. Acceptance, Eligibility & Account Security',
        paragraphs: [
          `By registering or signing in to ${LEGAL_META.productName}, you agree to these Terms & Conditions and our Privacy Policy.`,
          'Accounts must be created by authorized business representatives (18+ years). You are responsible for safeguarding credentials and branch staff RBAC access.',
        ],
      },
      {
        heading: '2. 28-Day Free Trial & Paid Subscriptions',
        paragraphs: [
          'New registered businesses automatically receive a 28-day Free Trial unless deactivated by Platform Administration.',
          'Subscriptions grant non-exclusive SaaS access according to plan duration and branch/staff limits. Applicable 18% GST applies as itemized at checkout.',
        ],
      },
      {
        heading: '3. Web Razorpay Payments vs Mobile Store Billing',
        paragraphs: [
          'Web portal renewals/upgrades use server-verified Razorpay API checkout with HMAC-SHA256 signature verification.',
          'Mobile digital subscriptions distributed through Google Play Store or Apple App Store must comply with Google Play Payments Policy (Play Billing) and Apple App Store Guidelines (In-App Purchase) where in-app digital unlocks occur inside the distributed store binary.',
        ],
      },
      {
        heading: '4. Data Ownership, GST Disclaimer & Governing Law',
        paragraphs: [
          'Cafe Owners retain ownership of their business menu, order, and customer data. You are solely responsible for verifying GST percentages, HSN codes, and statutory tax filings.',
          'Governed by the laws of India, subject to jurisdiction of competent courts at Pune, Maharashtra.',
        ],
      },
    ],
  },
  'subscription-policy': {
    key: 'subscription-policy',
    title: 'Subscription Policy',
    subtitle: '28-Day Free Trial, Billing Cycles, 18% GST, Renewal & Store Compliance',
    sections: [
      {
        heading: 'Plans, Pricing & Validity',
        paragraphs: [
          'Platform plans include 28-Day Free Trial, Monthly, Quarterly, Half-Yearly, Yearly, and configured multi-year/custom plans.',
          'Paid checkout displays Base Price + 18% GST before payment. No hidden automatic card mandates are charged without explicit authorization.',
        ],
      },
      {
        heading: 'Renewal & Trial Expiry',
        paragraphs: [
          'Renewing an active paid plan extends expiry from your current active end date so remaining paid days are preserved. Expired subscriptions restrict POS/billing operations until renewed.',
          'Web payments verify Razorpay payment signatures server-side before activating entitlements.',
        ],
      },
    ],
  },
  'refund-policy': {
    key: 'refund-policy',
    title: 'Refund Policy',
    subtitle: 'Eligibility, Razorpay Reversals, Store Refunds & Disputed Transactions',
    sections: [
      {
        heading: 'Refund Eligibility',
        paragraphs: [
          'Duplicate charges verified against Razorpay payment IDs or unactivated failed settlements are eligible for refund back to the original payment instrument (5-7 business days after initiation).',
          'Super Admin cancellations with verified settlement records can trigger provider refund workflows subject to statutory GST accounting.',
          'Any subscriptions billed directly via Google Play Billing or Apple In-App Purchase follow Google Play / Apple refund mechanisms.',
        ],
      },
    ],
  },
  'cancellation-policy': {
    key: 'cancellation-policy',
    title: 'Cancellation Policy',
    subtitle: 'Manual Renewal Model, Cancellation Process & Data Access',
    sections: [
      {
        heading: 'How Cancellation Works',
        paragraphs: [
          'Because SaaS renewals are user-initiated (manual payment confirmation), non-renewal stops further charges automatically at period expiry.',
          'To cancel an active business account immediately, submit a Support request or trigger Account Deletion from Settings -> Legal & Privacy -> Account Deletion.',
        ],
      },
    ],
  },
};

interface LegalPolicyModalProps {
  visible: boolean;
  initialDoc?: LegalDocKey;
  onClose: () => void;
  isAuthenticated?: boolean;
  userEmail?: string;
  userRole?: string;
  onAccountDeleted?: () => Promise<void> | void;
}

export const LegalPolicyModal: React.FC<LegalPolicyModalProps> = ({
  visible,
  initialDoc = 'privacy-policy',
  onClose,
  isAuthenticated = false,
  userEmail = '',
  userRole = '',
  onAccountDeleted,
}) => {
  const [activeDoc, setActiveDoc] = useState<LegalDocKey>(initialDoc);
  const [password, setPassword] = useState('');
  const [publicEmail, setPublicEmail] = useState(userEmail || '');
  const [reason, setReason] = useState('');
  const [deleteBusiness, setDeleteBusiness] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [referenceCode, setReferenceCode] = useState<string | null>(null);

  React.useEffect(() => {
    if (visible) {
      setActiveDoc(initialDoc);
      setReferenceCode(null);
      setPassword('');
      setConfirmChecked(false);
    }
  }, [visible, initialDoc]);

  const isOwnerOrAdmin = ['OWNER', 'CAFE_OWNER', 'ADMIN', 'MANAGER'].includes(
    (userRole || '').toUpperCase()
  );

  const handleDeleteSubmit = async () => {
    if (!confirmChecked) {
      toast.warning('Please confirm that you understand account deletion is permanent.');
      return;
    }

    if (isAuthenticated) {
      if (!password.trim()) {
        toast.warning('Please enter your account password to confirm deletion.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await apiClient.post('/account/delete', {
          password,
          reason: reason.trim(),
          deleteBusiness: isOwnerOrAdmin ? deleteBusiness : false,
          source: 'MOBILE_SETTINGS',
        });
        toast.saved(res.data?.message || 'Account deleted/anonymized successfully.');
        setSubmitting(false);
        onClose();
        if (onAccountDeleted) {
          await onAccountDeleted();
        }
      } catch (err: any) {
        setSubmitting(false);
        toast.error(
          err?.response?.data?.message || err?.message || 'Unable to delete account.'
        );
      }
      return;
    }

    if (!publicEmail.trim()) {
      toast.warning('Please enter your registered email or username.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiClient.post('/public/account-deletion-request', {
        identifier: publicEmail.trim(),
        password: password.trim() || undefined,
        reason: reason.trim() || 'Requested from mobile app login',
        source: 'MOBILE_PUBLIC',
      });
      const payload = res.data?.data || res.data || {};
      setReferenceCode(payload?.referenceCode || 'SUBMITTED');
      toast.saved(payload?.message || res.data?.message || 'Deletion request submitted.');
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || err?.message || 'Unable to submit deletion request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const doc =
    activeDoc !== 'account-deletion'
      ? MOBILE_LEGAL_DOCS[activeDoc] || MOBILE_LEGAL_DOCS['privacy-policy']
      : null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, SHADOWS.modal]}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.headerTitle}>
                {activeDoc === 'account-deletion' ? 'Account & Data Deletion' : doc?.title}
              </Text>
              <Text style={styles.headerSubtitle}>
                {activeDoc === 'account-deletion'
                  ? 'DPDP Act 2023 • Google Play & Apple App Store Compliant'
                  : doc?.subtitle}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={18} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.tabStrip}
            contentContainerStyle={{ gap: 6, paddingHorizontal: 14, paddingVertical: 8 }}
          >
            {(
              [
                ['privacy-policy', 'Privacy'],
                ['terms-and-conditions', 'Terms'],
                ['subscription-policy', 'Subscription'],
                ['refund-policy', 'Refund'],
                ['cancellation-policy', 'Cancellation'],
                ['account-deletion', 'Delete Account'],
              ] as Array<[LegalDocKey, string]>
            ).map(([key, label]) => {
              const active = activeDoc === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setActiveDoc(key)}
                  style={[styles.tabPill, active && styles.tabPillActive]}
                >
                  <Text style={[styles.tabPillText, active && styles.tabPillTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <ScrollView style={styles.body} contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
            {activeDoc !== 'account-deletion' && doc ? (
              doc.sections.map((section, idx) => (
                <View key={idx} style={styles.sectionBox}>
                  <Text style={styles.sectionHeading}>{section.heading}</Text>
                  {section.paragraphs.map((p, pIdx) => (
                    <Text key={pIdx} style={styles.paragraph}>
                      {p}
                    </Text>
                  ))}
                  {section.bullets?.map((b, bIdx) => (
                    <Text key={bIdx} style={styles.bullet}>
                      • {b}
                    </Text>
                  ))}
                </View>
              ))
            ) : (
              <View>
                <View style={styles.noticeBox}>
                  <Feather name="alert-triangle" size={16} color={COLORS.error} />
                  <Text style={styles.noticeText}>
                    Deleting your account permanently revokes login sessions and anonymizes personal
                    profile data (name, email, phone). Statutory GST bills and subscription tax
                    invoices are preserved as required by Indian tax law.
                  </Text>
                </View>

                {referenceCode ? (
                  <View style={styles.successBox}>
                    <Text style={styles.successTitle}>Deletion Request Recorded</Text>
                    <Text style={styles.paragraph}>Reference Code: {referenceCode}</Text>
                    <Text style={styles.paragraph}>
                      Keep this reference ID to check processing status on the web portal.
                    </Text>
                  </View>
                ) : (
                  <View style={{ gap: 10, marginTop: 12 }}>
                    {!isAuthenticated && (
                      <View>
                        <Text style={styles.fieldLabel}>Registered Email / Username</Text>
                        <TextInput
                          value={publicEmail}
                          onChangeText={setPublicEmail}
                          placeholder="owner@cafe.com"
                          placeholderTextColor={COLORS.textPlaceholder}
                          autoCapitalize="none"
                          style={styles.input}
                        />
                      </View>
                    )}
                    <View>
                      <Text style={styles.fieldLabel}>
                        Account Password {isAuthenticated ? '(Required)' : '(Required for instant deletion)'}
                      </Text>
                      <TextInput
                        value={password}
                        onChangeText={setPassword}
                        placeholder="Enter password to verify identity"
                        placeholderTextColor={COLORS.textPlaceholder}
                        secureTextEntry
                        style={styles.input}
                      />
                    </View>
                    <View>
                      <Text style={styles.fieldLabel}>Reason (Optional)</Text>
                      <TextInput
                        value={reason}
                        onChangeText={setReason}
                        placeholder="Reason for deleting account"
                        placeholderTextColor={COLORS.textPlaceholder}
                        style={styles.input}
                      />
                    </View>

                    {isAuthenticated && isOwnerOrAdmin && (
                      <TouchableOpacity
                        style={styles.checkRow}
                        onPress={() => setDeleteBusiness(!deleteBusiness)}
                      >
                        <Feather
                          name={deleteBusiness ? 'check-square' : 'square'}
                          size={18}
                          color={deleteBusiness ? COLORS.error : COLORS.textSecondary}
                        />
                        <Text style={styles.checkLabel}>
                          Also deactivate workspace & scrub business UPI/bank/menu-image records
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={styles.checkRow}
                      onPress={() => setConfirmChecked(!confirmChecked)}
                    >
                      <Feather
                        name={confirmChecked ? 'check-square' : 'square'}
                        size={18}
                        color={confirmChecked ? COLORS.error : COLORS.textSecondary}
                      />
                      <Text style={styles.checkLabel}>
                        I understand my login credentials and personal data will be permanently
                        anonymized/deleted while statutory GST records remain retained.
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={[styles.deleteBtn, submitting && { opacity: 0.6 }]}
                      disabled={submitting}
                      onPress={handleDeleteSubmit}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.deleteBtnText}>
                          {isAuthenticated ? 'Delete My Account Now' : 'Submit Account Deletion Request'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(36, 24, 17, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    maxHeight: '88%',
    minHeight: '62%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.subtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabStrip: {
    maxHeight: 48,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.subtle,
  },
  tabPillActive: {
    backgroundColor: COLORS.primary,
  },
  tabPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  body: {
    flex: 1,
  },
  sectionBox: {
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 6,
  },
  paragraph: {
    fontSize: 12.5,
    lineHeight: 19,
    color: COLORS.textSecondary,
    marginBottom: 6,
  },
  bullet: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textPrimary,
    marginBottom: 4,
    paddingLeft: 6,
  },
  noticeBox: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: '#F5C2C0',
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textPrimary,
  },
  successBox: {
    marginTop: 12,
    padding: 14,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.successBg,
  },
  successTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.success,
    marginBottom: 4,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.canvas,
  },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginTop: 4,
  },
  checkLabel: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  deleteBtn: {
    marginTop: 8,
    backgroundColor: COLORS.error,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  deleteBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
});
