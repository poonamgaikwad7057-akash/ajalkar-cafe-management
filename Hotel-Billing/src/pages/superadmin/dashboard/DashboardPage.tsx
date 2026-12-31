import React, { useEffect, useState, useMemo, useCallback } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  Building2,
  CreditCard,
  Clock,
  TrendingUp,
  AlertTriangle,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { useToast } from '../../../context/ToastContext';
import { SaStatusBadge, saCardStyle, saInputStyle, saPrimaryBtn } from '../components/SuperAdminUI';

const PLAN_COLORS = ['#14376E', '#0284C7', '#0EA5E9', '#7C3AED', '#2B6CB0', '#D97706', '#059669'];

const PERIOD_PILLS = [
  { key: 'TODAY', label: 'Today' },
  { key: 'LAST_7_DAYS', label: 'Last 7 days' },
  { key: 'LAST_30_DAYS', label: 'Last 30 days' },
  { key: 'THIS_MONTH', label: 'This month' },
  { key: 'THIS_YEAR', label: 'This year' },
  { key: 'CUSTOM', label: 'Custom date range' },
];

const fmtMoney = (v: any) =>
  `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const toIsoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

export const DashboardPage: React.FC = () => {
  const { showToast } = useToast();
  const [range, setRange] = useState('THIS_MONTH');
  const [startDate, setStartDate] = useState(() => {
    const now = new Date();
    return toIsoDate(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState(() => toIsoDate(new Date()));
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboard = useCallback(
    async (
      selectedRange = range,
      silent = false,
      isManual = false,
      overrideStart?: string,
      overrideEnd?: string
    ) => {
      if (!silent) setLoading(true);
      if (isManual) setRefreshing(true);
      try {
        const params: any = { range: selectedRange, _t: Date.now() };
        if (selectedRange === 'CUSTOM') {
          let s = overrideStart ?? startDate;
          let e = overrideEnd ?? endDate;
          if (!s || !e) {
            if (!silent) setLoading(false);
            if (isManual) setRefreshing(false);
            showToast('error', 'Please select both start and end dates');
            return;
          }
          if (s > e) {
            [s, e] = [e, s];
            setStartDate(s);
            setEndDate(e);
          }
          params.startDate = s;
          params.endDate = e;
        }

        const dashRes = await superAdminApi.get('/superadmin/dashboard', { params });
        setData(dashRes.data?.data);
        if (isManual) showToast('success', 'Dashboard data refreshed');
      } catch (err: any) {
        const msg = err?.response?.data?.message || 'Failed to load dashboard analytics';
        if (!silent || isManual) showToast('error', msg);
      } finally {
        if (!silent) setLoading(false);
        if (isManual) setRefreshing(false);
      }
    },
    [range, startDate, endDate, showToast]
  );

  useEffect(() => {
    void fetchDashboard('THIS_MONTH');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useSuperAdminLiveSync(() => {
    void fetchDashboard(range, true);
  }, [range, startDate, endDate, fetchDashboard]);

  const cafePlanSeries = useMemo(() => {
    return [
      { name: 'Monthly', value: Number(data?.monthlyPlanCount ?? 0), color: PLAN_COLORS[1] },
      { name: 'Quarterly', value: Number(data?.quarterlyPlanCount ?? 0), color: PLAN_COLORS[2] },
      { name: 'Half-Yearly', value: Number(data?.halfYearlyPlanCount ?? 0), color: PLAN_COLORS[3] },
      { name: 'Yearly', value: Number(data?.yearlyPlanCount ?? 0), color: PLAN_COLORS[0] },
      { name: '3-Year', value: Number(data?.threeYearPlanCount ?? 0), color: PLAN_COLORS[4] },
      { name: 'Lifetime', value: Number(data?.lifetimePlanCount ?? 0), color: PLAN_COLORS[5] },
      { name: '28-Day Trial', value: Number(data?.activeTrials ?? 0), color: PLAN_COLORS[6] },
    ];
  }, [data]);

  const cafePieTotal = useMemo(() => cafePlanSeries.reduce((s, e) => s + e.value, 0), [cafePlanSeries]);
  const cafePieSlices = useMemo(
    () => (cafePieTotal > 0 ? cafePlanSeries.filter((e) => e.value > 0) : [{ name: 'No Active Plans', value: 1, color: '#CBD5E1' }]),
    [cafePlanSeries, cafePieTotal]
  );

  const activePeriodLabel = PERIOD_PILLS.find((p) => p.key === range)?.label || 'Filtered';

  // Cafe-only KPI Cards
  const kpis = data
    ? [
        {
          label: 'Total Businesses',
          value: data.totalBusinesses ?? 0,
          sub: `${data.activeBusinesses ?? 0} active`,
          icon: Building2,
          color: '#14376E',
        },
        {
          label: 'Active Subs',
          value: data.activePaidSubscriptions ?? 0,
          sub: `M:${data.monthlyPlanCount ?? 0} | Q:${data.quarterlyPlanCount ?? 0} | 6M:${data.halfYearlyPlanCount ?? 0} | Y:${data.yearlyPlanCount ?? 0}`,
          icon: CreditCard,
          color: '#14376E',
        },
        {
          label: '28-Day Trials',
          value: data.activeTrials ?? 0,
          sub: 'Active free trials',
          icon: Clock,
          color: '#2B569A',
        },
        {
          label: 'Expired Subs',
          value: data.expiredSubscriptions ?? 0,
          sub: `${data.expiringSoon7Days ?? 0} expiring in 7d`,
          icon: XCircle,
          color: '#DC2626',
        },
        {
          label: `Gross Revenue (${activePeriodLabel})`,
          value: fmtMoney(data.filteredRevenue ?? (range === 'TODAY' ? data.todayRevenue : range === 'THIS_MONTH' ? data.monthlyRevenue : data.totalRevenue)),
          sub: `All-time: ${fmtMoney(data.totalRevenue)}`,
          icon: TrendingUp,
          color: '#14376E',
        },
        {
          label: 'Payments (OK / Fail)',
          value: `${data.successfulPaymentsCount ?? 0} / ${data.failedPaymentsCount ?? 0}`,
          sub: `Pending: ${data.pendingPaymentsCount ?? 0} • Refunds: ${fmtMoney(data.totalRefundsAmount)}`,
          icon: AlertTriangle,
          color: '#D97706',
        },
      ]
    : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Header + Interactive Period Pills */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D' }}>
            Super Admin Command Center
          </h1>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <style>{`@keyframes saSpin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            disabled={refreshing}
            style={{ ...saPrimaryBtn, padding: '9px 11px', opacity: refreshing ? 0.75 : 1 }}
            onClick={() => void fetchDashboard(range, true, true)}
          >
            <RefreshCw size={16} style={{ animation: refreshing ? 'saSpin 0.8s linear infinite' : undefined }} />
          </button>
        </div>
      </div>

      {/* Interactive Filter Bar */}
      <div style={{ ...saCardStyle, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          {PERIOD_PILLS.map((p) => {
            const active = range === p.key;
            return (
              <button
                key={p.key}
                type="button"
                onClick={() => {
                  setRange(p.key);
                  void fetchDashboard(p.key, false, false, startDate, endDate);
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: active ? '1px solid #14376E' : '1px solid #DCD4C0',
                  background: active ? '#14376E' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#0F274D',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {p.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {data?.startDate && data?.endDate && (
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: '#475569', background: '#F8FAFC', border: '1px solid #E2E8F0', padding: '6px 11px', borderRadius: '8px' }}>
              {data.startDate} to {data.endDate}
            </span>
          )}
          {range === 'CUSTOM' && (
            <>
              <input type="date" style={{ ...saInputStyle, width: '150px' }} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              <input type="date" style={{ ...saInputStyle, width: '150px' }} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              <button type="button" style={saPrimaryBtn} onClick={() => void fetchDashboard('CUSTOM', false, false, startDate, endDate)}>Apply</button>
            </>
          )}
        </div>
      </div>

      {loading && !data ? (
        <div style={{ ...saCardStyle, padding: '40px', textAlign: 'center', color: '#475569', fontSize: '15px' }}>
          Loading live platform metrics...
        </div>
      ) : data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="sa-grid-6">
            {kpis.map((k, idx) => {
              const Icon = k.icon;
              return (
                <div
                  key={idx}
                  style={{
                    ...saCardStyle,
                    padding: '15px 14px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: '8px',
                    minWidth: 0,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      {k.label}
                    </div>
                    <div style={{ fontSize: 'clamp(17px, 1.5vw, 22px)', fontWeight: 800, color: '#0F274D', marginTop: '6px' }}>
                      {k.value}
                    </div>
                    <div style={{ fontSize: '12px', color: '#475569', marginTop: '4px' }}>{k.sub}</div>
                  </div>
                  <div style={{ padding: '9px', borderRadius: '10px', background: `${k.color}15`, color: k.color, flexShrink: 0 }}>
                    <Icon size={18} />
                  </div>
                </div>
              );
            })}
          </div>

          {/* 2 Primary Charts from Image 1 */}
          <div className="sa-grid-2">
            <ChartCard title="Revenue Trend">
              <ResponsiveContainer width="100%" height={270}>
                <AreaChart data={data.dailyRevenueTrend || []} margin={{ top: 8, right: 24, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="indigoRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14376E" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#14376E" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE2D0" />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip formatter={(val: any) => fmtMoney(val)} />
                  <Area
                    type="monotone"
                    dataKey="value"
                    name="Revenue"
                    stroke="#14376E"
                    strokeWidth={2.5}
                    fill="url(#indigoRevGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Cafe Subscription Plan Share">
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={cafePieSlices}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={cafePieSlices.length > 1 ? 4 : 0}
                    label={({ name, value }) => (cafePieTotal === 0 ? '0' : `${name}: ${value}`)}
                  >
                    {cafePieSlices.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(val: any, name: any) => [cafePieTotal === 0 ? 0 : val, name]} />
                </PieChart>
              </ResponsiveContainer>
              <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '16px', flexWrap: 'wrap', paddingTop: '6px' }}>
                {cafePlanSeries.map((item) => (
                  <div key={item.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px', fontWeight: 600, color: '#0F274D' }}>
                    <span style={{ width: '11px', height: '11px', borderRadius: '3px', background: item.color, display: 'inline-block', flexShrink: 0 }} />
                    <span>{item.name}</span>
                    <span style={{ color: '#475569', fontWeight: 700 }}>({item.value})</span>
                  </div>
                ))}
              </div>
            </ChartCard>
          </div>

          {/* Live Operational Tables (2x2 Grid) */}
          <div className="sa-2x2-grid">
            <MiniTable
              title="Recent Businesses"
              headers={['Business', 'City', 'Status']}
              rows={(data.recentBusinesses || []).map((b: any) => [b.businessName, b.city || '—', <SaStatusBadge status={b.status} />])}
            />
            <MiniTable
              title="Recent Subscription Payments"
              headers={['Ref', 'Customer', 'Amount', 'Status']}
              rows={(data.recentPayments || []).map((p: any) => [p.paymentRef, p.customerName || p.businessName, fmtMoney(p.totalAmount), <SaStatusBadge status={p.status} />])}
            />
            <MiniTable
              title="Upcoming Expirations"
              headers={['Customer', 'Plan', 'Expires']}
              rows={(data.expiringSubscriptions || []).map((s: any) => [
                s.customerName || s.businessName || '—',
                s.planType,
                s.expiresAtUtc ? new Date(s.expiresAtUtc).toLocaleDateString() : 'LIFETIME',
              ])}
            />
            <MiniTable
              title="Recent Support Tickets"
              headers={['Ticket #', 'Customer', 'Priority', 'Status']}
              rows={(data.recentOpenTickets || []).map((t: any) => [
                t.ticketNumber,
                t.customerName || t.businessName,
                <SaStatusBadge status={t.priority} />,
                <SaStatusBadge status={t.status} />,
              ])}
            />
          </div>
        </>
      ) : null}
    </div>
  );
};

const ChartCard: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div style={{ ...saCardStyle, minWidth: 0, overflow: 'hidden' }}>
    <div className="sa-chart-header" style={{ padding: '13px 18px', background: 'linear-gradient(90deg, #0E264F 0%, #173A73 100%)', borderBottom: '1px solid #0E264F' }}>
      <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, color: '#FFFFFF' }}>{title}</h3>
    </div>
    <div style={{ padding: '16px 18px 18px' }}>{children}</div>
  </div>
);

const MiniTable: React.FC<{ title: string; headers: string[]; rows: React.ReactNode[][] }> = ({
  title,
  headers,
  rows,
}) => (
  <div style={{ ...saCardStyle, minWidth: 0, overflow: 'hidden' }}>
    <div style={{ padding: '13px 16px', background: '#FAF7EE', borderBottom: '1px solid #E7E0CE', fontWeight: 700, fontSize: '15.5px', color: '#0F274D' }}>
      {title}
    </div>
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13.5px' }}>
        <thead>
          <tr style={{ background: '#F7F4EA', textAlign: 'left', color: '#3E4C63', fontSize: '13px' }}>
            {headers.map((h, i) => (
              <th key={i} style={{ padding: '10px 12px' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={headers.length} style={{ padding: '18px', textAlign: 'center', color: '#475569' }}>
                No records yet.
              </td>
            </tr>
          ) : (
            rows.map((r, rIdx) => (
              <tr key={rIdx} style={{ borderTop: '1px solid #F1F5F9' }}>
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
);
