import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ownerService, ProfitAnalysisResponse, DashboardOverview } from '../services/ownerService';
import { useAuth } from '../context/AuthContext';
import { getActiveBusinessId } from '../services/cafeService';
import {
  PieChart,
  TrendingUp,
  ReceiptIndianRupee,
  Percent,
  Wallet,
  RefreshCw,
  Filter,
  Building2,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import './ownerStyles.css';

export const ProfitAnalysisModule: React.FC = () => {
  const { business } = useAuth();
  const businessId = business?.id || getActiveBusinessId();
  const { tr } = useCafeLanguage();

  const [data, setData] = useState<ProfitAnalysisResponse | null>(null);
  const [dashboard, setDashboard] = useState<DashboardOverview | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const dateParams =
        dateFilter === 'CUSTOM'
          ? { dateFilter: 'CUSTOM', startDate, endDate }
          : { dateFilter };
      const [profitRes, dashRes] = await Promise.all([
        ownerService.getProfitAnalysis(businessId, dateParams),
        ownerService.getDashboard(businessId, dateParams),
      ]);
      if (profitRes?.data) setData(profitRes.data);
      if (dashRes?.data) setDashboard(dashRes.data);
    } catch (err) {
      console.error('Error fetching profit analysis', err);
    } finally {
      setLoading(false);
    }
  }, [businessId, dateFilter, startDate, endDate]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredBreakdown = useMemo(() => {
    const list = data?.branchBreakdown ?? [];
    if (selectedBranch === 'ALL') return list;
    return list.filter((b) => String(b.branchId) === selectedBranch);
  }, [data, selectedBranch]);

  const summary = useMemo(() => {
    if (selectedBranch === 'ALL') {
      const totalBilled = data?.totalRevenue ?? 0;
      const paymentsReceived = dashboard?.collectedPayments ?? totalBilled;
      const estimatedProfit = data?.estimatedGrossProfit ?? 0;
      const marginPct = data?.grossMarginPercent ?? 0;
      return { totalBilled, paymentsReceived, estimatedProfit, marginPct };
    }
    const branch = filteredBreakdown[0];
    const totalBilled = branch?.sales ?? 0;
    const estimatedProfit = branch?.estimatedProfit ?? 0;
    const marginPct = totalBilled > 0 ? Math.round((estimatedProfit / totalBilled) * 1000) / 10 : 0;
    return {
      totalBilled,
      paymentsReceived: totalBilled,
      estimatedProfit,
      marginPct,
    };
  }, [selectedBranch, data, dashboard, filteredBreakdown]);

  const chartData = useMemo(
    () =>
      filteredBreakdown.map((b) => ({
        name: b.branchName,
        'Total Billed': Number((b.sales ?? 0).toFixed(2)),
        'Estimated Profit': Number((b.estimatedProfit ?? 0).toFixed(2)),
      })),
    [filteredBreakdown]
  );

  return (
    <div className="owner-container">
      {/* Header */}
      <div className="owner-header">
        <div className="owner-title-group">
          <div className="owner-icon-badge">
            <PieChart size={22} />
          </div>
          <div>
            <h1>{tr('Profit Analysis & Financial Performance')}</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={loadData}
          className="btn-owner-secondary"
          disabled={loading}
          title={tr('Refresh')}
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          <span>{tr('Refresh')}</span>
        </button>
      </div>

      {/* Scope Filter Bar */}
      <div className="owner-panel" style={{ padding: '14px 18px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: '#D97706' }}>
            <Filter size={15} />
            <span>{tr('Report Scope')}:</span>
          </div>
          <select
            value={selectedBranch}
            onChange={(e) => setSelectedBranch(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid var(--owner-border-subtle, #E2E8F0)',
              background: '#FFFFFF',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#0F172A',
              minWidth: '240px',
            }}
          >
            <option value="ALL">{tr('All Active Branches Consolidated')}</option>
            {(data?.branchBreakdown ?? []).map((b) => (
              <option key={b.branchId} value={String(b.branchId)}>
                {b.branchName}
              </option>
            ))}
          </select>

          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            style={{
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid var(--owner-border-subtle, #E2E8F0)',
              background: '#FFFFFF',
              fontSize: '0.84rem',
              fontWeight: 600,
              color: '#0F172A',
              minWidth: '170px',
            }}
          >
            <option value="TODAY">{tr('Today')}</option>
            <option value="YESTERDAY">{tr('Yesterday')}</option>
            <option value="WEEK">{tr('Last 7 Days')}</option>
            <option value="MONTH">{tr('This Month')}</option>
            <option value="ALL">{tr('All Time (All Records)')}</option>
            <option value="CUSTOM">{tr('Custom Range')}</option>
          </select>

          {dateFilter === 'CUSTOM' && (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--owner-border-subtle, #E2E8F0)',
                  background: '#FFFFFF',
                  fontSize: '0.84rem',
                  color: '#0F172A',
                }}
              />
              <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 600 }}>to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid var(--owner-border-subtle, #E2E8F0)',
                  background: '#FFFFFF',
                  fontSize: '0.84rem',
                  color: '#0F172A',
                }}
              />
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="owner-stat-grid">
        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Total Billing Amount')}</span>
            <ReceiptIndianRupee size={18} color="#2563EB" />
          </div>
          <div className="owner-stat-value">
            ₹{summary.totalBilled.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Total Payments Received')}</span>
            <Wallet size={18} color="#059669" />
          </div>
          <div className="owner-stat-value" style={{ color: '#059669' }}>
            ₹{summary.paymentsReceived.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Estimated Business Profit')}</span>
            <TrendingUp size={18} color="#059669" />
          </div>
          <div className="owner-stat-value" style={{ color: summary.estimatedProfit >= 0 ? '#059669' : '#DC2626' }}>
            ₹{summary.estimatedProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Overall Profit Margin')}</span>
            <Percent size={18} color="#7C3AED" />
          </div>
          <div className="owner-stat-value" style={{ color: '#7C3AED' }}>
            {summary.marginPct}%
          </div>
        </div>
      </div>

      {/* Profit Comparison Chart */}
      <div className="owner-panel" style={{ marginBottom: '20px' }}>
        <div className="owner-panel-header">
          <h3 className="owner-panel-title">{tr('Profit Comparison by Branch')}</h3>
        </div>
        {chartData.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '36px', color: '#64748B', fontSize: '0.86rem' }}>
            {loading ? tr('Computing defensible profit calculations...') : tr('No branch chart data available')}
          </div>
        ) : (
          <div style={{ width: '100%', height: 290, padding: '8px 8px 0 0' }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} tickFormatter={(v) => `₹${v}`} />
                <Tooltip formatter={(value: any) => `₹${Number(value || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`} />
                <Legend />
                <Bar dataKey="Total Billed" fill="#10B981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Estimated Profit" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Branch Profit Breakdown Ledger */}
      <div className="owner-panel">
        <div className="owner-panel-header">
          <h3 className="owner-panel-title">{tr('Branch Profit Breakdown Ledger')}</h3>
        </div>

        <div className="owner-table-wrapper">
          <table className="owner-table">
            <thead>
              <tr>
                <th>{tr('Branch')}</th>
                <th>{tr('Total Billed')}</th>
                <th>{tr('Estimated Profit')}</th>
                <th>{tr('Margin %')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '36px', color: '#64748B' }}>
                    {tr('Computing defensible profit calculations...')}
                  </td>
                </tr>
              ) : filteredBreakdown.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: 'center', padding: '36px', color: '#64748B' }}>
                    {tr('No records found')}
                  </td>
                </tr>
              ) : (
                filteredBreakdown.map((b) => {
                  const marginPct = b.sales > 0 ? Math.round((b.estimatedProfit / b.sales) * 1000) / 10 : 0;
                  return (
                    <tr key={b.branchId}>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                          <Building2 size={15} color="#C18553" />
                          <span>{b.branchName}</span>
                        </span>
                      </td>
                      <td style={{ fontWeight: 600, color: '#0F172A' }}>
                        ₹{b.sales.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: 700, color: b.estimatedProfit >= 0 ? '#059669' : '#DC2626' }}>
                        ₹{b.estimatedProfit.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td style={{ fontWeight: 700, color: '#0F172A' }}>
                        {marginPct}%
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
