import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import { CreditCard, Search, Eye, RotateCcw, IndianRupee, Clock, XCircle, CheckCircle2, RefreshCw, FileText } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { superAdminApi } from '../../../services/superAdminApi';
import { useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { downloadCsvFile, downloadPdfDoc, triggerDirectDownload } from '../../../utils/exportDownloadService';
import { PageResponse, PlatformApiResponse } from '../../../types/superAdmin';
import { useToast } from '../../../context/ToastContext';
import { SaModal, SaDownloadMenu, SaPagination, SaStatusBadge, SaInfoBanner, SaInfoGrid, SaBreakdownList, saCardStyle, saInputStyle, saSecondaryBtn } from '../components/SuperAdminUI';

export const PaymentsPage: React.FC = () => {
  const location = useLocation();
  const routeState = (location.state as { focusPaymentRef?: string; filterStatus?: string } | null) || null;
  const { showToast } = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [allPaymentsForKpis, setAllPaymentsForKpis] = useState<any[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [search, setSearch] = useState(() => routeState?.focusPaymentRef || '');
  const [statusFilter, setStatusFilter] = useState(() => routeState?.filterStatus || 'ALL');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<any>(null);
  const [invoiceByPaymentId, setInvoiceByPaymentId] = useState<Record<number, number>>({});
  const [expiryByBizId, setExpiryByBizId] = useState<Record<number, string>>({});

  const loadPayments = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [res, allRes, invRes, subRes] = await Promise.all([
        superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/payments', {
          params: {
            search: search.trim() || undefined,
            status: statusFilter !== 'ALL' ? statusFilter : undefined,
            page,
            size: 15,
          },
        }),
        superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/payments', { params: { page: 0, size: 500 } }).catch(() => null),
        superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/invoices', { params: { page: 0, size: 500 } }).catch(() => null),
        superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/subscriptions', { params: { page: 0, size: 500 } }).catch(() => null),
      ]);
      setRows(res.data.data.content || []);
      setTotalPages(res.data.data.totalPages || 0);
      setTotalElements(res.data.data.totalElements || 0);
      if (allRes) setAllPaymentsForKpis(allRes.data.data.content || []);
      if (invRes) {
        const invMap: Record<number, number> = {};
        (invRes.data.data.content || []).forEach((inv: any) => {
          if (inv?.paymentId && inv?.id) {
            invMap[Number(inv.paymentId)] = Number(inv.id);
          }
        });
        setInvoiceByPaymentId(invMap);
      }
      if (subRes?.data?.data?.content) {
        const expMap: Record<number, string> = {};
        (subRes.data.data.content || []).forEach((s: any) => {
          if (s?.businessId != null) {
            expMap[Number(s.businessId)] =
              s.planType === 'LIFETIME' ? 'Lifetime' : s.expiresAtUtc ? String(s.expiresAtUtc).slice(0, 10) : '—';
          }
        });
        setExpiryByBizId(expMap);
      }
    } catch (err: any) {
      if (!silent) showToast('error', err?.message || 'Failed to load payments');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, statusFilter, showToast]);

  useEffect(() => {
    if (routeState?.focusPaymentRef) {
      setSearch(routeState.focusPaymentRef);
      setPage(0);
    } else if (routeState?.filterStatus) {
      setStatusFilter(routeState.filterStatus);
      setPage(0);
    }
  }, [routeState?.focusPaymentRef, routeState?.filterStatus]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  useSuperAdminLiveSync(() => {
    void loadPayments(true);
  }, [loadPayments]);

  const openDetail = async (id: number) => {
    try {
      const res = await superAdminApi.get<PlatformApiResponse<any>>(`/superadmin/payments/${id}`);
      setDetail(res.data.data);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to load payment history details');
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

  const getExportPayments = async () => {
    try {
      const res = await superAdminApi.get<PlatformApiResponse<PageResponse<any>>>('/superadmin/payments', {
        params: {
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          page: 0,
          size: 500,
        },
      });
      return res.data?.data?.content || visibleRows;
    } catch {
      return visibleRows;
    }
  };

  const handleExportCsv = async () => {
    try {
      const exportRows = await getExportPayments();
      const dateStamp = new Date().toISOString().slice(0, 10);
      const headers = ['Payment Ref', 'Gateway / UTR Ref', 'Date & Time', 'Customer', 'Plan', 'Taxable (INR)', 'GST Rate (%)', 'Total Amount (INR)', 'Payment Mode', 'Status'];
      const body = exportRows.map((r: any) => [
        r.paymentRef || '-',
        r.gatewayPaymentId || r.gatewayOrderId || '-',
        formatPaymentDateTime(r.paidAtUtc || r.createdAt),
        r.customerName || r.businessName || '-',
        r.planName || '-',
        r.taxableAmount ?? 0,
        r.gstRate ?? 18,
        r.totalAmount ?? 0,
        !r.gateway || r.gateway === 'MANUAL_UPI' ? 'UPI / Offline' : r.gateway,
        r.status || '-',
      ]);
      downloadCsvFile(`payment-history-${dateStamp}.csv`, [headers, ...body]);
      showToast('success', 'Payment history CSV report downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'CSV export failed');
    }
  };

  const handleExportPdf = async () => {
    try {
      const exportRows = await getExportPayments();
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(16);
      doc.text('Payment & Finance History Report', 14, 16);
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')} | Total Records: ${exportRows.length}`,
        14,
        23
      );
      autoTable(doc, {
        startY: 28,
        head: [['Payment Ref', 'UTR / Gateway ID', 'Date & Time', 'Customer', 'Plan', 'Taxable', 'Total (INR)', 'Mode', 'Status']],
        body: exportRows.map((r: any) => [
          r.paymentRef || '—',
          r.gatewayPaymentId || r.gatewayOrderId || '—',
          formatPaymentDateTime(r.paidAtUtc || r.createdAt),
          r.customerName || r.businessName || '—',
          r.planName || '—',
          `Rs. ${Number(r.taxableAmount || 0).toFixed(2)}`,
          `Rs. ${Number(r.totalAmount || 0).toFixed(2)}`,
          !r.gateway || r.gateway === 'MANUAL_UPI' ? 'UPI / Offline' : r.gateway,
          r.status || '—',
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [20, 55, 110] },
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadPdfDoc(doc, `payment-history-${dateStamp}.pdf`);
      showToast('success', 'Payment history PDF report downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'PDF export failed');
    }
  };

  const formatPaymentDateTime = (raw?: string) => {
    if (!raw) return '—';
    const d = new Date(raw.endsWith('Z') ? raw : `${raw}Z`);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16).replace('T', ' ');
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const kpis = useMemo(() => {
    let settledAmt = 0;
    let pendingCnt = 0;
    let failedCnt = 0;
    let refundCnt = 0;
    allPaymentsForKpis.forEach((p) => {
      const st = String(p.status || '').toUpperCase();
      if (st === 'SUCCESS') settledAmt += Number(p.totalAmount || 0);
      else if (st === 'PENDING') pendingCnt += 1;
      else if (st === 'FAILED') failedCnt += 1;
      else if (st === 'REFUNDED' || st === 'PARTIALLY_REFUNDED') refundCnt += 1;
    });
    return { settledAmt, pendingCnt, failedCnt, refundCnt };
  }, [allPaymentsForKpis]);

  const visibleRows = rows;

  return (
    <div>
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CreditCard size={24} color="#14376E" /> Payment History
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13.5px', color: '#64748B' }}>
            All Cafe subscription transactions, Razorpay payment verification details, expiry dates, and GST invoices.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <SaDownloadMenu
            onDownloadCsv={handleExportCsv}
            onDownloadPdf={handleExportPdf}
            title="Download Payment History Report"
            csvSubtitle="Payment History (.csv)"
            pdfSubtitle="Payment History (.pdf)"
          />
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => { void loadPayments(); showToast('success', 'Payment history refreshed'); }}
            style={{ ...saSecondaryBtn, width: '40px', height: '40px', padding: 0, justifyContent: 'center' }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

          {/* 4 Summary Action Cards */}
          <div className="sa-grid-4" style={{ marginBottom: '18px' }}>
            {[
              {
                key: 'SUCCESS',
                label: 'Settled Collections (₹)',
                value: `₹${kpis.settledAmt.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                color: '#059669',
                icon: IndianRupee,
                onClick: () => { setStatusFilter((p) => (p === 'SUCCESS' ? 'ALL' : 'SUCCESS')); setPage(0); },
              },
              {
                key: 'PENDING',
                label: 'Pending Settlements',
                value: kpis.pendingCnt,
                color: '#D97706',
                icon: Clock,
                onClick: () => { setStatusFilter((p) => (p === 'PENDING' ? 'ALL' : 'PENDING')); setPage(0); },
              },
              {
                key: 'FAILED',
                label: 'Failed Transactions (Click Filter)',
                value: kpis.failedCnt,
                color: '#DC2626',
                icon: XCircle,
                onClick: () => { setStatusFilter((p) => (p === 'FAILED' ? 'ALL' : 'FAILED')); setPage(0); },
              },
              {
                key: 'REFUNDED',
                label: 'Refunds Processed',
                value: kpis.refundCnt,
                color: '#6D28D9',
                icon: RotateCcw,
                onClick: () => { setStatusFilter((p) => (p === 'REFUNDED' ? 'ALL' : 'REFUNDED')); setPage(0); },
              },
            ].map((card) => {
              const Icon = card.icon;
              const active = statusFilter === card.key;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={card.onClick}
                  style={{
                    ...saCardStyle,
                    padding: '16px 18px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    textAlign: 'left',
                    cursor: 'pointer',
                    border: active ? `2px solid ${card.color}` : '1px solid #E2E8F0',
                    background: active ? `${card.color}0D` : '#FFFFFF',
                  }}
                >
                  <div>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{card.label}</div>
                    <div style={{ fontSize: '23px', fontWeight: 800, color: '#0F274D', marginTop: '4px' }}>{card.value}</div>
                  </div>
                  <div style={{ padding: '10px', borderRadius: '10px', background: `${card.color}18`, color: card.color }}>
                    <Icon size={20} />
                  </div>
                </button>
              );
            })}
          </div>

          <div style={{ ...saCardStyle, padding: '14px', marginBottom: '16px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 260px' }}>
              <Search size={16} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
              <input placeholder="Search payment ref, UTR, customer, business, branch..." value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} style={{ ...saInputStyle, paddingLeft: '36px' }} />
            </div>
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, width: '195px' }}>
              <option value="ALL">All Statuses</option>
              <option value="SUCCESS">Success</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
              <option value="REFUNDED">Refunded</option>
              <option value="PARTIALLY_REFUNDED">Partially Refunded</option>
            </select>
          </div>

          <div style={{ ...saCardStyle, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'center', color: '#475569', fontSize: '13px' }}>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Payment Ref</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Date &amp; Time</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Cafe &amp; Tenant ID</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Plan &amp; Expiry</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Amount &amp; GST</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Payment Mode</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>History Details</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>Loading payment history...</td></tr>
                  ) : visibleRows.length === 0 ? (
                    <tr><td colSpan={8} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>No payment history recorded yet.</td></tr>
                  ) : visibleRows.map((r) => (
                    <tr key={r.id} style={{ borderBottom: '1px solid #F1F5F9', textAlign: 'center' }}>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 700, color: '#0F274D' }}>{r.paymentRef}</div>
                        <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '2px', fontFamily: 'monospace' }}>{r.gatewayPaymentId || r.gatewayOrderId || '-'}</div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center', fontSize: '13px', color: '#475569', whiteSpace: 'nowrap' }}>
                        {formatPaymentDateTime(r.paidAtUtc || r.createdAt)}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 700, color: '#0F274D' }}>{r.businessName || r.customerName}</div>
                        {r.businessId && <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>Tenant #{r.businessId}</div>}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 600, color: '#0F274D' }}>{r.planName || '—'}</div>
                        <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
                          Exp: {r.businessId && expiryByBizId[Number(r.businessId)] ? expiryByBizId[Number(r.businessId)] : '—'}
                          {r.isRenewal && (
                            <span style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '999px', background: '#DBEAFE', color: '#1D4ED8', fontWeight: 700, fontSize: '10.5px' }}>
                              RENEWAL
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ fontWeight: 700 }}>₹{r.totalAmount}</div>
                        <div style={{ fontSize: '13px', color: '#475569', marginTop: '2px' }}>Taxable: ₹{r.taxableAmount} • GST {r.gstRate}%</div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, background: '#EBF1FA', color: '#0F274D', border: '1px solid #C3D4EC' }}>
                          <CheckCircle2 size={12} />
                          {!r.gateway || r.gateway === 'MANUAL_UPI' ? 'UPI / Offline' : r.gateway}
                          {r.paymentMethod ? ` (${String(r.paymentMethod).toUpperCase()})` : ''}
                        </span>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}><SaStatusBadge status={r.status} /></td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '6px' }}>
                          <button type="button" title="View Payment Details" aria-label="View Payment Details" onClick={() => openDetail(r.id)} style={{ ...saSecondaryBtn, padding: '6px 11px', fontSize: '12.5px', gap: '5px' }}>
                            <Eye size={14} />
                            <span>View</span>
                          </button>
                          {(r.invoiceId || invoiceByPaymentId[r.id]) && (
                            <button
                              type="button"
                              title="Download GST Invoice PDF"
                              aria-label="Download GST Invoice PDF"
                              onClick={() => void handleDownloadInvoice(r.invoiceId || invoiceByPaymentId[r.id])}
                              style={{ ...saSecondaryBtn, padding: '6px 8px', color: '#1C488D', borderColor: '#BFDBFE', background: '#EFF6FF' }}
                            >
                              <FileText size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
        <SaPagination page={page} totalPages={totalPages} totalElements={totalElements} onPageChange={setPage} />
      </div>

      <SaModal open={Boolean(detail)} title="Payment History Detail" onClose={() => setDetail(null)} maxWidth="580px">
        {detail && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            <SaInfoBanner
              eyebrow={detail.payment.planName || 'Subscription Payment'}
              title={`₹${Number(detail.payment.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
              subtitle={detail.payment.customerName || detail.payment.businessName || '—'}
              right={
                <>
                  <SaStatusBadge status={detail.payment.status} />
                  <span style={{ fontSize: '12px', color: '#475569', fontWeight: 600 }}>
                    {formatPaymentDateTime(detail.payment.paidAtUtc || detail.payment.createdAt)}
                  </span>
                </>
              }
            />

            <SaInfoGrid
              fields={[
                { label: 'Payment Reference', value: detail.payment.paymentRef || '—', mono: true },
                { label: 'Payment Mode', value: !detail.payment.gateway || detail.payment.gateway === 'MANUAL_UPI' ? 'UPI / Offline' : detail.payment.gateway },
                { label: 'UTR / Transaction ID', value: detail.payment.gatewayPaymentId || '—', mono: true },
                { label: 'Order Reference', value: detail.payment.gatewayOrderId || '—', mono: true },
              ]}
            />

            <SaBreakdownList
              title="Tax & Amount Breakdown"
              rows={[
                { label: 'Base Price', value: `₹${Number(detail.payment.baseAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                { label: 'Taxable Amount', value: `₹${Number(detail.payment.taxableAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` },
                { label: 'CGST', value: `₹${Number(detail.payment.cgstAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, muted: true },
                { label: 'SGST', value: `₹${Number(detail.payment.sgstAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, muted: true },
                ...(Number(detail.payment.igstAmount || 0) > 0
                  ? [{ label: 'IGST', value: `₹${Number(detail.payment.igstAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, muted: true }]
                  : []),
                ...(Number(detail.payment.refundedAmount || 0) > 0
                  ? [{ label: 'Refunded Amount', value: `-₹${Number(detail.payment.refundedAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, muted: true }]
                  : []),
                { label: 'Total Paid', value: `₹${Number(detail.payment.totalAmount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, highlight: true },
              ]}
            />

            {(detail.refunds || []).length > 0 && (
              <div style={{ borderRadius: '12px', border: '1px solid #E2E8F0', overflow: 'hidden' }}>
                <div style={{ padding: '9px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', fontSize: '11.5px', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Refund History
                </div>
                <div style={{ padding: '8px 14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {detail.refunds.map((rf: any) => (
                    <div key={rf.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '13.5px', gap: '8px' }}>
                      <div>
                        <span style={{ fontWeight: 700, fontFamily: 'monospace' }}>{rf.refundRef}</span>
                        {rf.reason && <span style={{ color: '#64748B' }}> — {rf.reason}</span>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <strong>₹{rf.amount}</strong>
                        <SaStatusBadge status={rf.status} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
              {(detail.invoice?.id || invoiceByPaymentId[detail.payment?.id]) && (
                <button
                  type="button"
                  onClick={() => void handleDownloadInvoice(detail.invoice?.id || invoiceByPaymentId[detail.payment?.id])}
                  style={saSecondaryBtn}
                >
                  <FileText size={14} /> Download Invoice PDF
                </button>
              )}
              <button type="button" onClick={() => setDetail(null)} style={saSecondaryBtn}>Close</button>
            </div>
          </div>
        )}
      </SaModal>
    </div>
  );
};
