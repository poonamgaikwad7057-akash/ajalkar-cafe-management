import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  CreditCard,
  Crown,
  Download,
  FileText,
  Layers,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
  Copy,
  Check,
  AlertCircle,
} from 'lucide-react';
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import { ESPRESSO_THEME } from '../cafe/cafeTheme';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';
import { isBranchUser } from '../routes/OwnerGuard';
import api from '../services/api';
import { getActiveBusinessId } from '../services/cafeService';
import { useRealTimeSync } from '../services/realTimeSyncService';
import { notifySuperAdminSync } from '../services/superAdminSync';
import { fetchServerEntitlements } from '../utils/trialUtils';
import { triggerDirectDownload } from '../utils/exportDownloadService';

interface PlanDto {
  id: number;
  code: string;
  name: string;
  planType: 'TRIAL' | 'YEARLY' | 'THREE_YEAR' | 'LIFETIME' | string;
  durationDays?: number | null;
  durationMonths?: number | null;
  basePrice: number;
  gstRate?: number | null;
  discountAmount?: number | null;
  finalPrice: number;
  userLimit?: number | null;
  description?: string | null;
  active?: boolean;
}

interface PaymentSummary {
  id: number;
  paymentRef: string;
  planName?: string;
  gateway?: string;
  gatewayPaymentId?: string;
  paymentMethod?: string;
  invoiceId?: number | null;
  baseAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalAmount?: number;
  status: string;
  paidAtUtc?: string | null;
  createdAt?: string | null;
}

declare global {
  interface Window {
    Razorpay?: any;
  }
}

const loadRazorpayCheckoutScript = (): Promise<boolean> => {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

interface InvoiceSummary {
  id: number;
  invoiceNumber: string;
  planName?: string;
  taxableAmount?: number;
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  finalAmount?: number;
  paymentStatus?: string;
  issuedAtUtc?: string | null;
}

const MERCHANT_UPI = 'ajalkarkalyani00-1@okaxis';
const MERCHANT_NAME = 'Ajalkar InfoTech';

const formatInr = (val?: number | null) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const formatDateShort = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'numeric', year: 'numeric' });
};

const cleanPlanTitle = (name?: string | null) =>
  String(name || '').replace(/\s*\(Per Branch\)/gi, '').trim() || 'Cafe Plan';

const cleanPlanDescription = (desc?: string | null, planType?: string) => {
  if (desc && !/per[- ]branch|business\/branch/i.test(desc)) {
    return desc;
  }
  switch (String(planType || '').toUpperCase()) {
    case 'TRIAL':
      return 'Full Cafe POS trial for 28 days for your entire business account.';
    case 'MONTHLY':
      return '1-month complete Cafe POS, KOT, GST, Reports & Cloud Sync license.';
    case 'QUARTERLY':
      return '3-month complete Cafe POS, KOT, GST, Reports & Cloud Sync license.';
    case 'HALF_YEARLY':
      return '6-month complete Cafe POS, KOT, GST & Multi-Branch license.';
    case 'YEARLY':
      return '12-month complete business license with POS, KOT, GST, Reports & Cloud Sync.';
    case 'THREE_YEAR':
      return '36-month complete business license with priority support and savings.';
    case 'LIFETIME':
      return 'Perpetual business Cafe software license without recurring expiry.';
    default:
      return desc || 'Complete Cafe POS, KOT, GST & Cloud Sync license.';
  }
};

