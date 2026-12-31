import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { Layers, Search, RefreshCw, Eye, CheckCircle2, Clock, AlertTriangle, XCircle, FileText, Ban, PlayCircle, RotateCcw } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { superAdminApi } from '../../../services/superAdminApi';
import { notifySuperAdminSync, useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { downloadCsvFile, downloadPdfDoc, triggerDirectDownload } from '../../../utils/exportDownloadService';
import { PageResponse, PlatformApiResponse } from '../../../types/superAdmin';
import { useToast } from '../../../context/ToastContext';
import { SaModal, SaConfirmModal, SaDownloadMenu, SaPagination, SaStatusBadge, SaInfoBanner, SaInfoGrid, SaSegmentedTabs, saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn } from '../components/SuperAdminUI';
import { SubscriptionPlansPage } from './SubscriptionPlansPage';
import { FreeTrialManagementPage } from './FreeTrialManagementPage';

export const SubscriptionsPage: React.FC = () => {
  const location = useLocation();
  const routeState = (location.state as { businessName?: string; focusPending?: boolean } | null) || null;
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<'SUBSCRIPTIONS' | 'PLANS' | 'TRIALS'>('SUBSCRIPTIONS');
  const [rows, setRows] = useState<any[]>([]);
  const [allSubsForCounts, setAllSubsForCounts] = useState<any[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [search, setSearch] = useState(() => routeState?.businessName || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [planTypeFilter, setPlanTypeFilter] = useState('ALL');
  const [expiringOnly, setExpiringOnly] = useState(false);
  const [pendingApprovalOnly, setPendingApprovalOnly] = useState(() => Boolean(routeState?.focusPending && !routeState?.businessName));
  const [loading, setLoading] = useState(true);

  const [detailModal, setDetailModal] = useState<any>(null);
  const [approvingPayId, setApprovingPayId] = useState<number | null>(null);
  const [rejectingPayId, setRejectingPayId] = useState<number | null>(null);
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => Promise<void> } | null>(null);

  const loadSubs = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/subscriptions', {
        params: {
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          planType: planTypeFilter !== 'ALL' ? planTypeFilter : undefined,
          page,
          size: 15,
        },
      });
      setRows(res.data.data.content || []);
      setTotalPages(res.data.data.totalPages || 0);
      setTotalElements(res.data.data.totalElements || 0);
    } catch (err: any) {
      if (!silent) showToast('error', err?.message || 'Failed to load subscriptions');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, statusFilter, planTypeFilter, showToast]);

  const loadLookups = useCallback(() => {
    superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/subscriptions', { params: { page: 0, size: 500 } })
      .then((r) => setAllSubsForCounts(r.data.data.content || [])).catch(() => {});
  }, []);

  const summaryCounts = useMemo(() => {
    let active = 0;
    let trial = 0;
    let expiringSoon = 0;
    let expired = 0;
    let pendingApproval = 0;
    allSubsForCounts.forEach((s) => {
      const st = String(s.status || '').toUpperCase();
      if (st === 'ACTIVE') active += 1;
      else if (st === 'TRIAL') trial += 1;
      else if (st === 'EXPIRED') expired += 1;
      if ((st === 'ACTIVE' || st === 'TRIAL') && s.planType !== 'LIFETIME' && Number(s.daysRemaining ?? 999) <= 7) {
        expiringSoon += 1;
      }
      if (String(s.latestPaymentStatus || '').toUpperCase() === 'PENDING' && s.latestPaymentId) {
        pendingApproval += 1;
      }
    });
    return { active, trial, expiringSoon, expired, pendingApproval };
  }, [allSubsForCounts]);

  const visibleRows = useMemo(() => {
    const source = pendingApprovalOnly ? allSubsForCounts : rows;
    return source.filter((r) => {
      if (pendingApprovalOnly) {
        if (String(r.latestPaymentStatus || '').toUpperCase() !== 'PENDING' || !r.latestPaymentId) {
          return false;
        }
      }
      if (expiringOnly) {
        const st = String(r.status || '').toUpperCase();
        if (!((st === 'ACTIVE' || st === 'TRIAL') && r.planType !== 'LIFETIME' && Number(r.daysRemaining ?? 999) <= 7)) {
          return false;
        }
      }
      return true;
    });
  }, [rows, allSubsForCounts, expiringOnly, pendingApprovalOnly]);

  useEffect(() => {
    if (routeState?.businessName) {
      setSearch(routeState.businessName);
      setPendingApprovalOnly(false);
      setPage(0);
    } else if (routeState?.focusPending) {
      setPendingApprovalOnly(true);
      setPage(0);
    }
  }, [routeState?.businessName, routeState?.focusPending]);

  useEffect(() => {
    loadSubs();
  }, [loadSubs]);

  useEffect(() => {
    loadLookups();
  }, [loadLookups]);

  useSuperAdminLiveSync(() => {
    void loadSubs(true);
    loadLookups();
  }, [loadSubs, loadLookups]);

  const handleAction = (id: number, action: 'suspend' | 'reactivate' | 'cancel') => {
    const isCancel = action === 'cancel';
    setConfirmState({
      title: isCancel ? 'Cancel Subscription & Refund' : `Confirm ${action}`,
      message: isCancel
        ? `Cancel subscription #${id}? Any paid or captured subscription amount will be refunded automatically (via Razorpay if paid online).`
        : `Confirm ${action} on subscription #${id}?`,
      onConfirm: async () => {
        try {
          await superAdminApi.post(`/superadmin/subscriptions/${id}/${action}`, {
            notes: isCancel ? 'Cancelled and refunded by Super Admin' : `Manual ${action}`,
          });
          showToast('success', isCancel ? 'Subscription cancelled & paid amount refunded!' : `Subscription ${action} completed`);
          notifySuperAdminSync('SUBSCRIPTION_UPDATED');
          notifySuperAdminSync('PAYMENT_RECORDED');
          await loadSubs();
          loadLookups();
        } catch (err: any) {
          showToast('error', err?.message || `Action ${action} failed`);
        }
      },
    });
  };

  const openDetail = async (id: number, businessId?: number) => {
    try {
      const [subRes, payRes] = await Promise.all([
        superAdminApi.get<PlatformApiResponse<any>>(`/superadmin/subscriptions/${id}`),
        businessId
          ? superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/payments', {
              params: { businessId, page: 0, size: 25 },
            }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const data = subRes.data.data;
      let bizPayments = payRes?.data?.data?.content || [];
      if (!businessId && data?.subscription?.businessId) {
        const fallbackPay = await superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/payments', {
          params: { businessId: data.subscription.businessId, page: 0, size: 25 },
        }).catch(() => null);
        bizPayments = fallbackPay?.data?.data?.content || [];
      }
      setDetailModal({ ...data, payments: bizPayments });
    } catch (err: any) {
      showToast('error', err?.message || 'Could not load subscription history');
    }
  };

  const handleDownloadInvoice = async (invoiceId: number) => {
    try {
      const res = await superAdminApi.get(`/superadmin/invoices/${invoiceId}/pdf`, { responseType: 'blob' });
      triggerDirectDownload(new Blob([res.data], { type: 'application/pdf' }), `invoice-${invoiceId}.pdf`);
      showToast('success', 'GST Invoice PDF downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to download invoice PDF');
    }
  };

  const handleApprovePayment = async (row: any) => {
    if (!row?.latestPaymentId) return;
    setApprovingPayId(row.latestPaymentId);
    try {
      await superAdminApi.post(`/superadmin/payments/${row.latestPaymentId}/approve`);
      showToast('success', `Payment ${row.latestPaymentRef || ''} approved & plan activated for ${row.customerName || row.businessName}!`);
      notifySuperAdminSync('SUBSCRIPTION_UPDATED', { businessId: row.businessId });
      notifySuperAdminSync('PAYMENT_RECORDED', { businessId: row.businessId });
      setDetailModal(null);
      await loadSubs(true);
      loadLookups();
    } catch (err: any) {
      showToast('error', err?.message || 'Payment approval failed');
    } finally {
      setApprovingPayId(null);
    }
  };

  const handleRejectPayment = (row: any) => {
    if (!row?.latestPaymentId) return;
    const payId = row.latestPaymentId;
    setConfirmState({
      title: 'Reject Payment & Issue Refund',
      message: `Reject payment ${row.latestPaymentRef || ''} (₹${Number(row.latestPaymentAmount || 0).toLocaleString('en-IN')}) for ${row.customerName || row.businessName}? If paid via Razorpay, the full amount will be refunded automatically.`,
      onConfirm: async () => {
        setRejectingPayId(payId);
        try {
          await superAdminApi.post(`/superadmin/payments/${payId}/reject`, {
            reason: 'Rejected by Super Admin from Subscription Management',
          });
          showToast('success', `Payment ${row.latestPaymentRef || ''} rejected & refunded!`);
          notifySuperAdminSync('SUBSCRIPTION_UPDATED', { businessId: row.businessId });
          notifySuperAdminSync('PAYMENT_RECORDED', { businessId: row.businessId });
          setDetailModal(null);
          await loadSubs(true);
          loadLookups();
        } catch (err: any) {
          showToast('error', err?.message || 'Payment reject/refund failed');
        } finally {
          setRejectingPayId(null);
        }
      },
    });
  };

  const cleanPlanName = (name?: string) => String(name || '').replace(/\s*\(Per Branch\)/gi, '').trim() || '—';

  const getExportRows = async () => {
    try {
      const res = await superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/subscriptions', {
        params: {
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          planType: planTypeFilter !== 'ALL' ? planTypeFilter : undefined,
          page: 0,
          size: 500,
        },
      });
      const fetched = res.data?.data?.content || visibleRows;
      return fetched.filter((r: any) => {
        if (pendingApprovalOnly && (String(r.latestPaymentStatus || '').toUpperCase() !== 'PENDING' || !r.latestPaymentId)) {
          return false;
        }
        if (expiringOnly) {
          const st = String(r.status || '').toUpperCase();
          if (!((st === 'ACTIVE' || st === 'TRIAL') && r.planType !== 'LIFETIME' && Number(r.daysRemaining ?? 999) <= 7)) {
            return false;
          }
        }
        return true;
      });
    } catch {
      return visibleRows;
    }
  };

  const handleExportCsv = async () => {
    try {
      const exportRows = await getExportRows();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const headers = ['ID', 'Customer', 'Plan', 'Plan Type', 'Start Date', 'Expiry Date', 'Days Left', 'Latest Payment (INR)', 'Payment Mode', 'Payment Ref', 'Payment Status', 'Sub Status'];
      const body = exportRows.map((r: any) => [
        r.id ?? '',
        r.customerName || r.businessName || '',
        cleanPlanName(r.planName),
        r.planType || '',
        r.startsAtUtc?.slice(0, 10) || '-',
        r.planType === 'LIFETIME' ? 'Lifetime' : (r.expiresAtUtc?.slice(0, 10) || '-'),
        r.planType === 'LIFETIME' ? 'Lifetime' : (r.daysRemaining ?? ''),
        r.latestPaymentAmount ?? 0,
        !r.latestPaymentGateway || r.latestPaymentGateway === 'MANUAL_UPI' ? 'UPI' : r.latestPaymentGateway,
        r.latestPaymentRef || '-',
        r.latestPaymentStatus || (r.status === 'TRIAL' ? 'TRIAL' : '-'),
        r.status || '',
      ]);
      downloadCsvFile(`subscriptions-report-${dateStamp}.csv`, [headers, ...body]);
      showToast('success', 'Subscriptions CSV report downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'CSV export failed');
    }
  };

  const handleExportPdf = async () => {
    try {
      const exportRows = await getExportRows();
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(16);
      doc.text('Subscription Management Report', 14, 16);
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')} | Total Subscriptions: ${exportRows.length}`,
        14,
        23
      );
      autoTable(doc, {
        startY: 28,
        head: [['ID', 'Customer', 'Plan', 'Validity', 'Latest Payment', 'Payment Ref', 'Pay Status', 'Sub Status']],
        body: exportRows.map((r: any) => {
          const startShort = r.startsAtUtc?.slice(0, 10) || '-';
          const expShort = r.planType === 'LIFETIME' ? 'Lifetime' : (r.expiresAtUtc?.slice(0, 10) || '-');
          const modeLabel = !r.latestPaymentGateway || r.latestPaymentGateway === 'MANUAL_UPI' ? 'UPI' : r.latestPaymentGateway;
          return [
            r.id ?? '',
            r.customerName || r.businessName || '—',
            cleanPlanName(r.planName),
            r.planType === 'LIFETIME' ? `${startShort} -> Lifetime` : `${startShort} -> ${expShort} (${r.daysRemaining ?? 0}d)`,
            r.latestPaymentId ? `Rs. ${Number(r.latestPaymentAmount || 0).toLocaleString('en-IN')} (${modeLabel})` : (r.status === 'TRIAL' ? 'Free Trial' : '—'),
            r.latestPaymentRef || '—',
            r.latestPaymentStatus || '—',
            r.status || '—',
          ];
        }),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [20, 55, 110] },
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadPdfDoc(doc, `subscriptions-report-${dateStamp}.pdf`);
      showToast('success', 'Subscriptions PDF report downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'PDF export failed');
    }
  };

  return (
    <div>
      {/* Integrated Page Header + Sleek Section Switcher */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
            {activeTab === 'PLANS' ? (
              <><FileText size={24} color="#14376E" /> Cafe Subscription Plans Catalog</>
            ) : activeTab === 'TRIALS' ? (
              <><Clock size={24} color="#14376E" /> 28-Day Free Trial Management</>
            ) : (
              <><Layers size={24} color="#14376E" /> Subscription Management</>
            )}
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }}>
          <SaSegmentedTabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as 'SUBSCRIPTIONS' | 'PLANS' | 'TRIALS')}
            items={[
              { key: 'SUBSCRIPTIONS', label: 'Subscriptions', icon: <Layers size={15} /> },
              { key: 'PLANS', label: 'Subscription Plans', icon: <FileText size={15} /> },
              { key: 'TRIALS', label: '28-Day Free Trials', icon: <Clock size={15} /> },
            ]}
          />
          {activeTab === 'SUBSCRIPTIONS' && (
            <>
              <SaDownloadMenu
                onDownloadCsv={handleExportCsv}
                onDownloadPdf={handleExportPdf}
                title="Download Subscriptions Report"
                csvSubtitle="Subscriptions (.csv)"
                pdfSubtitle="Subscriptions (.pdf)"
              />
              <button
                type="button"
                title="Refresh"
                aria-label="Refresh"
                onClick={() => { void loadSubs(); loadLookups(); showToast('success', 'Subscriptions refreshed'); }}
                style={{ ...saSecondaryBtn, height: '40px', width: '40px', padding: 0, justifyContent: 'center' }}
              >
                <RefreshCw size={16} />
              </button>
            </>
          )}
        </div>
      </div>

      {activeTab === 'PLANS' ? (
        <SubscriptionPlansPage embedded />
      ) : activeTab === 'TRIALS' ? (
        <FreeTrialManagementPage embedded />
      ) : (
        <>

          {/* 4 Filter Action Cards matching Image 1 */}
          <div className="sa-grid-4" style={{ marginBottom: '18px', alignItems: 'stretch' }}>
            {[
              {
                key: 'ACTIVE',
                label: 'Purchased / Active Plans',
                count: summaryCounts.active,
                color: '#059669',
                icon: CheckCircle2,
                active: statusFilter === 'ACTIVE' && !expiringOnly,
                onClick: () => {
                  setExpiringOnly(false);
                  setStatusFilter((prev) => (prev === 'ACTIVE' ? 'ALL' : 'ACTIVE'));
                  setPage(0);
                },
              },
              {
                key: 'TRIAL',
                label: '28-Day Free Trials',
                count: summaryCounts.trial,
                color: '#1C488D',
                icon: Clock,
                active: statusFilter === 'TRIAL' && !expiringOnly,
                onClick: () => {
                  setExpiringOnly(false);
                  setStatusFilter((prev) => (prev === 'TRIAL' ? 'ALL' : 'TRIAL'));
                  setPage(0);
                },
              },
              {
                key: 'EXPIRING',
                label: 'Expiring Soon (≤ 7 Days)',
                count: summaryCounts.expiringSoon,
                color: '#D97706',
                icon: AlertTriangle,
                active: expiringOnly,
                onClick: () => {
                  setStatusFilter('ALL');
                  setExpiringOnly((prev) => !prev);
                  setPage(0);
                },
              },
              {
                key: 'EXPIRED',
                label: 'Expired Subscriptions',
                count: summaryCounts.expired,
                color: '#DC2626',
                icon: XCircle,
                active: statusFilter === 'EXPIRED' && !expiringOnly,
                onClick: () => {
                  setExpiringOnly(false);
                  setStatusFilter((prev) => (prev === 'EXPIRED' ? 'ALL' : 'EXPIRED'));
                  setPage(0);
                },
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={card.onClick}
                  style={{
                    ...saCardStyle,
                    padding: '16px 18px',
                    minHeight: '88px',
                    height: '100%',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '12px',
                    textAlign: 'left',
                    cursor: 'pointer',
                    border: card.active ? `2px solid ${card.color}` : '1px solid #E2E8F0',
                    background: card.active ? `${card.color}0D` : '#FFFFFF',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', lineHeight: 1.3 }}>{card.label}</div>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: '#0F274D', marginTop: '4px', lineHeight: 1.1 }}>{card.count}</div>
                  </div>
                  <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: `${card.color}18`, color: card.color, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon size={20} />
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ ...saCardStyle, padding: '14px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
              <input placeholder="Search customer name..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} style={{ ...saInputStyle, height: '40px', paddingLeft: '36px' }} />
            </div>
            <select value={statusFilter} onChange={(e) => { setExpiringOnly(false); setStatusFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, height: '40px', width: '165px' }}>
              <option value="ALL">All Statuses</option>
              <option value="TRIAL">Trial</option>
              <option value="ACTIVE">Active</option>
              <option value="EXPIRED">Expired</option>
              <option value="PENDING">Pending</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <select value={planTypeFilter} onChange={(e) => { setPlanTypeFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, height: '40px', width: '175px' }}>
              <option value="ALL">All Plans</option>
              <option value="TRIAL">28-Day Free Trial</option>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="HALF_YEARLY">Half-Yearly</option>
              <option value="YEARLY">Yearly</option>
              <option value="THREE_YEAR">3-Year</option>
              <option value="LIFETIME">Lifetime</option>
            </select>
            {(summaryCounts.pendingApproval > 0 || pendingApprovalOnly) && (
              <button
                type="button"
                onClick={() => { setPendingApprovalOnly((p) => !p); setExpiringOnly(false); setPage(0); }}
                style={{
                  ...saSecondaryBtn,
                  height: '40px',
                  borderColor: pendingApprovalOnly ? '#D97706' : '#FDE68A',
                  background: pendingApprovalOnly ? '#D97706' : '#FFFBEB',
                  color: pendingApprovalOnly ? '#FFFFFF' : '#92400E',
                  fontWeight: 700,
                }}
              >
                <Clock size={14} />
                <span>Pending Approvals ({summaryCounts.pendingApproval})</span>
              </button>
            )}
          </div>

          <div style={{ ...saCardStyle, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'center', color: '#475569', fontSize: '12.5px', letterSpacing: '0.03em' }}>
                    <th style={{ padding: '12px 14px', textAlign: 'left' }}>CUSTOMER</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>PLAN &amp; VALIDITY</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>LATEST PAYMENT</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>SUB STATUS</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>HISTORY &amp; VERIFY</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>Loading subscriptions...</td></tr>
                  ) : visibleRows.length === 0 ? (
                    <tr><td colSpan={5} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>No subscriptions found.</td></tr>
                  ) : visibleRows.map((r) => {
                    const startShort = r.startsAtUtc?.slice(0, 10) || '-';
                    const expShort = r.planType === 'LIFETIME' ? 'Lifetime' : (r.expiresAtUtc?.slice(0, 10) || '-');
                    const hasRecordedPayment = Boolean(r.latestPaymentId);
                    const payPending = String(r.latestPaymentStatus || '').toUpperCase() === 'PENDING';
                    const modeLabel = !r.latestPaymentGateway || r.latestPaymentGateway === 'MANUAL_UPI' ? 'UPI' : r.latestPaymentGateway;
                    return (
                      <tr key={r.id} style={{ borderBottom: '1px solid #F1F5F9', textAlign: 'center' }}>
                        <td style={{ padding: '12px 14px', textAlign: 'left' }}>
                          <div style={{ fontWeight: 700, color: '#0F274D' }}>{r.businessName || r.customerName}</div>
                          {r.businessId && <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>Tenant #{r.businessId}{r.customerName && r.businessName && r.customerName !== r.businessName ? ` • ${r.customerName}` : ''}</div>}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <div style={{ fontWeight: 700, color: '#0F274D' }}>{cleanPlanName(r.planName)}</div>
                          <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                            {r.planType === 'LIFETIME'
                              ? `${startShort} → Lifetime`
                              : `${startShort} → ${expShort} (${r.daysRemaining}d left)`}
                          </div>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          {hasRecordedPayment ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                              <div style={{ fontWeight: 700, color: '#0F274D', fontSize: '13.5px' }}>
                                ₹{Number(r.latestPaymentAmount || 0).toLocaleString('en-IN')} • {modeLabel}
                              </div>
                              <div style={{ fontSize: '11.5px', color: '#64748B' }}>
                                {r.latestPaymentRef}{r.latestPaymentUtr ? ` • UTR: ${r.latestPaymentUtr}` : ''}
                              </div>
                              {String(r.latestPaymentStatus || '').toUpperCase() !== 'SUCCESS' && (
                                <SaStatusBadge status={r.latestPaymentStatus || 'PENDING'} />
                              )}
                            </div>
                          ) : r.planType === 'TRIAL' || r.status === 'TRIAL' ? (
                            <span style={{ color: '#64748B', fontSize: '13px' }}>Free Trial</span>
                          ) : (
                            <span style={{ color: '#94A3B8', fontSize: '13px' }}>No payment recorded</span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <SaStatusBadge status={r.status} />
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap', alignItems: 'center', justifyContent: 'center' }}>
                            <button
                              type="button"
                              title="Subscription & Payment History"
                              onClick={() => openDetail(r.id, r.businessId)}
                              style={{ ...saSecondaryBtn, padding: '6px 10px', fontSize: '12.5px', gap: '5px' }}
                            >
                              <Eye size={14} />
                              <span>History</span>
                            </button>
                            {payPending && r.latestPaymentId && (
                              <>
                                <button
                                  type="button"
                                  disabled={approvingPayId === r.latestPaymentId || rejectingPayId === r.latestPaymentId}
                                  title="Approve Payment & Activate"
                                  onClick={() => void handleApprovePayment(r)}
                                  style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#059669', borderColor: '#A7F3D0', background: '#ECFDF5' }}
                                >
                                  <CheckCircle2 size={14} />
                                </button>
                                <button
                                  type="button"
                                  disabled={approvingPayId === r.latestPaymentId || rejectingPayId === r.latestPaymentId}
                                  title="Reject Payment & Refund"
                                  onClick={() => handleRejectPayment(r)}
                                  style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2' }}
                                >
                                  <XCircle size={14} />
                                </button>
                              </>
                            )}
                            {r.status === 'SUSPENDED' || r.status === 'CANCELLED' ? (
                              <button
                                type="button"
                                title="Reactivate"
                                aria-label="Reactivate"
                                onClick={() => handleAction(r.id, 'reactivate')}
                                style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#047857', borderColor: '#A7F3D0' }}
                              >
                                <PlayCircle size={14} />
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  title="Suspend"
                                  aria-label="Suspend"
                                  onClick={() => handleAction(r.id, 'suspend')}
                                  style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#D97706', borderColor: '#FDE68A' }}
                                >
                                  <Ban size={14} />
                                </button>
                                <button
                                  type="button"
                                  title="Cancel Subscription & Refund Paid Amount"
                                  aria-label="Cancel Subscription & Refund"
                                  onClick={() => handleAction(r.id, 'cancel')}
                                  style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#DC2626', borderColor: '#FECACA', background: '#FEF2F2' }}
                                >
                                  <RotateCcw size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
            </tbody>
          </table>
        </div>
        <SaPagination page={page} totalPages={totalPages} totalElements={totalElements} onPageChange={setPage} />
      </div>

      <SaModal open={Boolean(detailModal)} title="Subscription & Payment History" onClose={() => setDetailModal(null)} maxWidth="760px">
        {detailModal && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <SaInfoBanner
              eyebrow={`Subscription Account${detailModal.subscription.businessId ? ` • Tenant #${detailModal.subscription.businessId}` : ''}`}
              title={detailModal.subscription.businessName || detailModal.subscription.customerName || '—'}
              subtitle={`${cleanPlanName(detailModal.subscription.planName)} • ${detailModal.subscription.planType === 'LIFETIME' ? 'Lifetime' : `${detailModal.subscription.daysRemaining ?? 0}d left`}`}
              right={<SaStatusBadge status={detailModal.subscription.status} />}
            />

            {detailModal.subscription.latestPaymentId && (
              <SaInfoGrid
                fields={[
                  { label: 'Latest Payment Ref', value: detailModal.subscription.latestPaymentRef || '—', mono: true },
                  {
                    label: 'Latest Payment Amount',
                    value: `₹${Number(detailModal.subscription.latestPaymentAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                  },
                  {
                    label: 'Payment Gateway',
                    value: !detailModal.subscription.latestPaymentGateway || detailModal.subscription.latestPaymentGateway === 'MANUAL_UPI'
                      ? 'UPI / Offline'
                      : detailModal.subscription.latestPaymentGateway,
                  },
                  { label: 'Razorpay / Transaction ID', value: detailModal.subscription.latestPaymentUtr || '—', mono: true },
                  { label: 'Payment Status', value: detailModal.subscription.latestPaymentStatus || '—' },
                  {
                    label: 'Validity Expiry',
                    value: detailModal.subscription.planType === 'LIFETIME'
                      ? 'Lifetime'
                      : detailModal.subscription.expiresAtUtc?.slice(0, 10) || '—',
                  },
                ]}
              />
            )}

            {/* Payment Details History */}
            <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '12px' }}>
              <div style={{ padding: '10px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Payment Transactions
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '9px 12px' }}>Payment Ref &amp; Txn ID</th>
                    <th style={{ padding: '9px 12px' }}>Plan</th>
                    <th style={{ padding: '9px 12px' }}>Amount</th>
                    <th style={{ padding: '9px 12px' }}>Mode</th>
                    <th style={{ padding: '9px 12px' }}>Status</th>
                    <th style={{ padding: '9px 12px' }}>Date</th>
                    <th style={{ padding: '9px 12px' }}>Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailModal.payments || []).length === 0 ? (
                    <tr><td colSpan={7} style={{ padding: '16px', textAlign: 'center', color: '#64748B' }}>No payment transactions recorded yet.</td></tr>
                  ) : (detailModal.payments || []).map((p: any) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '9px 12px' }}>
                        <div style={{ fontWeight: 700, color: '#0F274D', fontFamily: 'monospace', fontSize: '12px' }}>{p.paymentRef}</div>
                        <div style={{ fontSize: '11.5px', color: '#64748B', fontFamily: 'monospace' }}>{p.gatewayPaymentId || p.gatewayOrderId || '—'}</div>
                      </td>
                      <td style={{ padding: '9px 12px' }}>{cleanPlanName(p.planName)}</td>
                      <td style={{ padding: '9px 12px', fontWeight: 700 }}>
                        ₹{Number(p.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        {Number(p.refundedAmount || 0) > 0 && (
                          <div style={{ fontSize: '11px', color: '#DC2626', fontWeight: 600 }}>
                            Refunded: ₹{Number(p.refundedAmount).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '9px 12px' }}>
                        {!p.gateway || p.gateway === 'MANUAL_UPI' ? 'UPI' : p.gateway}
                        {p.paymentMethod ? ` (${String(p.paymentMethod).toUpperCase()})` : ''}
                      </td>
                      <td style={{ padding: '9px 12px' }}><SaStatusBadge status={p.status} /></td>
                      <td style={{ padding: '9px 12px', color: '#64748B', whiteSpace: 'nowrap' }}>
                        {(p.paidAtUtc || p.createdAt) ? new Date((p.paidAtUtc || p.createdAt).endsWith('Z') ? (p.paidAtUtc || p.createdAt) : `${p.paidAtUtc || p.createdAt}Z`).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                      </td>
                      <td style={{ padding: '9px 12px' }}>
                        {p.invoiceId ? (
                          <button
                            type="button"
                            onClick={() => void handleDownloadInvoice(p.invoiceId)}
                            style={{ ...saSecondaryBtn, padding: '4px 9px', fontSize: '11.5px' }}
                          >
                            <FileText size={12} /> PDF
                          </button>
                        ) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ overflowX: 'auto', border: '1px solid #E2E8F0', borderRadius: '12px' }}>
              <div style={{ padding: '10px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: '12px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Subscription Audit History
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                    <th style={{ padding: '10px 12px' }}>Action</th>
                    <th style={{ padding: '10px 12px' }}>Status Transition</th>
                    <th style={{ padding: '10px 12px' }}>Notes</th>
                    <th style={{ padding: '10px 12px' }}>Date &amp; Time</th>
                  </tr>
                </thead>
                <tbody>
                  {(detailModal.history || []).length === 0 ? (
                    <tr><td colSpan={4} style={{ padding: '18px', textAlign: 'center', color: '#64748B' }}>No history entries recorded yet.</td></tr>
                  ) : (detailModal.history || []).map((h: any) => (
                    <tr key={h.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0F274D' }}>{h.action}</td>
                      <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                        <span style={{ color: '#64748B' }}>{h.oldStatus || '—'}</span> → <strong style={{ color: '#0F274D' }}>{h.newStatus}</strong>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#334155' }}>{h.notes || '—'}</td>
                      <td style={{ padding: '10px 12px', color: '#64748B', whiteSpace: 'nowrap' }}>
                        {h.createdAt ? new Date(h.createdAt.endsWith('Z') ? h.createdAt : `${h.createdAt}Z`).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              {String(detailModal.subscription.latestPaymentStatus || '').toUpperCase() === 'PENDING' && detailModal.subscription.latestPaymentId && (
                <>
                  <button
                    type="button"
                    disabled={rejectingPayId === detailModal.subscription.latestPaymentId || approvingPayId === detailModal.subscription.latestPaymentId}
                    onClick={() => handleRejectPayment(detailModal.subscription)}
                    style={{ ...saPrimaryBtn, background: '#DC2626' }}
                  >
                    <XCircle size={15} />
                    {rejectingPayId === detailModal.subscription.latestPaymentId ? 'Refunding...' : 'Reject & Refund'}
                  </button>
                  <button
                    type="button"
                    disabled={approvingPayId === detailModal.subscription.latestPaymentId || rejectingPayId === detailModal.subscription.latestPaymentId}
                    onClick={() => void handleApprovePayment(detailModal.subscription)}
                    style={{ ...saPrimaryBtn, background: '#059669' }}
                  >
                    <CheckCircle2 size={15} />
                    {approvingPayId === detailModal.subscription.latestPaymentId ? 'Approving...' : 'Approve & Activate Plan'}
                  </button>
                </>
              )}
              <button type="button" onClick={() => setDetailModal(null)} style={saSecondaryBtn}>Close</button>
            </div>
          </div>
        )}
      </SaModal>

      <SaConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title || 'Confirm'}
        message={confirmState?.message || ''}
        onCancel={() => setConfirmState(null)}
        onConfirm={async () => {
          const fn = confirmState?.onConfirm;
          setConfirmState(null);
          if (fn) await fn();
        }}
      />
        </>
      )}
    </div>
  );
};
