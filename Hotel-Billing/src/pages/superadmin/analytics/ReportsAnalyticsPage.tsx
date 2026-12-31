import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  BarChart3,
  RefreshCw,
  Download,
  FileText,
  Users,
  IndianRupee,
  Layers,
  CreditCard,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { superAdminApi } from '../../../services/superAdminApi';
import { useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { useToast } from '../../../context/ToastContext';
import { downloadCsvFile, downloadPdfDoc } from '../../../utils/exportDownloadService';
import { saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn, SaStatusBadge } from '../components/SuperAdminUI';

const PERIOD_PILLS = [
  { key: 'TODAY', label: 'Today' },
  { key: '7D', label: '7D' },
  { key: '30D', label: '30D' },
  { key: 'THIS_MONTH', label: 'This Month' },
  { key: 'THIS_YEAR', label: 'This Year' },
  { key: 'CUSTOM', label: 'Custom Range' },
];

const REPORT_TYPES = [
  { key: 'REVENUE', label: 'Cafe Subscription Revenue' },
  { key: 'SUBSCRIPTIONS', label: 'Subscriptions & Expirations' },
];

const PLATFORM_ROLES = new Set([
  'SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_FINANCE',
  'PLATFORM_ANALYST',
]);

const fmtMoney = (v: any) =>
  `₹${Math.round(Number(v || 0)).toLocaleString('en-IN')}`;

const toIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const resolveDateWindow = (period: string, customStart: string, customEnd: string) => {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
  let start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  if (period === '7D') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
  } else if (period === '30D') {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
  } else if (period === 'THIS_MONTH') {
    start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  } else if (period === 'THIS_YEAR') {
    start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
  } else if (period === 'CUSTOM') {
    if (customStart) start = new Date(`${customStart}T00:00:00`);
    if (customEnd) {
      const ce = new Date(`${customEnd}T23:59:59`);
      return { start, end: ce, fromIso: toIsoDate(start), toIso: toIsoDate(ce) };
    }
  }
  return { start, end, fromIso: toIsoDate(start), toIso: toIsoDate(end) };
};

const isInWindow = (iso: string | undefined | null, start: Date, end: Date) => {
  if (!iso) return false;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return false;
  return d >= start && d <= end;
};

const matchTierFromPayment = (planName: string | undefined, tier: string) => {
  const upper = String(planName || '').toUpperCase();
  if (tier === 'HALF_YEARLY') return upper.includes('HALF') || upper.includes('6-MONTH') || upper.includes('6 MONTH');
  if (tier === 'QUARTERLY') return upper.includes('QUARTER') || upper.includes('3-MONTH') || upper.includes('3 MONTH');
  if (tier === 'MONTHLY') return upper.includes('MONTHLY');
  if (tier === 'THREE_YEAR') return upper.includes('THREE') || upper.includes('3-YEAR') || upper.includes('3 YEAR');
  if (tier === 'YEARLY') return upper.includes('YEARLY') && !upper.includes('HALF') && !upper.includes('THREE') && !upper.includes('3-YEAR');
  return upper.includes(tier);
};