export const PricingPlansModule: React.FC = () => {
  const navigate = useNavigate();
  const { tr } = useCafeLanguage();
  const { showToast } = useToast();
  const { user, selectedBranchId } = useAuth();

  const effectiveBranchId =
    selectedBranchId != null ? Number(selectedBranchId) : user?.branchId != null ? Number(user.branchId) : 1;
  const businessId = getActiveBusinessId();
  const canManagePlans = Boolean(user) && !isBranchUser(user);

  const [activeTab, setActiveTab] = useState<'PLANS' | 'PAYMENTS' | 'INVOICES'>('PLANS');
  const [plans, setPlans] = useState<PlanDto[]>([]);
  const [mySub, setMySub] = useState<any>(null);
  const [entitlement, setEntitlement] = useState<any>(null);
  const [payments, setPayments] = useState<PaymentSummary[]>([]);
  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [selectedCardKey, setSelectedCardKey] = useState<string>('');
  const [processingPlanId, setProcessingPlanId] = useState<number | null>(null);
  const plansGridRef = useRef<HTMLDivElement | null>(null);

  // Offline / UPI Payment Modal State
  const [upiModalPlan, setUpiModalPlan] = useState<PlanDto | null>(null);
  const [gatewayFallbackNote, setGatewayFallbackNote] = useState<string>('');
  const [gatewaySetupNotice, setGatewaySetupNotice] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState<string>('UPI / QR (GPay / PhonePe / Paytm)');
  const [utrNumber, setUtrNumber] = useState<string>('');
  const [screenshotUri, setScreenshotUri] = useState<string | null>(null);
  const [screenshotName, setScreenshotName] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [copiedUpi, setCopiedUpi] = useState<boolean>(false);
  const [submittingProof, setSubmittingProof] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Custom Plan Request Modal State
  const [customModalOpen, setCustomModalOpen] = useState<boolean>(false);
  const [customOutlets, setCustomOutlets] = useState<string>('5');
  const [customUsers, setCustomUsers] = useState<string>('150');
  const [customNotes, setCustomNotes] = useState<string>('');
  const [submittingCustom, setSubmittingCustom] = useState<boolean>(false);
  const [upgradeConfirmation, setUpgradeConfirmation] = useState<{
    planName: string;
    paymentRef?: string;
    gatewayPaymentId?: string;
    invoiceId?: number | null;
    instantActivated?: boolean;
    hasPreviousActivePlan: boolean;
    currentPlanName: string;
    currentDaysRemaining: number | null;
    currentExpiresAt?: string | null;
  } | null>(null);

  const loadBillingData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      else setRefreshing(true);
      try {
        const [plansRes, subRes, payRes, invRes, entRes] = await Promise.all([
          api.get('/plans/cafe').catch(() => null),
          api
            .get(`/payments/my-subscription?businessId=${businessId}${effectiveBranchId ? `&branchId=${effectiveBranchId}` : ''}`)
            .catch(() => null),
          api.get('/owner/payments', { params: { page: 0, size: 50 } }).catch(() => null),
          api.get('/owner/invoices', { params: { page: 0, size: 50 } }).catch(() => null),
          fetchServerEntitlements(businessId, effectiveBranchId).catch(() => null),
        ]);

        const rawPlans: PlanDto[] = (plansRes?.data?.data || []).filter((p: PlanDto) => p.active !== false);
        const orderRank: Record<string, number> = {
          TRIAL: 1,
          MONTHLY: 2,
          QUARTERLY: 3,
          HALF_YEARLY: 4,
          YEARLY: 5,
          THREE_YEAR: 6,
          LIFETIME: 7,
        };
        rawPlans.sort((a, b) => (orderRank[String(a.planType || '').toUpperCase()] || 99) - (orderRank[String(b.planType || '').toUpperCase()] || 99));
        setPlans(rawPlans);

        if (subRes?.data?.data) setMySub(subRes.data.data);
        if (payRes?.data?.data?.content) setPayments(payRes.data.data.content);
        if (invRes?.data?.data?.content) setInvoices(invRes.data.data.content);
        if (entRes) setEntitlement(entRes);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [businessId, effectiveBranchId]
  );

  useEffect(() => {
    void loadBillingData(false);
  }, [loadBillingData]);

  useRealTimeSync(['SUBSCRIPTION_UPDATED', 'PAYMENT_RECORDED'], () => {
    void loadBillingData(true);
  });

  const openUpiUpgradeModal = (plan: PlanDto, fallbackNote = '') => {
    setUpiModalPlan(plan);
    setGatewayFallbackNote(fallbackNote);
    setPaymentMode('UPI / QR (GPay / PhonePe / Paytm)');
    setUtrNumber('');
    setScreenshotUri(null);
    setScreenshotName('');
    setNotes('');
    if (!fallbackNote) {
      showToast('info', 'Proceed with UPI QR payment & upload your payment screenshot for verification.');
    }
  };

  const handleRazorpayCheckout = async (plan: PlanDto, isRenewal = false) => {
    if (processingPlanId !== null) return;
    if (String(plan.planType || '').toUpperCase() === 'TRIAL') {
      showToast('info', '28-Day Free Trial is included on signup.');
      return;
    }

    const prevWindow = getActivePlanWindow();
    const planTitle = cleanPlanTitle(plan.name);
    setProcessingPlanId(plan.id);

    try {
      setGatewaySetupNotice(null);
      const scriptLoaded = await loadRazorpayCheckoutScript();
      if (!scriptLoaded || !window.Razorpay) {
        showToast('error', 'Could not load Razorpay Checkout SDK. Please check your internet connection.');
        return;
      }

      const orderRes = await api.post('/payments/create-order', {
        businessId,
        branchId: effectiveBranchId,
        planId: plan.id,
        isRenewal,
      });
      const order = orderRes.data?.data;
      if (!order?.gatewayOrderId || !order?.keyId) {
        throw new Error('Invalid Razorpay order response from server');
      }

      const options = {
        key: order.keyId,
        amount: order.amountInPaise,
        currency: order.currency || 'INR',
        name: 'Ajalkar Cafe Billing SaaS',
        description: `${planTitle} (${order.paymentRef})`,
        order_id: order.gatewayOrderId,
        prefill: {
          name: order.customerName || user?.fullName || user?.username || '',
          email: order.customerEmail || user?.email || '',
          contact: order.customerPhone || '',
        },
        notes: {
          paymentRef: order.paymentRef,
          businessId: String(businessId),
          planId: String(plan.id),
        },
        theme: {
          color: ESPRESSO_THEME.mochaBrown,
        },
        handler: async (rzpRes: {
          razorpay_payment_id: string;
          razorpay_order_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await api.post('/payments/verify', {
              razorpayOrderId: rzpRes.razorpay_order_id,
              razorpayPaymentId: rzpRes.razorpay_payment_id,
              razorpaySignature: rzpRes.razorpay_signature,
            });
            const detail = verifyRes.data?.data;
            const isApprovedNow = String(detail?.payment?.status || '').toUpperCase() === 'SUCCESS';
            notifySuperAdminSync('PAYMENT_RECORDED', { businessId, branchId: effectiveBranchId, amount: order.totalAmount });
            notifySuperAdminSync('SUBSCRIPTION_UPDATED', { businessId, branchId: effectiveBranchId });
            await Promise.all([
              loadBillingData(true),
              fetchServerEntitlements(businessId, effectiveBranchId),
            ]);
            setUpgradeConfirmation({
              planName: planTitle,
              paymentRef: detail?.payment?.paymentRef || order.paymentRef,
              gatewayPaymentId: rzpRes.razorpay_payment_id,
              invoiceId: detail?.invoice?.id || detail?.payment?.invoiceId || null,
              instantActivated: isApprovedNow,
              hasPreviousActivePlan: prevWindow.hasRemainingActive,
              currentPlanName: prevWindow.pName,
              currentDaysRemaining: prevWindow.rem,
              currentExpiresAt: prevWindow.exp,
            });
            showToast(
              'success',
              isApprovedNow
                ? `${planTitle} activated via Razorpay!`
                : `Payment ${detail?.payment?.paymentRef || ''} received via Razorpay! Pending Super Admin approval.`
            );
          } catch (verifyErr: any) {
            showToast('error', verifyErr?.response?.data?.message || verifyErr?.message || 'Razorpay payment verification failed.');
            await loadBillingData(true);
          } finally {
            setProcessingPlanId(null);
          }
        },
        modal: {
          ondismiss: async () => {
            try {
              await api.post('/payments/fail', {
                razorpayOrderId: order.gatewayOrderId,
                reason: 'Razorpay checkout closed by user before completing payment',
              });
              await loadBillingData(true);
            } catch {}
            setProcessingPlanId(null);
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async (failResp: any) => {
        const desc = failResp?.error?.description || 'Payment failed at Razorpay gateway';
        try {
          await api.post('/payments/fail', {
            razorpayOrderId: order.gatewayOrderId,
            razorpayPaymentId: failResp?.error?.metadata?.payment_id,
            reason: desc,
          });
          notifySuperAdminSync('PAYMENT_RECORDED', { businessId, branchId: effectiveBranchId });
          await loadBillingData(true);
        } catch {}
        showToast('error', desc);
        setProcessingPlanId(null);
      });
      rzp.open();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Could not initialize Razorpay checkout.';
      if (/not configured|disabled|credentials/i.test(msg)) {
        setGatewaySetupNotice(msg);
      }
      showToast('error', msg);
      setProcessingPlanId(null);
    }
  };

  const upiAmount = upiModalPlan ? Number(upiModalPlan.finalPrice || 0) : 0;
  const upiUrl = useMemo(() => {
    const tn = encodeURIComponent(`Cafe ${upiModalPlan?.code || 'PLAN'} Biz-${businessId}`);
    return `upi://pay?pa=${MERCHANT_UPI}&pn=${encodeURIComponent(MERCHANT_NAME)}&am=${upiAmount.toFixed(2)}&cu=INR&tn=${tn}`;
  }, [upiModalPlan, upiAmount, businessId]);

  const qrImageUrl = useMemo(
    () => `https://api.qrserver.com/v1/create-qr-code/?size=200x200&margin=6&data=${encodeURIComponent(upiUrl)}`,
    [upiUrl]
  );

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(MERCHANT_UPI);
      setCopiedUpi(true);
      showToast('success', 'UPI ID copied to clipboard');
      setTimeout(() => setCopiedUpi(false), 2000);
    } catch {
      showToast('info', `UPI ID: ${MERCHANT_UPI}`);
    }
  };

  const handleScreenshotFile = (file?: File | null) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('error', 'Screenshot must be 5MB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawDataUrl = ev.target?.result as string;
      if (!rawDataUrl) return;
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1200;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const ratio = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * ratio);
            height = Math.round(height * ratio);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(img, 0, 0, width, height);
            const compressed = canvas.toDataURL('image/jpeg', 0.82);
            setScreenshotUri(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
          } else {
            setScreenshotUri(rawDataUrl);
          }
        } catch {
          setScreenshotUri(rawDataUrl);
        }
        setScreenshotName(file.name);
      };
      img.onerror = () => {
        setScreenshotUri(rawDataUrl);
        setScreenshotName(file.name);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  };

  const isValidUtr = utrNumber.trim().length >= 4;
  const canSubmitProof = Boolean(upiModalPlan && isValidUtr && screenshotUri && !submittingProof);

  const getActivePlanWindow = () => {
    const status = String(mySub?.status || entitlement?.subscriptionStatus || 'TRIAL').toUpperCase();
    const pName = cleanPlanTitle(mySub?.planName || entitlement?.planName || '28-Day Free Trial');
    const pType = String(mySub?.planType || entitlement?.planType || 'TRIAL').toUpperCase();
    const exp = mySub?.expiresAtUtc || entitlement?.expiresAtUtc;
    const rem =
      pType === 'LIFETIME'
        ? null
        : entitlement?.daysRemaining != null
        ? Number(entitlement.daysRemaining)
        : exp
        ? Math.max(0, Math.ceil((new Date(exp).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
        : 0;
    const hasRemainingActive =
      (status === 'ACTIVE' || status === 'TRIAL') && pType !== 'LIFETIME' && Number(rem ?? 0) > 0;
    return { status, pName, pType, exp, rem, hasRemainingActive };
  };

  const handleSubmitOfflineProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upiModalPlan || !canSubmitProof) {
      showToast('error', 'Please enter UTR / Reference number and upload your payment screenshot.');
      return;
    }
    const prevWindow = getActivePlanWindow();
    const upgradedPlanTitle = cleanPlanTitle(upiModalPlan.name);
    setSubmittingProof(true);
    try {
      const combinedNotes = [
        `[${paymentMode}]`,
        upgradedPlanTitle,
        notes.trim() || null,
      ]
        .filter(Boolean)
        .join(' — ');

      const submitRes = await api.post('/payments/manual-submit', {
        businessId,
        branchId: effectiveBranchId,
        planId: upiModalPlan.id,
        durationMonths: upiModalPlan.durationMonths || (upiModalPlan.planType === 'THREE_YEAR' ? 36 : upiModalPlan.planType === 'LIFETIME' ? 120 : 12),
        planType: upiModalPlan.planType,
        amount: Number(upiModalPlan.finalPrice),
        utrNumber: utrNumber.trim(),
        screenshotName: screenshotName || 'upi_payment_proof.png',
        screenshotData: screenshotUri,
        notes: combinedNotes,
      });

      const createdPayRef = submitRes?.data?.data?.payment?.paymentRef;
      notifySuperAdminSync('PAYMENT_RECORDED', { businessId, branchId: effectiveBranchId, amount: upiModalPlan.finalPrice });
      notifySuperAdminSync('SUBSCRIPTION_UPDATED', { businessId, branchId: effectiveBranchId });
      await loadBillingData(true);
      setUpiModalPlan(null);
      setUpgradeConfirmation({
        planName: upgradedPlanTitle,
        paymentRef: createdPayRef,
        hasPreviousActivePlan: prevWindow.hasRemainingActive,
        currentPlanName: prevWindow.pName,
        currentDaysRemaining: prevWindow.rem,
        currentExpiresAt: prevWindow.exp,
      });
      if (prevWindow.hasRemainingActive) {
        showToast(
          'success',
          `Upgrade submitted! Your upgraded plan (${upgradedPlanTitle}) will continue once your current plan (${prevWindow.pName}) expires.`
        );
      } else {
        showToast('success', 'Payment proof submitted! Super Admin will verify and activate your upgraded plan.');
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to submit payment proof.');
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleDownloadInvoicePdf = async (inv: InvoiceSummary) => {
    try {
      const res = await api.get(`/owner/invoices/${inv.id}/pdf`, { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/pdf' });
      triggerDirectDownload(blob, `${inv.invoiceNumber || `invoice-${inv.id}`}.pdf`);
      showToast('success', `Downloaded ${inv.invoiceNumber}.pdf`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to download invoice PDF');
    }
  };

  const handleCustomPlanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingCustom(true);
    try {
      await api.post('/owner/support/tickets', {
        businessId,
        branchId: effectiveBranchId,
        subject: `Custom Cafe Plan Request (${customOutlets} outlets, ${customUsers} users)`,
        description: `Outlets / Branches: ${customOutlets}\nExpected Users: ${customUsers}\nRequirements: ${customNotes.trim() || 'Custom enterprise Cafe POS quote requested.'}`,
        priority: 'HIGH',
      });
      notifySuperAdminSync('BUSINESS_UPDATED', { businessId });
      setCustomModalOpen(false);
      setCustomNotes('');
      showToast('success', 'Custom plan request sent to Ajalkar team! We will contact you shortly.');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to submit custom plan request');
    } finally {
      setSubmittingCustom(false);
    }
  };

  if (!canManagePlans) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px', backgroundColor: ESPRESSO_THEME.canvas }}>
        <div
          style={{
            backgroundColor: ESPRESSO_THEME.surface,
            borderRadius: '14px',
            padding: '36px 24px',
            border: `1px solid ${ESPRESSO_THEME.border}`,
            maxWidth: '460px',
            textAlign: 'center',
            boxShadow: ESPRESSO_THEME.shadow.card,
          }}
        >
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              backgroundColor: ESPRESSO_THEME.subtle,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              border: `1px solid ${ESPRESSO_THEME.border}`,
            }}
          >
            <Lock size={26} color={ESPRESSO_THEME.caramelGold} />
          </div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: ESPRESSO_THEME.primaryText, marginBottom: '8px' }}>
            Primary Account Only Access
          </h2>
          <p style={{ color: ESPRESSO_THEME.secondaryText, fontSize: '0.88rem', lineHeight: 1.5, marginBottom: '24px' }}>
            Subscription plans and upgrades are managed exclusively by the Primary Account Holder (Admin Owner or Single User). Sub-branches inherit the business plan automatically.
          </p>
          <button
            type="button"
            onClick={() => navigate('/cafe/dashboard')}
            style={{
              backgroundColor: ESPRESSO_THEME.caramelGold,
              color: '#FFFFFF',
              padding: '11px 26px',
              borderRadius: '8px',
              border: 'none',
              fontSize: '0.92rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const activeWindow = getActivePlanWindow();
  const subStatus = activeWindow.status;
  const activePlanName = activeWindow.pName;
  const activePlanType = activeWindow.pType;
  const startsAt = mySub?.startsAtUtc || entitlement?.startsAtUtc;
  const expiresAt = activeWindow.exp;
  const daysRemaining = activeWindow.rem;
  const hasActiveRemainingPlan = activeWindow.hasRemainingActive;
  const paidPlans = useMemo(
    () => plans.filter((p) => String(p.planType || '').toUpperCase() !== 'TRIAL'),
    [plans]
  );
  const selectedPaidPlan = useMemo(
    () =>
      paidPlans.find((p) => String(p.id) === selectedCardKey) ||
      paidPlans.find((p) => String(p.planType || '').toUpperCase() === 'YEARLY') ||
      paidPlans[0] ||
      null,
    [paidPlans, selectedCardKey]
  );
  const currentPaidPlan = useMemo(
    () => paidPlans.find((p) => Number(p.id) === Number(mySub?.planId) || String(p.planType || '').toUpperCase() === activePlanType) || null,
    [paidPlans, mySub?.planId, activePlanType]
  );
  const upgradeTargetPlan = useMemo(() => {
    if (activePlanType === 'LIFETIME') return null;
    if (selectedPaidPlan && Number(selectedPaidPlan.id) !== Number(currentPaidPlan?.id)) {
      return selectedPaidPlan;
    }
    const tierOrder = ['TRIAL', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'THREE_YEAR', 'LIFETIME'];
    const curRank = tierOrder.indexOf(activePlanType);
    const higherPlan = paidPlans.find((p) => tierOrder.indexOf(String(p.planType || '').toUpperCase()) > curRank);
    return higherPlan || selectedPaidPlan || paidPlans[0] || null;
  }, [activePlanType, currentPaidPlan, paidPlans, selectedPaidPlan]);
  const hasPendingPayment =
    String(mySub?.latestPaymentStatus || '').toUpperCase() === 'PENDING' ||
    payments.some((p) => String(p.status || '').toUpperCase() === 'PENDING');
  const scheduledContinuationNote =
    !hasPendingPayment && mySub?.notes && /continue automatically/i.test(String(mySub.notes))
      ? String(mySub.notes)
      : null;

  const statusTone =
    subStatus === 'ACTIVE' || subStatus === 'TRIAL'
      ? { bg: '#EDF5EE', border: '#B9DEC0', text: '#218653' }
      : subStatus === 'PENDING'
      ? { bg: '#FAF0E4', border: '#DEC3AA', text: '#8C5B3D' }
      : { bg: '#FDF0EE', border: '#F5C4BE', text: '#C74646' };

  return (
    <div
      style={{
        minHeight: '100%',
        backgroundColor: ESPRESSO_THEME.canvas,
        color: ESPRESSO_THEME.primaryText,
        padding: '22px 26px',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      <style>{`
        .cafe-plans-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(235px, 1fr));
          gap: 14px;
          align-items: stretch;
        }
        .cafe-plan-card {
          transition: transform 0.18s ease, box-shadow 0.18s ease, border-color 0.18s ease, background-color 0.18s ease;
          cursor: pointer;
        }
        .cafe-plan-card:hover {
          transform: translateY(-4px);
          border-color: #C18553 !important;
          box-shadow: 0 12px 26px rgba(140, 91, 61, 0.18) !important;
          background-color: #FFFDF9 !important;
        }
        .cafe-plan-card-active {
          border: 2px solid #C18553 !important;
          box-shadow: 0 10px 24px rgba(193, 133, 83, 0.22) !important;
        }
        .cafe-plan-btn-primary {
          transition: transform 0.14s ease, filter 0.14s ease, box-shadow 0.14s ease;
        }
        .cafe-plan-btn-primary:hover:not(:disabled) {
          filter: brightness(1.06);
          transform: translateY(-1px);
          box-shadow: 0 6px 16px rgba(140, 91, 61, 0.36) !important;
        }
        .cafe-plan-btn-secondary {
          transition: background-color 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
        }
        .cafe-plan-btn-secondary:hover:not(:disabled) {
          background-color: #FAF0E4 !important;
          border-color: #C18553 !important;
          transform: translateY(-1px);
        }
      `}</style>

      {/* Top Title Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.5rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, letterSpacing: '-0.02em' }}>
            {tr('My Subscription & Razorpay Billing')}
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '0.88rem', color: ESPRESSO_THEME.secondaryText }}>
            Manage your Cafe subscription plan, instant Razorpay renewal, payment history &amp; GST tax invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadBillingData(true)}
          title="Refresh Subscription Status"
          aria-label="Refresh Subscription Status"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '38px',
            height: '38px',
            borderRadius: '10px',
            border: `1px solid ${ESPRESSO_THEME.border}`,
            backgroundColor: ESPRESSO_THEME.surface,
            color: ESPRESSO_THEME.espressoBrown,
            cursor: 'pointer',
            boxShadow: '0 1px 3px rgba(51, 34, 24, 0.06)',
          }}
        >
          <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* My Subscription Summary Card */}
      <div
        style={{
          backgroundColor: ESPRESSO_THEME.surface,
          border: `1px solid ${ESPRESSO_THEME.border}`,
          borderRadius: '14px',
          padding: '18px 20px',
          boxShadow: ESPRESSO_THEME.shadow.card,
          marginBottom: hasPendingPayment ? '10px' : '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                backgroundColor: statusTone.bg,
                border: `1px solid ${statusTone.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <ShieldCheck size={20} color={statusTone.text} />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: ESPRESSO_THEME.secondaryText, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                My Subscription
              </div>
              <div style={{ fontSize: '1.08rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown }}>
                {activePlanName}{' '}
                <span
                  style={{
                    marginLeft: '6px',
                    padding: '2px 10px',
                    borderRadius: '999px',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    backgroundColor: statusTone.bg,
                    color: statusTone.text,
                    border: `1px solid ${statusTone.border}`,
                  }}
                >
                  {subStatus}
                </span>
              </div>
            </div>
          </div>

          {/* 4 Action Buttons: View Plans, Upgrade Plan, Renew Subscription, Pay Now */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="cafe-plan-btn-secondary"
              onClick={() => {
                setActiveTab('PLANS');
                setTimeout(() => plansGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
              }}
              style={{
                padding: '8px 13px',
                borderRadius: '8px',
                border: `1px solid ${ESPRESSO_THEME.border}`,
                backgroundColor: ESPRESSO_THEME.subtle,
                color: ESPRESSO_THEME.espressoBrown,
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              View Plans
            </button>
            <button
              type="button"
              className="cafe-plan-btn-secondary"
              disabled={processingPlanId !== null}
              onClick={() => {
                setActiveTab('PLANS');
                if (activePlanType === 'LIFETIME') {
                  showToast('info', 'You are already on the Lifetime Cafe License.');
                  return;
                }
                if (upgradeTargetPlan) {
                  setSelectedCardKey(String(upgradeTargetPlan.id));
                  void handleRazorpayCheckout(upgradeTargetPlan, subStatus === 'ACTIVE');
                } else {
                  setTimeout(() => plansGridRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
                }
              }}
              style={{
                padding: '8px 13px',
                borderRadius: '8px',
                border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                backgroundColor: '#FFFFFF',
                color: ESPRESSO_THEME.mochaBrown,
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: processingPlanId !== null ? 'wait' : 'pointer',
              }}
            >
              Upgrade Plan
            </button>
            {activePlanType !== 'LIFETIME' && (
              <button
                type="button"
                className="cafe-plan-btn-secondary"
                disabled={processingPlanId !== null}
                onClick={() => {
                  const target = currentPaidPlan || selectedPaidPlan;
                  if (target) void handleRazorpayCheckout(target, true);
                  else setActiveTab('PLANS');
                }}
                style={{
                  padding: '8px 13px',
                  borderRadius: '8px',
                  border: `1px solid ${ESPRESSO_THEME.mochaBrown}`,
                  backgroundColor: '#FAF0E4',
                  color: ESPRESSO_THEME.espressoBrown,
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: processingPlanId !== null ? 'wait' : 'pointer',
                }}
              >
                Renew Subscription
              </button>
            )}
            {selectedPaidPlan && activePlanType !== 'LIFETIME' && (
              <button
                type="button"
                className="cafe-plan-btn-primary"
                disabled={processingPlanId !== null}
                onClick={() => void handleRazorpayCheckout(selectedPaidPlan, subStatus === 'ACTIVE')}
                style={{
                  padding: '8px 15px',
                  borderRadius: '8px',
                  border: 'none',
                  background: `linear-gradient(135deg, ${ESPRESSO_THEME.caramelGold}, ${ESPRESSO_THEME.mochaBrown})`,
                  color: '#FFFFFF',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: processingPlanId !== null ? 'wait' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CreditCard size={14} />
                {processingPlanId !== null ? 'Opening Razorpay...' : `Pay Now (${formatInr(selectedPaidPlan.finalPrice)})`}
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px', paddingTop: '12px', borderTop: `1px solid ${ESPRESSO_THEME.borderSubtle}` }}>
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
            <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 600 }}>Current Plan</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, marginTop: '2px' }}>{activePlanName}</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
            <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 600 }}>Start Date</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, marginTop: '2px' }}>{formatDateShort(startsAt)}</div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
            <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 600 }}>Expiry Date</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, marginTop: '2px' }}>
              {activePlanType === 'LIFETIME' ? 'Lifetime' : formatDateShort(expiresAt)}
            </div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
            <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 600 }}>Remaining Days</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: Number(daysRemaining ?? 0) <= 7 && activePlanType !== 'LIFETIME' ? '#B91C1C' : '#047857', marginTop: '2px' }}>
              {activePlanType === 'LIFETIME' ? 'Unlimited' : `${daysRemaining ?? 0} Day(s)`}
            </div>
          </div>
          <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
            <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 600 }}>Payment Gateway</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, marginTop: '2px' }}>
              Razorpay ({mySub?.razorpayEnabled === false ? 'Disabled' : (mySub?.razorpayMode || 'TEST')})
            </div>
          </div>
        </div>
      </div>

      {/* Razorpay Credentials Setup Alert if Super Admin has not saved keys yet */}
      {gatewaySetupNotice && (
        <div
          style={{
            background: '#FFF7ED',
            border: '1px solid #FDBA74',
            borderLeft: '5px solid #EA580C',
            borderRadius: '12px',
            padding: '13px 16px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '14px',
          }}
        >
          <div style={{ fontSize: '0.86rem', color: '#7C2D12', lineHeight: 1.45 }}>
            <strong>{gatewaySetupNotice}</strong>
            <div style={{ marginTop: '2px', fontSize: '0.8rem', color: '#9A3412' }}>
              To enable Razorpay checkout, configure <strong>app.razorpay.key-id</strong> &amp; <strong>app.razorpay.key-secret</strong> in backend <code>application.yml</code> (or environment variables) and restart the backend server. Or submit via Manual UPI below.
            </div>
          </div>
          {selectedPaidPlan && (
            <button
              type="button"
              onClick={() => openUpiUpgradeModal(selectedPaidPlan, gatewaySetupNotice)}
              style={{
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1px solid #EA580C',
                backgroundColor: '#FFFFFF',
                color: '#C2410C',
                fontSize: '0.78rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Pay via Manual UPI
            </button>
          )}
        </div>
      )}

      {/* Pending Verification Banner */}
      {hasPendingPayment && (
        <div
          style={{
            background: 'linear-gradient(135deg, #FFF8EB 0%, #FDEBD2 100%)',
            border: '1.5px solid #D99B58',
            borderLeft: '6px solid #B45309',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '14px',
            boxShadow: '0 6px 18px rgba(180, 83, 9, 0.14)',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#D97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              marginTop: '2px',
              boxShadow: '0 2px 6px rgba(217, 119, 6, 0.28)',
            }}
          >
            <AlertCircle size={20} color="#FFFFFF" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '5px' }}>
              <span
                style={{
                  backgroundColor: '#B45309',
                  color: '#FFFFFF',
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.05em',
                  padding: '3px 9px',
                  borderRadius: '999px',
                  textTransform: 'uppercase',
                }}
              >
                Upgrade Pending Verification
              </span>
              {mySub?.latestPaymentRef && (
                <span
                  style={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E5B982',
                    color: '#78350F',
                    fontFamily: 'monospace',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '6px',
                  }}
                >
                  {mySub.latestPaymentRef}
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.92rem', color: '#451A03', fontWeight: 600, lineHeight: 1.5 }}>
              {hasActiveRemainingPlan ? (
                <>
                  Your current <strong style={{ color: '#92400E' }}>{activePlanName}</strong> stays active (
                  <strong>{daysRemaining} day(s) left</strong> until <strong>{formatDateShort(expiresAt)}</strong>), and{' '}
                  <span
                    style={{
                      backgroundColor: '#FEF3C7',
                      color: '#78350F',
                      fontWeight: 800,
                      padding: '1px 6px',
                      borderRadius: '5px',
                      borderBottom: '2px solid #D97706',
                    }}
                  >
                    your upgraded plan will continue automatically once this current plan ends.
                  </span>
                </>
              ) : (
                <>
                  Your payment is awaiting Super Admin verification.{' '}
                  <span style={{ fontWeight: 800, color: '#78350F' }}>
                    Your upgraded plan will activate automatically as soon as it is verified.
                  </span>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {scheduledContinuationNote && (
        <div
          style={{
            background: 'linear-gradient(135deg, #ECFDF5 0%, #D1FAE5 100%)',
            border: '1.5px solid #6EE7B7',
            borderLeft: '6px solid #059669',
            borderRadius: '12px',
            padding: '14px 18px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            boxShadow: '0 6px 18px rgba(5, 150, 105, 0.12)',
            marginBottom: '16px',
          }}
        >
          <div
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '10px',
              backgroundColor: '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <CheckCircle2 size={20} color="#FFFFFF" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#065F46', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2px' }}>
              Scheduled Plan Continuation Active
            </div>
            <div style={{ fontSize: '0.9rem', color: '#064E3B', fontWeight: 700, lineHeight: 1.45 }}>
              {scheduledContinuationNote}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '18px' }}>
        {[
          { key: 'PLANS' as const, label: 'Subscription Plans', icon: Crown },
          { key: 'PAYMENTS' as const, label: `Payment History (${payments.length})`, icon: CreditCard },
          { key: 'INVOICES' as const, label: `GST Invoices (${invoices.length})`, icon: FileText },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 15px',
                borderRadius: '9px',
                border: active ? `1px solid ${ESPRESSO_THEME.mochaBrown}` : `1px solid ${ESPRESSO_THEME.border}`,
                backgroundColor: active ? ESPRESSO_THEME.mochaBrown : ESPRESSO_THEME.surface,
                color: active ? '#FFFFFF' : ESPRESSO_THEME.espressoBrown,
                fontSize: '0.84rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: active ? '0 3px 10px rgba(140, 91, 61, 0.25)' : 'none',
              }}
            >
              <Icon size={15} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: PLANS GRID (5 Cards matching Image 1 in Cafe Theme) */}
      {activeTab === 'PLANS' && (
        loading ? (
          <div style={{ backgroundColor: ESPRESSO_THEME.surface, border: `1px solid ${ESPRESSO_THEME.border}`, borderRadius: '14px', padding: '40px', textAlign: 'center', color: ESPRESSO_THEME.secondaryText }}>
            Loading Cafe subscription plans...
          </div>
        ) : (
          <div ref={plansGridRef} className="cafe-plans-grid">
            {plans.map((p) => {
              const pt = String(p.planType || '').toUpperCase();
              const isTrial = pt === 'TRIAL';
              const isSelected = selectedCardKey === String(p.id) || (!selectedCardKey && pt === 'YEARLY');
              const validityText =
                pt === 'LIFETIME'
                  ? 'Lifetime validity'
                  : p.durationMonths
                  ? `${p.durationMonths} months validity`
                  : `${p.durationDays || (isTrial ? 28 : 365)} days validity`;

              const handleCardClick = () => {
                setSelectedCardKey(String(p.id));
                if (isTrial) {
                  showToast('info', '28-Day Free Trial is included at signup. Select a paid plan to pay with Razorpay!');
                }
              };

              return (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={handleCardClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleCardClick();
                    }
                  }}
                  className={`cafe-plan-card${isSelected ? ' cafe-plan-card-active' : ''}`}
                  style={{
                    backgroundColor: ESPRESSO_THEME.surface,
                    borderRadius: '14px',
                    border: isSelected ? `2px solid ${ESPRESSO_THEME.caramelGold}` : `1px solid ${ESPRESSO_THEME.border}`,
                    padding: '18px 16px',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    boxShadow: isSelected ? '0 8px 22px rgba(193, 133, 83, 0.16)' : ESPRESSO_THEME.shadow.card,
                    minWidth: 0,
                  }}
                >
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
                      <span
                        style={{
                          fontSize: '0.68rem',
                          fontWeight: 800,
                          letterSpacing: '0.03em',
                          padding: '3px 9px',
                          borderRadius: '999px',
                          backgroundColor: ESPRESSO_THEME.subtle,
                          color: ESPRESSO_THEME.mochaBrown,
                          border: `1px solid ${ESPRESSO_THEME.border}`,
                          textTransform: 'uppercase',
                        }}
                      >
                        {pt.replace('_', ' ')}
                      </span>
                      <span style={{ fontSize: '0.74rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 500 }}>
                        Up to {p.userLimit || 25} users
                      </span>
                    </div>

                    <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, lineHeight: 1.3 }}>
                      {cleanPlanTitle(p.name)}
                    </h3>
                    <p style={{ margin: '0 0 14px', fontSize: '0.78rem', color: ESPRESSO_THEME.secondaryText, lineHeight: 1.45, minHeight: '42px' }}>
                      {cleanPlanDescription(p.description, pt)}
                    </p>

                    <div style={{ fontSize: '1.65rem', fontWeight: 900, color: ESPRESSO_THEME.espressoBrown, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
                      {formatInr(p.finalPrice)}
                    </div>
                    <div style={{ fontSize: '0.73rem', color: ESPRESSO_THEME.secondaryText, marginTop: '4px', marginBottom: '14px' }}>
                      Base {formatInr(p.basePrice)} + {p.gstRate ?? 18}% GST (All Branches)
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '16px', fontSize: '0.78rem', color: ESPRESSO_THEME.primaryText }}>
                      {['POS, KOT, Tables & GST', 'Tax Invoice PDF', validityText].map((feat) => (
                        <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                          <CheckCircle2 size={14} color={ESPRESSO_THEME.successGreen} style={{ flexShrink: 0 }} />
                          <span>{feat}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isTrial ? (
                    <button
                      type="button"
                      disabled
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '9px',
                        border: `1px solid ${ESPRESSO_THEME.border}`,
                        backgroundColor: ESPRESSO_THEME.subtle,
                        color: ESPRESSO_THEME.secondaryText,
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: 'default',
                      }}
                    >
                      Included on Signup
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="cafe-plan-btn-primary"
                      disabled={processingPlanId !== null}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedCardKey(String(p.id));
                        void handleRazorpayCheckout(p, subStatus === 'ACTIVE');
                      }}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '9px',
                        border: 'none',
                        background: `linear-gradient(135deg, ${ESPRESSO_THEME.caramelGold}, ${ESPRESSO_THEME.mochaBrown})`,
                        color: '#FFFFFF',
                        fontSize: '0.82rem',
                        fontWeight: 700,
                        cursor: processingPlanId !== null ? 'wait' : 'pointer',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        boxShadow: '0 4px 12px rgba(140, 91, 61, 0.28)',
                      }}
                    >
                      <CreditCard size={14} />
                      <span>{processingPlanId === p.id ? 'Opening Razorpay...' : `Pay Now ${formatInr(p.finalPrice)}`}</span>
                    </button>
                  )}
                </div>
              );
            })}

            {/* 5th Card: Custom Cafe Plan */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => {
                setSelectedCardKey('CUSTOM');
                setCustomModalOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setSelectedCardKey('CUSTOM');
                  setCustomModalOpen(true);
                }
              }}
              className={`cafe-plan-card${selectedCardKey === 'CUSTOM' ? ' cafe-plan-card-active' : ''}`}
              style={{
                backgroundColor: ESPRESSO_THEME.surface,
                borderRadius: '14px',
                border: selectedCardKey === 'CUSTOM' ? `2px solid ${ESPRESSO_THEME.caramelGold}` : `1.5px dashed ${ESPRESSO_THEME.caramelGold}`,
                padding: '18px 16px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxShadow: ESPRESSO_THEME.shadow.card,
                minWidth: 0,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '12px' }}>
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                      padding: '3px 9px',
                      borderRadius: '999px',
                      backgroundColor: ESPRESSO_THEME.subtle,
                      color: ESPRESSO_THEME.caramelGold,
                      border: `1px solid ${ESPRESSO_THEME.border}`,
                    }}
                  >
                    CUSTOM
                  </span>
                  <span style={{ fontSize: '0.74rem', color: ESPRESSO_THEME.secondaryText, fontWeight: 500 }}>
                    Unlimited users
                  </span>
                </div>

                <h3 style={{ margin: '0 0 6px', fontSize: '1.05rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, lineHeight: 1.3 }}>
                  Custom Cafe Plan
                </h3>
                <p style={{ margin: '0 0 14px', fontSize: '0.78rem', color: ESPRESSO_THEME.secondaryText, lineHeight: 1.45, minHeight: '42px' }}>
                  Tailored multi-branch licensing, custom user limits, API access &amp; dedicated support.
                </p>

                <div style={{ fontSize: '1.45rem', fontWeight: 900, color: ESPRESSO_THEME.mochaBrown, lineHeight: 1.15 }}>
                  Custom Quote
                </div>
                <div style={{ fontSize: '0.73rem', color: ESPRESSO_THEME.secondaryText, marginTop: '4px', marginBottom: '14px' }}>
                  Flexible billing &amp; GST invoicing
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginBottom: '16px', fontSize: '0.78rem', color: ESPRESSO_THEME.primaryText }}>
                  {['Custom Branches & Seats', 'Priority Onboarding', 'Tailored SLA & Modules'].map((feat) => (
                    <div key={feat} style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <Sparkles size={14} color={ESPRESSO_THEME.caramelGold} style={{ flexShrink: 0 }} />
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                className="cafe-plan-btn-secondary"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedCardKey('CUSTOM');
                  setCustomModalOpen(true);
                }}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '9px',
                  border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                  backgroundColor: ESPRESSO_THEME.subtle,
                  color: ESPRESSO_THEME.espressoBrown,
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                Request Custom Plan
              </button>
            </div>
          </div>
        )
      )}

      {/* Clear Subscription, Renewal, Cancellation, Refund, Tax & Store Billing Disclosures */}
      {activeTab === 'PLANS' && (
        <div
          style={{
            marginTop: '18px',
            backgroundColor: ESPRESSO_THEME.surface,
            borderRadius: '14px',
            border: `1px solid ${ESPRESSO_THEME.border}`,
            padding: '18px 20px',
            boxShadow: ESPRESSO_THEME.shadow.card,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
            <div style={{ fontSize: '0.96rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown }}>
              Subscription Terms, Taxes &amp; Policy Disclosures
            </div>
            {selectedPaidPlan && (
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: ESPRESSO_THEME.mochaBrown, backgroundColor: ESPRESSO_THEME.subtle, padding: '4px 10px', borderRadius: '999px', border: `1px solid ${ESPRESSO_THEME.border}` }}>
                Selected: {cleanPlanTitle(selectedPaidPlan.name)} — {formatInr(selectedPaidPlan.finalPrice)} (incl. {selectedPaidPlan.gstRate ?? 18}% GST) •{' '}
                {selectedPaidPlan.planType === 'LIFETIME'
                  ? 'Lifetime'
                  : selectedPaidPlan.durationMonths
                    ? `${selectedPaidPlan.durationMonths} Month(s)`
                    : `${selectedPaidPlan.durationDays || 365} Day(s)`}
              </div>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px', fontSize: '0.79rem', color: ESPRESSO_THEME.primaryText, lineHeight: 1.5 }}>
            <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
              <strong style={{ color: ESPRESSO_THEME.espressoBrown }}>28-Day Free Trial:</strong> New businesses receive 1 automatic 28-day trial on registration. Upgrading early preserves remaining trial/active validity.
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
              <strong style={{ color: ESPRESSO_THEME.espressoBrown }}>Applicable Taxes (18% GST):</strong> Displayed prices include Base + {selectedPaidPlan?.gstRate ?? 18}% GST (CGST + SGST intra-state or IGST inter-state) with Tax Invoice PDF.
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
              <strong style={{ color: ESPRESSO_THEME.espressoBrown }}>Renewal Conditions:</strong> Manual user-initiated renewal on Web via Razorpay (no silent auto-debit); remaining valid paid days extend on renewal.
            </div>
            <div style={{ padding: '10px 12px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle }}>
              <strong style={{ color: ESPRESSO_THEME.espressoBrown }}>Cancellation &amp; Refunds:</strong> Rejected/cancelled eligible Razorpay payments refund to original source in 5–7 business days. Store apps follow Apple IAP / Google Play Billing rules.
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', marginTop: '12px', fontSize: '0.78rem' }}>
            <a href="/subscription-policy" target="_blank" rel="noopener noreferrer" style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 700, textDecoration: 'underline' }}>
              Subscription Policy
            </a>
            <a href="/refund-policy" target="_blank" rel="noopener noreferrer" style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 700, textDecoration: 'underline' }}>
              Refund Policy
            </a>
            <a href="/cancellation-policy" target="_blank" rel="noopener noreferrer" style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 700, textDecoration: 'underline' }}>
              Cancellation Policy
            </a>
            <a href="/terms-and-conditions" target="_blank" rel="noopener noreferrer" style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 700, textDecoration: 'underline' }}>
              Terms &amp; Conditions
            </a>
            <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 700, textDecoration: 'underline' }}>
              Privacy Policy
            </a>
          </div>
        </div>
      )}

      {/* TAB 2: PAYMENT HISTORY */}
      {activeTab === 'PAYMENTS' && (
        <div
          style={{
            backgroundColor: ESPRESSO_THEME.surface,
            borderRadius: '14px',
            border: `1px solid ${ESPRESSO_THEME.border}`,
            boxShadow: ESPRESSO_THEME.shadow.card,
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${ESPRESSO_THEME.border}`, fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>Subscription Payment History</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: ESPRESSO_THEME.secondaryText }}>{payments.length} records</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: ESPRESSO_THEME.subtle, borderBottom: `1px solid ${ESPRESSO_THEME.border}`, color: ESPRESSO_THEME.secondaryText, textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 14px' }}>Payment Ref</th>
                  <th style={{ padding: '12px 14px' }}>Plan</th>
                  <th style={{ padding: '12px 14px' }}>Gateway / Mode</th>
                  <th style={{ padding: '12px 14px' }}>UTR / Ref ID</th>
                  <th style={{ padding: '12px 14px' }}>Total Paid</th>
                  <th style={{ padding: '12px 14px' }}>Status</th>
                  <th style={{ padding: '12px 14px' }}>Date</th>
                  <th style={{ padding: '12px 14px' }}>Invoice</th>
                </tr>
              </thead>
              <tbody>
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: ESPRESSO_THEME.secondaryText }}>
                      No subscription payments recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((pay) => {
                    const st = String(pay.status || '').toUpperCase();
                    const badge =
                      st === 'SUCCESS' || st === 'PAID'
                        ? ESPRESSO_THEME.badge.success
                        : st === 'PENDING'
                        ? ESPRESSO_THEME.badge.warning
                        : ESPRESSO_THEME.badge.danger;
                    return (
                      <tr key={pay.id} style={{ borderBottom: `1px solid ${ESPRESSO_THEME.borderSubtle}` }}>
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: ESPRESSO_THEME.espressoBrown }}>{pay.paymentRef}</td>
                        <td style={{ padding: '12px 14px' }}>{cleanPlanTitle(pay.planName)}</td>
                        <td style={{ padding: '12px 14px' }}>
                          {pay.gateway || 'RAZORPAY'}
                          {pay.paymentMethod ? ` (${pay.paymentMethod.toUpperCase()})` : ''}
                        </td>
                        <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '0.8rem' }}>{pay.gatewayPaymentId || '—'}</td>
                        <td style={{ padding: '12px 14px', fontWeight: 700 }}>{formatInr(pay.totalAmount)}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 700, backgroundColor: badge.bg, color: badge.text, border: `1px solid ${badge.border}` }}>
                            {st}
                          </span>
                        </td>
                        <td style={{ padding: '12px 14px', color: ESPRESSO_THEME.secondaryText }}>{formatDateShort(pay.paidAtUtc || pay.createdAt)}</td>
                        <td style={{ padding: '12px 14px' }}>
                          {pay.invoiceId ? (
                            <button
                              type="button"
                              onClick={() => void handleDownloadInvoicePdf({ id: pay.invoiceId!, invoiceNumber: `INV-${pay.paymentRef}` })}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '5px 10px',
                                borderRadius: '7px',
                                border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                                backgroundColor: ESPRESSO_THEME.subtle,
                                color: ESPRESSO_THEME.espressoBrown,
                                fontSize: '0.74rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                              }}
                            >
                              <Download size={12} /> PDF
                            </button>
                          ) : '—'}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: GST INVOICES */}
      {activeTab === 'INVOICES' && (
        <div
          style={{
            backgroundColor: ESPRESSO_THEME.surface,
            borderRadius: '14px',
            border: `1px solid ${ESPRESSO_THEME.border}`,
            boxShadow: ESPRESSO_THEME.shadow.card,
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '14px 18px', borderBottom: `1px solid ${ESPRESSO_THEME.border}`, fontWeight: 800, color: ESPRESSO_THEME.espressoBrown, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>GST Tax Invoices</span>
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: ESPRESSO_THEME.secondaryText }}>{invoices.length} invoices</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ backgroundColor: ESPRESSO_THEME.subtle, borderBottom: `1px solid ${ESPRESSO_THEME.border}`, color: ESPRESSO_THEME.secondaryText, textAlign: 'left', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '12px 14px' }}>Invoice #</th>
                  <th style={{ padding: '12px 14px' }}>Plan</th>
                  <th style={{ padding: '12px 14px' }}>Taxable</th>
                  <th style={{ padding: '12px 14px' }}>GST (CGST/SGST/IGST)</th>
                  <th style={{ padding: '12px 14px' }}>Total</th>
                  <th style={{ padding: '12px 14px' }}>Issued Date</th>
                  <th style={{ padding: '12px 14px' }}>PDF</th>
                </tr>
              </thead>
              <tbody>
                {invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: ESPRESSO_THEME.secondaryText }}>
                      No GST invoices generated yet. Invoices appear once payment is approved.
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const gstSum = Number(inv.cgstAmount || 0) + Number(inv.sgstAmount || 0) + Number(inv.igstAmount || 0);
                    return (
                      <tr key={inv.id} style={{ borderBottom: `1px solid ${ESPRESSO_THEME.borderSubtle}` }}>
                        <td style={{ padding: '12px 14px', fontWeight: 700, color: ESPRESSO_THEME.espressoBrown }}>{inv.invoiceNumber}</td>
                        <td style={{ padding: '12px 14px' }}>{cleanPlanTitle(inv.planName)}</td>
                        <td style={{ padding: '12px 14px' }}>{formatInr(inv.taxableAmount)}</td>
                        <td style={{ padding: '12px 14px' }}>{formatInr(gstSum)}</td>
                        <td style={{ padding: '12px 14px', fontWeight: 700 }}>{formatInr(inv.finalAmount)}</td>
                        <td style={{ padding: '12px 14px', color: ESPRESSO_THEME.secondaryText }}>{formatDateShort(inv.issuedAtUtc)}</td>
                        <td style={{ padding: '12px 14px' }}>
                          <button
                            type="button"
                            onClick={() => void handleDownloadInvoicePdf(inv)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '6px 12px',
                              borderRadius: '8px',
                              border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                              backgroundColor: ESPRESSO_THEME.subtle,
                              color: ESPRESSO_THEME.espressoBrown,
                              fontSize: '0.78rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            <Download size={14} /> PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: SUBMIT OFFLINE / UPI PAYMENT (Image 2 Layout in Cafe Theme) */}
      {upiModalPlan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(36, 24, 17, 0.56)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 110,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '470px',
              maxHeight: '92vh',
              overflowY: 'auto',
              backgroundColor: ESPRESSO_THEME.surface,
              borderRadius: '16px',
              border: `1px solid ${ESPRESSO_THEME.border}`,
              boxShadow: ESPRESSO_THEME.shadow.modal,
              color: ESPRESSO_THEME.espressoBrown,
            }}
          >
            {/* Header */}
            <div
              style={{
                padding: '16px 20px',
                borderBottom: `1px solid ${ESPRESSO_THEME.border}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                position: 'sticky',
                top: 0,
                backgroundColor: ESPRESSO_THEME.surface,
                zIndex: 2,
              }}
            >
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown }}>
                Submit Offline / UPI Payment
              </h3>
              <button
                type="button"
                onClick={() => setUpiModalPlan(null)}
                style={{
                  background: ESPRESSO_THEME.subtle,
                  border: `1px solid ${ESPRESSO_THEME.border}`,
                  borderRadius: '8px',
                  padding: '5px',
                  cursor: 'pointer',
                  color: ESPRESSO_THEME.secondaryText,
                  display: 'flex',
                  alignItems: 'center',
                }}
              >
                <X size={17} />
              </button>
            </div>

            <form onSubmit={handleSubmitOfflineProof} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {gatewayFallbackNote && (
                <div
                  style={{
                    backgroundColor: '#FAF0E4',
                    border: '1px solid #DEC3AA',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    fontSize: '0.8rem',
                    color: ESPRESSO_THEME.mochaBrown,
                    fontWeight: 600,
                    lineHeight: 1.4,
                  }}
                >
                  {gatewayFallbackNote}
                </div>
              )}

              {hasActiveRemainingPlan && (
                <div
                  style={{
                    backgroundColor: '#EDF5EE',
                    border: '1px solid #B9DEC0',
                    borderRadius: '10px',
                    padding: '10px 12px',
                    fontSize: '0.8rem',
                    color: '#1E6E43',
                    fontWeight: 600,
                    lineHeight: 1.45,
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '8px',
                  }}
                >
                  <CheckCircle2 size={16} color={ESPRESSO_THEME.successGreen} style={{ flexShrink: 0, marginTop: '2px' }} />
                  <span>
                    Your current <strong>{activePlanName}</strong> still has <strong>{daysRemaining} day(s)</strong> remaining (expires {formatDateShort(expiresAt)}). You can upgrade now — your new plan will continue seamlessly once the current plan ends.
                  </span>
                </div>
              )}

              {/* Plan & QR Summary Card */}
              <div
                style={{
                  backgroundColor: ESPRESSO_THEME.subtle,
                  border: `1px solid ${ESPRESSO_THEME.border}`,
                  borderRadius: '12px',
                  padding: '12px 14px',
                  fontSize: '0.84rem',
                  lineHeight: 1.5,
                }}
              >
                <div>
                  <strong>Plan:</strong> {cleanPlanTitle(upiModalPlan.name)} ({upiModalPlan.planType})
                </div>
                <div>
                  <strong>Payable Amount:</strong>{' '}
                  <span style={{ color: ESPRESSO_THEME.mochaBrown, fontWeight: 800 }}>{formatInr(upiModalPlan.finalPrice)}</span>{' '}
                  <span style={{ color: ESPRESSO_THEME.secondaryText }}>(incl. {upiModalPlan.gstRate ?? 18}% GST)</span>
                </div>

                {/* Live QR Box */}
                <div
                  style={{
                    marginTop: '10px',
                    backgroundColor: ESPRESSO_THEME.surface,
                    border: `1px solid ${ESPRESSO_THEME.border}`,
                    borderRadius: '10px',
                    padding: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px',
                  }}
                >
                  <img
                    src={qrImageUrl}
                    alt="UPI Payment QR"
                    style={{ width: '78px', height: '78px', borderRadius: '6px', border: `1px solid ${ESPRESSO_THEME.borderSubtle}`, flexShrink: 0 }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.84rem', color: ESPRESSO_THEME.espressoBrown }}>
                      Scan &amp; Pay via any UPI App
                    </div>
                    <div style={{ fontSize: '0.78rem', color: ESPRESSO_THEME.secondaryText, display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', flexWrap: 'wrap' }}>
                      <span>UPI ID: <strong style={{ color: ESPRESSO_THEME.espressoBrown }}>{MERCHANT_UPI}</strong></span>
                      <button
                        type="button"
                        onClick={() => void handleCopyUpi()}
                        title="Copy UPI ID"
                        style={{
                          background: ESPRESSO_THEME.subtle,
                          border: `1px solid ${ESPRESSO_THEME.border}`,
                          borderRadius: '5px',
                          padding: '2px 6px',
                          cursor: 'pointer',
                          color: ESPRESSO_THEME.mochaBrown,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '3px',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                        }}
                      >
                        {copiedUpi ? <Check size={11} /> : <Copy size={11} />}
                        {copiedUpi ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: ESPRESSO_THEME.secondaryText, marginTop: '4px' }}>
                      After payment, enter UTR &amp; upload screenshot below.
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment Mode */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px', color: ESPRESSO_THEME.espressoBrown }}>
                  Payment Mode *
                </label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    border: `1px solid ${ESPRESSO_THEME.border}`,
                    backgroundColor: ESPRESSO_THEME.surface,
                    color: ESPRESSO_THEME.espressoBrown,
                    fontSize: '0.86rem',
                    boxSizing: 'border-box',
                  }}
                >
                  <option value="UPI / QR (GPay / PhonePe / Paytm)">UPI / QR (GPay / PhonePe / Paytm)</option>
                  <option value="Bank Transfer (NEFT / IMPS / RTGS)">Bank Transfer (NEFT / IMPS / RTGS)</option>
                  <option value="Cash / Cheque">Cash / Cheque</option>
                </select>
              </div>

              {/* UTR */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px', color: ESPRESSO_THEME.espressoBrown }}>
                  UTR / Transaction Reference Number *
                </label>
                <input
                  type="text"
                  required
                  value={utrNumber}
                  onChange={(e) => setUtrNumber(e.target.value)}
                  placeholder="e.g. 432198765432 or Cash Receipt #"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    border: `1px solid ${ESPRESSO_THEME.border}`,
                    backgroundColor: ESPRESSO_THEME.surface,
                    color: ESPRESSO_THEME.espressoBrown,
                    fontSize: '0.86rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Payment Screenshot Upload */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px', color: ESPRESSO_THEME.espressoBrown }}>
                  Payment Verification Screenshot *
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => handleScreenshotFile(e.target.files?.[0])}
                  style={{ display: 'none' }}
                />
                {screenshotUri ? (
                  <div
                    style={{
                      border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                      backgroundColor: ESPRESSO_THEME.subtle,
                      borderRadius: '10px',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '10px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                      <img src={screenshotUri} alt="Payment proof preview" style={{ width: '44px', height: '44px', objectFit: 'cover', borderRadius: '6px', border: `1px solid ${ESPRESSO_THEME.border}` }} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.82rem', fontWeight: 700, color: ESPRESSO_THEME.espressoBrown, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {screenshotName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: ESPRESSO_THEME.successGreen, fontWeight: 600 }}>Screenshot attached</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => { setScreenshotUri(null); setScreenshotName(''); }}
                      style={{ background: '#FDF0EE', border: '1px solid #F8CAC4', borderRadius: '7px', padding: '5px 8px', cursor: 'pointer', color: ESPRESSO_THEME.errorRed, display: 'flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', fontWeight: 700 }}
                    >
                      <Trash2 size={13} /> Remove
                    </button>
                  </div>
                ) : (
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleScreenshotFile(e.dataTransfer.files?.[0]);
                    }}
                    style={{
                      border: `1.5px dashed ${ESPRESSO_THEME.caramelGold}`,
                      backgroundColor: '#FDF9F4',
                      borderRadius: '10px',
                      padding: '16px 14px',
                      textAlign: 'center',
                      cursor: 'pointer',
                    }}
                  >
                    <UploadCloud size={22} color={ESPRESSO_THEME.caramelGold} style={{ margin: '0 auto 6px', display: 'block' }} />
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: ESPRESSO_THEME.mochaBrown }}>
                      Upload Payment Screenshot (Compulsory)
                    </div>
                    <div style={{ fontSize: '0.74rem', color: ESPRESSO_THEME.secondaryText, marginTop: '2px' }}>
                      PNG, JPG, WEBP up to 5MB
                    </div>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px', color: ESPRESSO_THEME.espressoBrown }}>
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Paid via PhonePe for Cafe business renewal"
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '9px',
                    border: `1px solid ${ESPRESSO_THEME.border}`,
                    backgroundColor: ESPRESSO_THEME.surface,
                    color: ESPRESSO_THEME.espressoBrown,
                    fontSize: '0.86rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setUpiModalPlan(null)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '9px',
                    border: `1px solid ${ESPRESSO_THEME.border}`,
                    backgroundColor: ESPRESSO_THEME.surface,
                    color: ESPRESSO_THEME.espressoBrown,
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!canSubmitProof}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '9px',
                    border: 'none',
                    background: canSubmitProof
                      ? `linear-gradient(135deg, ${ESPRESSO_THEME.caramelGold}, ${ESPRESSO_THEME.mochaBrown})`
                      : '#D9CFC5',
                    color: '#FFFFFF',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: canSubmitProof ? 'pointer' : 'not-allowed',
                  }}
                >
                  {submittingProof ? 'Submitting...' : 'Submit Payment Proof'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: REQUEST CUSTOM PLAN */}
      {customModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(36, 24, 17, 0.56)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 110,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '440px',
              backgroundColor: ESPRESSO_THEME.surface,
              borderRadius: '16px',
              border: `1px solid ${ESPRESSO_THEME.border}`,
              boxShadow: ESPRESSO_THEME.shadow.modal,
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '16px 20px', borderBottom: `1px solid ${ESPRESSO_THEME.border}`, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: ESPRESSO_THEME.espressoBrown }}>
                Request Custom Cafe Plan
              </h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                style={{ background: ESPRESSO_THEME.subtle, border: `1px solid ${ESPRESSO_THEME.border}`, borderRadius: '8px', padding: '5px', cursor: 'pointer', color: ESPRESSO_THEME.secondaryText, display: 'flex' }}
              >
                <X size={17} />
              </button>
            </div>
            <form onSubmit={handleCustomPlanSubmit} style={{ padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px', color: ESPRESSO_THEME.espressoBrown }}>
                    Total Outlets / Branches
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={customOutlets}
                    onChange={(e) => setCustomOutlets(e.target.value)}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: `1px solid ${ESPRESSO_THEME.border}`, boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px', color: ESPRESSO_THEME.espressoBrown }}>
                    Expected Users
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={customUsers}
                    onChange={(e) => setCustomUsers(e.target.value)}
                    style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: `1px solid ${ESPRESSO_THEME.border}`, boxSizing: 'border-box' }}
                  />
                </div>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px', color: ESPRESSO_THEME.espressoBrown }}>
                  Custom Requirements / Notes
                </label>
                <textarea
                  rows={3}
                  value={customNotes}
                  onChange={(e) => setCustomNotes(e.target.value)}
                  placeholder="Tell us about your custom modules, SLA, or multi-city rollout needs..."
                  style={{ width: '100%', padding: '9px 11px', borderRadius: '8px', border: `1px solid ${ESPRESSO_THEME.border}`, boxSizing: 'border-box', fontFamily: 'inherit' }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(false)}
                  style={{ padding: '9px 15px', borderRadius: '8px', border: `1px solid ${ESPRESSO_THEME.border}`, backgroundColor: ESPRESSO_THEME.surface, color: ESPRESSO_THEME.espressoBrown, fontWeight: 700, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingCustom}
                  style={{ padding: '9px 16px', borderRadius: '8px', border: 'none', background: `linear-gradient(135deg, ${ESPRESSO_THEME.caramelGold}, ${ESPRESSO_THEME.mochaBrown})`, color: '#FFFFFF', fontWeight: 700, cursor: 'pointer' }}
                >
                  {submittingCustom ? 'Sending...' : 'Submit Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* MODAL 3: FINAL UPGRADE COMPLETION & CONTINUATION MESSAGE */}
      {upgradeConfirmation && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(36, 24, 17, 0.58)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            zIndex: 120,
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '470px',
              backgroundColor: ESPRESSO_THEME.surface,
              borderRadius: '16px',
              border: `1px solid ${ESPRESSO_THEME.border}`,
              boxShadow: ESPRESSO_THEME.shadow.modal,
              overflow: 'hidden',
              color: ESPRESSO_THEME.espressoBrown,
            }}
          >
            <div style={{ padding: '20px 22px 14px', borderBottom: `1px solid ${ESPRESSO_THEME.borderSubtle}`, display: 'flex', alignItems: 'center', gap: '12px', backgroundColor: '#EDF5EE' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #B9DEC0', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <CheckCircle2 size={22} color={ESPRESSO_THEME.successGreen} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#14532D' }}>
                  {upgradeConfirmation.instantActivated ? 'Payment Successful & Plan Activated' : 'Upgrade Plan Process Completed'}
                </h3>
                {upgradeConfirmation.paymentRef && (
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#1E6E43', marginTop: '2px', fontFamily: 'monospace' }}>
                    Ref: {upgradeConfirmation.paymentRef}{upgradeConfirmation.gatewayPaymentId ? ` • ${upgradeConfirmation.gatewayPaymentId}` : ''}
                  </div>
                )}
              </div>
            </div>

            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ padding: '12px 14px', borderRadius: '10px', backgroundColor: ESPRESSO_THEME.subtle, border: `1px solid ${ESPRESSO_THEME.border}`, fontSize: '0.86rem', lineHeight: 1.5 }}>
                <div><strong>Plan:</strong> {upgradeConfirmation.planName}</div>
                <div><strong>Previous Plan:</strong> {upgradeConfirmation.currentPlanName}</div>
              </div>

              {upgradeConfirmation.instantActivated ? (
                <div style={{ padding: '13px 14px', borderRadius: '10px', backgroundColor: '#EDF5EE', border: '1px solid #B9DEC0', color: '#14532D', fontSize: '0.88rem', lineHeight: 1.55, fontWeight: 600 }}>
                  {upgradeConfirmation.hasPreviousActivePlan
                    ? `Your Razorpay payment is verified! Your remaining ${upgradeConfirmation.currentDaysRemaining} day(s) from ${upgradeConfirmation.currentPlanName} were preserved and extended seamlessly.`
                    : `Your Razorpay payment is verified and ${upgradeConfirmation.planName} is now ACTIVE!`}
                </div>
              ) : upgradeConfirmation.hasPreviousActivePlan ? (
                <div style={{ padding: '13px 14px', borderRadius: '10px', backgroundColor: '#EDF5EE', border: '1px solid #B9DEC0', color: '#14532D', fontSize: '0.88rem', lineHeight: 1.55, fontWeight: 600 }}>
                  Your upgraded plan (<strong>{upgradeConfirmation.planName}</strong>) will continue automatically once your current active plan (<strong>{upgradeConfirmation.currentPlanName}</strong> — {upgradeConfirmation.currentDaysRemaining} day(s) left, expires {formatDateShort(upgradeConfirmation.currentExpiresAt)}) ends.
                </div>
              ) : (
                <div style={{ padding: '13px 14px', borderRadius: '10px', backgroundColor: '#FAF0E4', border: '1px solid #DEC3AA', color: ESPRESSO_THEME.mochaBrown, fontSize: '0.86rem', lineHeight: 1.5, fontWeight: 600 }}>
                  Your Razorpay payment has been received and verified. Super Admin will review (Approve / Reject) and activate <strong>{upgradeConfirmation.planName}</strong> shortly.
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
                {upgradeConfirmation.invoiceId && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadInvoicePdf({ id: upgradeConfirmation.invoiceId!, invoiceNumber: `INV-${upgradeConfirmation.paymentRef || upgradeConfirmation.invoiceId}` })}
                    style={{
                      padding: '10px 16px',
                      borderRadius: '9px',
                      border: `1px solid ${ESPRESSO_THEME.caramelGold}`,
                      backgroundColor: ESPRESSO_THEME.subtle,
                      color: ESPRESSO_THEME.espressoBrown,
                      fontSize: '0.84rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                    }}
                  >
                    <Download size={14} /> Download Invoice
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setUpgradeConfirmation(null)}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '9px',
                    border: 'none',
                    background: `linear-gradient(135deg, ${ESPRESSO_THEME.caramelGold}, ${ESPRESSO_THEME.mochaBrown})`,
                    color: '#FFFFFF',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
