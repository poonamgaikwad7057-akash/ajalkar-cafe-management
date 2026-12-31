import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Search, Download, FileText, RefreshCw, Eye, Trash2 } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { downloadPdfDoc } from '../../../utils/exportDownloadService';
import { superAdminApi } from '../../../services/superAdminApi';
import { notifySuperAdminSync, useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { PageResponse, PlatformApiResponse } from '../../../types/superAdmin';
import { useToast } from '../../../context/ToastContext';
import { SaConfirmModal, SaPagination, SaStatusBadge, saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn } from '../components/SuperAdminUI';

interface BusinessRow {
  id: number;
  businessName: string;
  ownerName: string;
  email: string;
  mobile: string;
  city: string;
  state: string;
  country: string;
  pinCode?: string;
  gstin?: string;
  businessType: string;
  status: string;
  products: string[];
  branchCount: number;
  userCount: number;
  activeSubscriptionCount: number;
  currentPlanId?: number | null;
  currentPlanName?: string;
  currentPlanType?: string | null;
  subscriptionStatus?: string;
  subscriptionExpiresAtUtc?: string | null;
  primaryBranchId?: number | null;
  primarySubscriptionId?: number | null;
  createdAt: string;
}

const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Lifetime';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const BusinessesPage: React.FC = () => {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [rows, setRows] = useState<BusinessRow[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [subFilter, setSubFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);

  const [confirmState, setConfirmState] = useState<{ title: string; message: string; onConfirm: () => Promise<void> } | null>(null);

  const fetchBusinesses = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await superAdminApi.get<PlatformApiResponse<PageResponse<BusinessRow>>>('/superadmin/businesses', {
        params: {
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          businessType: typeFilter !== 'ALL' ? typeFilter : undefined,
          subscriptionStatus: subFilter !== 'ALL' ? subFilter : undefined,
          page,
          size: 12,
        },
      });
      const data = res.data.data;
      setRows(data.content || []);
      setTotalPages(data.totalPages || 0);
      setTotalElements(data.totalElements || 0);
    } catch (err: any) {
      if (!silent) showToast('error', err?.message || 'Failed to load businesses');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [page, search, statusFilter, typeFilter, subFilter, showToast]);

  useEffect(() => {
    fetchBusinesses();
  }, [fetchBusinesses]);

  useSuperAdminLiveSync(() => {
    void fetchBusinesses(true);
  }, [fetchBusinesses]);

  const handleStatusChange = (row: BusinessRow, nextStatus: string) => {
    setConfirmState({
      title: 'Confirm Business Status',
      message: `Change status of "${row.businessName}" to ${nextStatus}?`,
      onConfirm: async () => {
        try {
          await superAdminApi.patch(`/superadmin/businesses/${row.id}/status`, { status: nextStatus });
          showToast('success', `Business marked as ${nextStatus}`);
          notifySuperAdminSync('BUSINESS_UPDATED', { businessId: row.id });
          fetchBusinesses();
        } catch (err: any) {
          showToast('error', err?.message || 'Status update failed');
        }
      },
    });
  };

  const handleDeleteBusiness = (row: BusinessRow) => {
    setConfirmState({
      title: 'Delete Business',
      message: `Permanently delete "${row.businessName}" (#${row.id}) and all its branches, users, and records? This cannot be undone.`,
      onConfirm: async () => {
        try {
          await superAdminApi.delete(`/superadmin/businesses/${row.id}`);
          showToast('success', `Business "${row.businessName}" deleted`);
          notifySuperAdminSync('BUSINESS_UPDATED', { businessId: row.id });
          fetchBusinesses();
        } catch (err: any) {
          showToast('error', err?.message || 'Failed to delete business');
        }
      },
    });
  };

  const handleExportCsv = async () => {
    try {
      const res = await superAdminApi.get('/superadmin/businesses/export', {
        params: { search: search.trim() || undefined, status: statusFilter !== 'ALL' ? statusFilter : undefined },
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const a = document.createElement('a');
      a.href = url;
      a.download = 'businesses.csv';
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast('error', err?.message || 'Export failed');
    }
  };

  const handleExportPdf = async () => {
    try {
      const res = await superAdminApi.get<PlatformApiResponse<PageResponse<BusinessRow>>>('/superadmin/businesses', {
        params: {
          search: search.trim() || undefined,
          status: statusFilter !== 'ALL' ? statusFilter : undefined,
          businessType: typeFilter !== 'ALL' ? typeFilter : undefined,
          subscriptionStatus: subFilter !== 'ALL' ? subFilter : undefined,
          page: 0,
          size: 500,
        },
      }).catch(() => null);
      const exportRows: BusinessRow[] = res?.data?.data?.content || rows;
      const doc = new jsPDF({ orientation: 'landscape' });
      doc.setFontSize(16);
      doc.text('Business Management Report', 14, 16);
      doc.setFontSize(10);
      doc.setTextColor(100);
      doc.text(
        `Generated: ${new Date().toLocaleString('en-IN')} | Total Businesses: ${exportRows.length}`,
        14,
        23
      );
      autoTable(doc, {
        startY: 28,
        head: [['ID', 'Business Name', 'Type', 'Owner', 'Email', 'Mobile', 'Location', 'Plan / Trial', 'Expiry', 'Branches', 'Users', 'Status']],
        body: exportRows.map((b) => [
          b.id,
          b.businessName || '—',
          b.businessType || '—',
          b.ownerName || '—',
          b.email || '—',
          b.mobile || '—',
          [b.city, b.state].filter(Boolean).join(', ') || '—',
          `${b.currentPlanName || 'No Plan'} (${b.subscriptionStatus || 'NONE'})`,
          b.subscriptionStatus && b.subscriptionStatus !== 'NONE'
            ? (b.currentPlanType === 'LIFETIME' ? 'Lifetime' : fmtDate(b.subscriptionExpiresAtUtc))
            : '—',
          b.branchCount ?? 0,
          b.userCount ?? 0,
          b.status || '—',
        ]),
        styles: { fontSize: 8 },
        headStyles: { fillColor: [79, 70, 229] },
      });
      const dateStamp = new Date().toISOString().slice(0, 10);
      downloadPdfDoc(doc, `business-management-report-${dateStamp}.pdf`);
      showToast('success', 'Business Management PDF report downloaded');
    } catch (err: any) {
      showToast('error', err?.message || 'PDF export failed');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '20px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Building2 size={24} color="#14376E" /> Business Management
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleExportCsv}
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
            title="Download Business Report CSV"
            aria-label="Download Business Report CSV"
          >
            <Download size={16} />
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
            title="Download Business Report PDF"
            aria-label="Download Business Report PDF"
          >
            <FileText size={16} />
          </button>
          <button
            type="button"
            onClick={() => { void fetchBusinesses(); showToast('success', 'Businesses refreshed'); }}
            style={{ ...saPrimaryBtn, padding: '9px 11px' }}
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div style={{ ...saCardStyle, padding: '14px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search size={16} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#475569' }} />
          <input
            type="text"
            placeholder="Search business, owner, email, mobile, city..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
            style={{ ...saInputStyle, paddingLeft: '36px' }}
          />
        </div>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, width: '175px' }}>
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="INACTIVE">Inactive</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="ARCHIVED">Archived</option>
        </select>
        <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, width: '165px' }}>
          <option value="ALL">All Types</option>
          <option value="SINGLE">Single</option>
          <option value="MULTIPLE">Multiple</option>
        </select>
        <select value={subFilter} onChange={(e) => { setSubFilter(e.target.value); setPage(0); }} style={{ ...saInputStyle, width: '175px' }}>
          <option value="ALL">All Plans / Trials</option>
          <option value="TRIAL">On Trial</option>
          <option value="ACTIVE">Paid Active</option>
          <option value="EXPIRED">Expired</option>
          <option value="SUSPENDED">Sub Suspended</option>
          <option value="NONE">No Plan</option>
        </select>
      </div>

      {/* Table */}
      <div style={{ ...saCardStyle, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569', fontSize: '13px' }}>
                <th style={{ padding: '12px 14px' }}>Business</th>
                <th style={{ padding: '12px 14px' }}>Owner & Contact</th>
                <th style={{ padding: '12px 14px' }}>Location</th>
                <th style={{ padding: '12px 14px' }}>Current Plan / Trial</th>
                <th style={{ padding: '12px 14px' }}>Branches / Users</th>
                <th style={{ padding: '12px 14px' }}>Status</th>
                <th style={{ padding: '12px 14px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>Loading businesses...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>No businesses match your filters.</td></tr>
              ) : rows.map((row) => (
                <tr key={row.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 700, color: '#0F274D' }}>{row.businessName}</div>
                    <div style={{ fontSize: '13.5px', color: '#475569', marginTop: '2px' }}>
                      #{row.id} • {row.businessType} {row.gstin ? `• GSTIN: ${row.gstin}` : ''}
                    </div>
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ fontWeight: 600, color: '#334155' }}>{row.ownerName || '-'}</div>
                    <div style={{ fontSize: '13.5px', color: '#475569', marginTop: '2px' }}>{row.email || '-'} • {row.mobile || '-'}</div>
                  </td>
                  <td style={{ padding: '12px 14px', color: '#475569' }}>
                    {[row.city, row.state].filter(Boolean).join(', ') || '-'}
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    {(() => {
                      const subSt = String(row.subscriptionStatus || 'NONE').toUpperCase();
                      const bizSt = String(row.status || 'ACTIVE').toUpperCase();
                      const cleanPlan = String(row.currentPlanName || '').replace(/\s*\(Per Branch\)/gi, '').trim();
                      const showSubBadge = subSt !== 'ACTIVE' || bizSt !== 'ACTIVE';
                      return (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            {showSubBadge && <SaStatusBadge status={subSt} />}
                            <span style={{ fontWeight: 700, color: '#0F274D', fontSize: '13.5px' }}>
                              {cleanPlan || 'No Plan'}
                            </span>
                          </div>
                          <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>
                            {row.subscriptionStatus && row.subscriptionStatus !== 'NONE'
                              ? (row.currentPlanType === 'LIFETIME'
                                  ? 'Lifetime Validity'
                                  : `Expires: ${fmtDate(row.subscriptionExpiresAtUtc)}`)
                              : 'Not assigned yet'}
                          </div>
                        </>
                      );
                    })()}
                  </td>
                  <td style={{ padding: '12px 14px', color: '#334155' }}>
                    <strong>{row.branchCount}</strong> branches • <strong>{row.userCount}</strong> users
                  </td>
                  <td style={{ padding: '12px 14px' }}><SaStatusBadge status={row.status} /></td>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', gap: '6px', flexWrap: 'nowrap', alignItems: 'center' }}>
                      <button
                        type="button"
                        title="Manage"
                        aria-label="Manage"
                        onClick={() => navigate(`/superadmin/businesses/${row.id}`)}
                        style={{ ...saPrimaryBtn, padding: '7px 9px' }}
                      >
                        <Eye size={15} />
                      </button>
                      <select
                        aria-label="Status action"
                        value=""
                        onChange={(e) => { if (e.target.value) handleStatusChange(row, e.target.value); }}
                        style={{ ...saInputStyle, width: '110px', minHeight: '34px', padding: '4px 8px', fontSize: '13px' }}
                      >
                        <option value="">Status...</option>
                        <option value="ACTIVE">Activate</option>
                        <option value="INACTIVE">Deactivate</option>
                        <option value="SUSPENDED">Suspend</option>
                        <option value="ARCHIVED">Archive</option>
                      </select>
                      {row.id > 1 && (
                        <button
                          type="button"
                          title="Delete Business"
                          aria-label="Delete Business"
                          onClick={() => handleDeleteBusiness(row)}
                          style={{ ...saSecondaryBtn, padding: '7px 9px', borderColor: '#FCA5A5', color: '#DC2626' }}
                        >
                          <Trash2 size={15} />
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
    </div>
  );
};