export const ReportsAnalyticsPage: React.FC = () => {
  const { showToast } = useToast();
  const [period, setPeriod] = useState('THIS_YEAR');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [reportType, setReportType] = useState('REVENUE');

  const [businesses, setBusinesses] = useState<any[]>([]);
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [report, setReport] = useState<{ columns: string[]; rows: string[][]; summary: Record<string, any> } | null>(null);
  const [loading, setLoading] = useState(true);

  const dateWindow = useMemo(() => resolveDateWindow(period, startDate, endDate), [period, startDate, endDate]);

  const loadAll = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const repParams: any = {
        type: reportType,
        startDate: dateWindow.fromIso,
        endDate: dateWindow.toIso,
      };
      const [bizRes, subRes, payRes, usrRes, repRes] = await Promise.all([
        superAdminApi.get('/superadmin/businesses', { params: { page: 0, size: 500 } }).catch(() => null),
        superAdminApi.get('/superadmin/subscriptions', { params: { page: 0, size: 500 } }),
        superAdminApi.get('/superadmin/payments', { params: { page: 0, size: 500 } }),
        superAdminApi.get('/superadmin/users', { params: { page: 0, size: 500 } }).catch(() => null),
        superAdminApi.get('/superadmin/reports', { params: repParams }),
      ]);
      if (bizRes) setBusinesses(bizRes.data?.data?.content || []);
      setSubscriptions(subRes.data?.data?.content || []);
      setPayments(payRes.data?.data?.content || []);
      if (usrRes) setUsers(usrRes.data?.data?.content || []);
      setReport(repRes.data?.data || null);
    } catch (err: any) {
      if (!silent) showToast('error', err?.message || 'Failed to load analytics');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [dateWindow.fromIso, dateWindow.toIso, reportType, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useSuperAdminLiveSync(() => {
    void loadAll(true);
  }, [loadAll]);

  const tenantUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          String(u.userScope || '').toUpperCase() !== 'PLATFORM' &&
          !PLATFORM_ROLES.has(String(u.role || '').toUpperCase())
      ),
    [users]
  );

  const periodPayments = useMemo(
    () =>
      payments.filter((p) => {
        const ts = p.paidAtUtc || p.createdAt;
        return isInWindow(ts, dateWindow.start, dateWindow.end);
      }),
    [payments, dateWindow.start, dateWindow.end]
  );

  const saasCards = useMemo(() => {
    const periodSuccess = periodPayments.filter((p) => String(p.status || '').toUpperCase() === 'SUCCESS');
    const periodRev = periodSuccess.reduce((s, p) => s + Number(p.totalAmount || 0), 0);

    const allSuccess = payments.filter((p) => String(p.status || '').toUpperCase() === 'SUCCESS');
    const totalRev = allSuccess.reduce((s, p) => s + Number(p.totalAmount || 0), 0);

    const activePaidSubs = subscriptions.filter(
      (s) => String(s.status || '').toUpperCase() === 'ACTIVE' && String(s.planType || '').toUpperCase() !== 'TRIAL'
    );
    const trialSubs = subscriptions.filter((s) => String(s.status || '').toUpperCase() === 'TRIAL');
    const activeUsersCount = tenantUsers.filter((u) => u.active).length;

    return [
      {
        label: 'Cafe Subscription Sales',
        value: fmtMoney(periodRev),
        sub: `${periodSuccess.length} paid in selected period`,
        icon: IndianRupee,
        color: '#14376E',
      },
      {
        label: 'Total SaaS Revenue',
        value: fmtMoney(totalRev),
        sub: `${allSuccess.length} total paid collections`,
        icon: CreditCard,
        color: '#059669',
      },
      {
        label: 'Cafe Plans Active',
        value: `${activePaidSubs.length} Paid`,
        sub: `${trialSubs.length} Trials • ${businesses.length} Cafes`,
        icon: Layers,
        color: '#0284C7',
      },
      {
        label: 'Registered Cafe Users',
        value: tenantUsers.length,
        sub: `${activeUsersCount} active customer accounts`,
        icon: Users,
        color: '#7C3AED',
      },
    ];
  }, [periodPayments, payments, subscriptions, businesses.length, tenantUsers]);

  const velocitySeries = useMemo(() => {
    const map: Record<string, number> = {};
    periodPayments.forEach((p) => {
      if (String(p.status || '').toUpperCase() !== 'SUCCESS') return;
      const d = (p.paidAtUtc || p.createdAt || '').slice(0, 7) || 'Current';
      map[d] = (map[d] || 0) + Number(p.totalAmount || 0);
    });
    const entries = Object.entries(map).sort((a, b) => a[0].localeCompare(b[0]));
    if (entries.length === 0) return [{ label: 'Selected Period', revenue: 0 }];
    return entries.map(([label, revenue]) => ({ label, revenue }));
  }, [periodPayments]);

  const tierBreakdown = useMemo(() => {
    const tiers = ['TRIAL', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'YEARLY', 'THREE_YEAR', 'LIFETIME'];
    return tiers.map((tier) => {
      const list = subscriptions.filter((s) => String(s.planType || '').toUpperCase() === tier);
      const rev = periodPayments
        .filter((p) => String(p.status || '').toUpperCase() === 'SUCCESS' && matchTierFromPayment(p.planName, tier))
        .reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
      return { tier, count: list.length, rev };
    });
  }, [subscriptions, periodPayments]);

  const userSalesRows = useMemo(() => {
    const subByBranch = new Map<number, any>();
    const subByBiz = new Map<number, any>();
    subscriptions.forEach((s) => {
      if (s.branchId != null) subByBranch.set(Number(s.branchId), s);
      if (s.businessId != null && !subByBiz.has(Number(s.businessId))) {
        subByBiz.set(Number(s.businessId), s);
      }
    });

    return tenantUsers.map((u) => {
      const uBizId = u.businessId != null ? Number(u.businessId) : null;
      const uBrId = u.branchId != null ? Number(u.branchId) : null;

      const matchingPaid = periodPayments.filter((p) => {
        if (String(p.status || '').toUpperCase() !== 'SUCCESS') return false;
        if (uBrId != null && p.branchId != null) return Number(p.branchId) === uBrId;
        if (uBizId != null && p.businessId != null) return Number(p.businessId) === uBizId;
        return false;
      });

      const paidTotal = matchingPaid.reduce((sum, p) => sum + Number(p.totalAmount || 0), 0);
      const sub = (uBrId != null ? subByBranch.get(uBrId) : null) || (uBizId != null ? subByBiz.get(uBizId) : null);
      const planLabel = sub ? `${sub.planType || sub.planName || 'PLAN'} (${sub.status})` : 'No Plan';

      return {
        user: u,
        planLabel,
        paidCount: matchingPaid.length,
        paidTotal,
      };
    });
  }, [tenantUsers, subscriptions, periodPayments]);

  const userExportRows = useMemo(
    () =>
      userSalesRows.map(({ user: u, planLabel, paidCount, paidTotal }) => [
        u.fullName || '—',
        u.username || '—',
        u.email || '—',
        u.role || '—',
        u.businessName || (u.businessId ? `Business #${u.businessId}` : '—'),
        u.branchName || (u.branchId ? `Branch #${u.branchId}` : 'All'),
        planLabel,
        String(paidCount),
        fmtMoney(paidTotal),
        u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never',
        u.active ? 'ACTIVE' : 'INACTIVE',
      ]),
    [userSalesRows]
  );

  const handleExportCsv = () => {
    const rows: (string | number | null | undefined)[][] = [
      ['Super Admin Complete Reports & Analytics'],
      ['Period', `${dateWindow.fromIso} to ${dateWindow.toIso}`, 'Report Type', REPORT_TYPES.find((r) => r.key === reportType)?.label || reportType, 'Generated At', new Date().toLocaleString('en-IN')],
      [],
      ['1. EXECUTIVE SUMMARY (KPIs)'],
      ['Metric', 'Value', 'Details'],
      ...saasCards.map((c) => [c.label, String(c.value), c.sub]),
      [],
      ['2. CAFE SUBSCRIPTION SALES VELOCITY'],
      ['Period', 'Collections'],
      ...velocitySeries.map((v) => [v.label, fmtMoney(v.revenue)]),
      [],
      ['3. SUBSCRIPTION TIER BREAKDOWN'],
      ['Tier', 'Cafes', 'Sales'],
      ...tierBreakdown.map((t) => [t.tier.replace('_', ' '), `${t.count} Cafes`, fmtMoney(t.rev)]),
      [],
      [`4. ${(REPORT_TYPES.find((r) => r.key === reportType)?.label || reportType).toUpperCase()}`],
      ...(report ? [report.columns, ...(report.rows || [])] : [['No report data']]),
      [],
      [`5. USERS & SUBSCRIPTION SALES (${userSalesRows.length})`],
      ['Full Name', 'Username', 'Email', 'Role', 'Cafe / Business', 'Branch', 'Plan', 'Paid Orders', 'Subscription Sales', 'Last Login', 'Status'],
      ...userExportRows,
    ];
    downloadCsvFile(`superadmin-complete-report-${dateWindow.fromIso}-to-${dateWindow.toIso}.csv`, rows);
    showToast('success', 'Complete report CSV downloaded.');
  };

  const toPdfSafe = (v: any) => String(v ?? '').replace(/₹/g, 'Rs. ');

  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pageHeight = doc.internal.pageSize.getHeight();
    const reportLabel = REPORT_TYPES.find((r) => r.key === reportType)?.label || reportType;

    doc.setFontSize(16);
    doc.setTextColor(15, 39, 77);
    doc.text('Reports & Analytics - Complete Report', 14, 15);
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Period: ${dateWindow.fromIso} to ${dateWindow.toIso}  |  Ledger: ${reportLabel}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
      14,
      21
    );

    const addSectionHeading = (title: string, preferredY: number) => {
      let y = preferredY;
      if (y > pageHeight - 32) {
        doc.addPage();
        y = 16;
      }
      doc.setFontSize(11);
      doc.setTextColor(15, 39, 77);
      doc.text(title, 14, y);
      return y + 3;
    };

    // 1. KPI Summary
    let startY = addSectionHeading('1. Executive Summary (KPIs)', 29);
    autoTable(doc, {
      startY,
      head: [['Metric', 'Value', 'Details']],
      body: saasCards.map((c) => [c.label, toPdfSafe(c.value), c.sub]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [20, 55, 110] },
    });

    // 2. Sales Velocity
    startY = addSectionHeading('2. Cafe Subscription Sales Velocity', ((doc as any).lastAutoTable?.finalY || 40) + 9);
    autoTable(doc, {
      startY,
      head: [['Period', 'Collections']],
      body: velocitySeries.map((v) => [v.label, toPdfSafe(fmtMoney(v.revenue))]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [20, 55, 110] },
    });

    // 3. Subscription Tier Breakdown
    startY = addSectionHeading('3. Subscription Tier Breakdown', ((doc as any).lastAutoTable?.finalY || 60) + 9);
    autoTable(doc, {
      startY,
      head: [['Tier', 'Cafes', 'Sales']],
      body: tierBreakdown.map((t) => [t.tier.replace('_', ' '), `${t.count} Cafes`, toPdfSafe(fmtMoney(t.rev))]),
      styles: { fontSize: 8.5 },
      headStyles: { fillColor: [20, 55, 110] },
    });

    // 4. Cafe Subscription & Payment Report
    startY = addSectionHeading(`4. ${reportLabel}`, ((doc as any).lastAutoTable?.finalY || 80) + 9);
    autoTable(doc, {
      startY,
      head: [report?.columns || ['Status']],
      body:
        report && (report.rows || []).length > 0
          ? report.rows.map((r) => r.map((cell) => toPdfSafe(cell)))
          : [['No rows for selected period.']],
      styles: { fontSize: 8 },
      headStyles: { fillColor: [20, 55, 110] },
    });

    // 5. Users & Subscription Sales
    startY = addSectionHeading(
      `5. Users & Subscription Sales (${userSalesRows.length})`,
      ((doc as any).lastAutoTable?.finalY || 100) + 9
    );
    autoTable(doc, {
      startY,
      head: [['Full Name', 'Username', 'Email', 'Role', 'Cafe / Business', 'Branch', 'Plan', 'Paid', 'Sales', 'Last Login', 'Status']],
      body:
        userExportRows.length > 0
          ? userExportRows.map((r) => r.map((cell) => toPdfSafe(cell)))
          : [['No cafe users found.']],
      styles: { fontSize: 7.5 },
      headStyles: { fillColor: [20, 55, 110] },
    });

    downloadPdfDoc(doc, `superadmin-complete-report-${dateWindow.fromIso}-to-${dateWindow.toIso}.pdf`);
    showToast('success', 'Complete report PDF downloaded.');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <BarChart3 size={24} color="#14376E" /> Reports &amp; Analytics
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleExportCsv}
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
            title="Download Complete Report CSV"
            aria-label="Download Complete Report CSV"
          >
            <Download size={16} />
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
            title="Download Complete Report PDF"
            aria-label="Download Complete Report PDF"
          >
            <FileText size={16} />
          </button>
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => void loadAll()}
            style={{ ...saPrimaryBtn, padding: '9px 11px' }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      {/* Period Filter Pills */}
      <div style={{ ...saCardStyle, padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            {PERIOD_PILLS.map((p) => {
              const active = period === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => setPeriod(p.key)}
                  style={{
                    padding: '6px 13px',
                    borderRadius: '999px',
                    border: active ? '1px solid #14376E' : '1px solid #E2E8F0',
                    background: active ? '#EBF1FA' : '#F8FAFC',
                    color: active ? '#14376E' : '#475569',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {period === 'CUSTOM' && (
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <input type="date" style={{ ...saInputStyle, width: '150px' }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            <input type="date" style={{ ...saInputStyle, width: '150px' }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        )}
      </div>

      {/* 4 Company SaaS KPI Cards */}
      <div className="sa-grid-4">
        {saasCards.map((c, idx) => {
          const Icon = c.icon;
          return (
            <div key={idx} style={{ ...saCardStyle, padding: '16px 18px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '10px' }}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{c.label}</div>
                <div style={{ fontSize: '23px', fontWeight: 800, color: '#0F274D', marginTop: '5px' }}>{loading ? '—' : c.value}</div>
                <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '3px' }}>{c.sub}</div>
              </div>
              <div style={{ padding: '9px', borderRadius: '10px', background: `${c.color}15`, color: c.color }}>
                <Icon size={19} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Subscription Revenue Velocity Chart */}
      <div style={{ ...saCardStyle, padding: '18px 20px', minWidth: 0, overflow: 'hidden' }}>
        <h3 style={{ margin: '0 0 14px', fontSize: '16px', fontWeight: 700, color: '#0F274D' }}>
          Cafe Subscription Sales Velocity
        </h3>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={velocitySeries} margin={{ top: 8, right: 24, left: 0, bottom: 4 }}>
            <defs>
              <linearGradient id="velocityGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#14376E" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#14376E" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
            <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
            <Tooltip formatter={(val: any) => fmtMoney(val)} />
            <Area type="monotone" dataKey="revenue" name="Collections" stroke="#14376E" strokeWidth={2.5} fill="url(#velocityGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Subscription Tier Breakdown Cards */}
      <div className="sa-grid-4">
        {tierBreakdown.map((t) => (
          <div key={t.tier} style={{ ...saCardStyle, padding: '16px 18px' }}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{t.tier.replace('_', ' ')} Tier</div>
            <div style={{ fontSize: '22px', fontWeight: 800, color: '#0F274D', marginTop: '4px' }}>{t.count} Cafes</div>
            <div style={{ fontSize: '13px', color: '#14376E', fontWeight: 600, marginTop: '2px' }}>Sales: {fmtMoney(t.rev)}</div>
          </div>
        ))}
      </div>

      {/* Company Subscription & Payment Ledger */}
      <div style={saCardStyle}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontWeight: 700, fontSize: '16px', color: '#0F274D' }}>Cafe Subscription &amp; Payment Report</div>
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} style={{ ...saInputStyle, width: '250px' }}>
            {REPORT_TYPES.map((rt) => (
              <option key={rt.key} value={rt.key}>{rt.label}</option>
            ))}
          </select>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                {(report?.columns || ['Loading']).map((c, idx) => (
                  <th key={idx} style={{ padding: '11px 12px' }}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!report || (report.rows || []).length === 0 ? (
                <tr><td colSpan={Math.max(1, report?.columns?.length || 1)} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>No rows for selected period.</td></tr>
              ) : (
                report.rows.map((r, rIdx) => (
                  <tr key={rIdx} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} style={{ padding: '10px 12px', color: '#334155' }}>{cell}</td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Users & Subscription Sales Report */}
      <div style={saCardStyle}>
        <div style={{ padding: '14px 18px', borderBottom: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div style={{ fontWeight: 700, fontSize: '16px', color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Users size={18} color="#14376E" /> Users &amp; Subscription Sales ({userSalesRows.length})
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
            <thead>
              <tr style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '11px 12px' }}>User</th>
                <th style={{ padding: '11px 12px' }}>Email</th>
                <th style={{ padding: '11px 12px' }}>Role</th>
                <th style={{ padding: '11px 12px' }}>Cafe / Branch</th>
                <th style={{ padding: '11px 12px' }}>Plan</th>
                <th style={{ padding: '11px 12px' }}>Paid Orders</th>
                <th style={{ padding: '11px 12px' }}>Subscription Sales</th>
                <th style={{ padding: '11px 12px' }}>Last Login</th>
                <th style={{ padding: '11px 12px' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && userSalesRows.length === 0 ? (
                <tr><td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>Loading users...</td></tr>
              ) : userSalesRows.length === 0 ? (
                <tr><td colSpan={9} style={{ padding: '24px', textAlign: 'center', color: '#64748B' }}>No cafe users found.</td></tr>
              ) : (
                userSalesRows.map(({ user: u, planLabel, paidCount, paidTotal }) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 12px', color: '#0F274D', fontWeight: 600 }}>
                      <div>{u.fullName || u.username}</div>
                      <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 400 }}>@{u.username}</div>
                    </td>
                    <td style={{ padding: '10px 12px', color: '#334155' }}>{u.email || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700, background: '#EBF1FA', color: '#14376E' }}>
                        {u.role || '—'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', color: '#334155' }}>
                      {u.businessName || (u.businessId ? `Business #${u.businessId}` : '—')}
                      {u.branchName ? ` • ${u.branchName}` : ''}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#334155', fontWeight: 600 }}>{planLabel}</td>
                    <td style={{ padding: '10px 12px', color: '#334155', fontWeight: 600 }}>{paidCount}</td>
                    <td style={{ padding: '10px 12px', color: '#059669', fontWeight: 700 }}>{fmtMoney(paidTotal)}</td>
                    <td style={{ padding: '10px 12px', color: '#475569' }}>
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <SaStatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
