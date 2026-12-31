import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ownerService, PerformanceMetrics } from '../services/ownerService';
import { useAuth } from '../context/AuthContext';
import { isBranchUser } from '../routes/OwnerGuard';
import { getActiveBusinessId } from '../services/cafeService';
import {
  BarChart3,
  CheckCircle2,
  Crown,
  ReceiptIndianRupee,
  Layers,
  TrendingUp,
  RefreshCw,
  Filter,
  Building2,
} from 'lucide-react';
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import './ownerStyles.css';

export const BillingPerformanceModule: React.FC = () => {
  const { business, user } = useAuth();
  const navigate = useNavigate();
  const businessId = business?.id || getActiveBusinessId();
  const canUpgradePlan = Boolean(user) && !isBranchUser(user);
  const { tr } = useCafeLanguage();

  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<string>('ALL');
  const [dateFilter, setDateFilter] = useState<string>('ALL');
  const [startDate, setStartDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [loading, setLoading] = useState(true);

  const loadMetrics = useCallback(async () => {
    try {
      setLoading(true);
      const dateParams =
        dateFilter === 'CUSTOM'
          ? { dateFilter: 'CUSTOM', startDate, endDate }
          : { dateFilter };
      const res = await ownerService.getBillingPerformance(businessId, dateParams);
      if (res?.data) {
        setMetrics(res.data);
      }
    } catch (err) {
      console.error('Failed to load billing performance', err);
    } finally {
      setLoading(false);
    }
  }, [businessId, dateFilter, startDate, endDate]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  const filteredPerformance = useMemo(() => {
    const list = metrics?.branchPerformance ?? [];
    if (selectedBranch === 'ALL') return list;
    return list.filter((bp) => String(bp.branchId) === selectedBranch);
  }, [metrics, selectedBranch]);

  const kpiSummary = useMemo(() => {
    if (selectedBranch === 'ALL') {
      return {
        totalInvoices: metrics?.totalBills ?? 0,
        completedOrders: metrics?.completedOrders ?? 0,
        avgTicketValue: metrics?.avgBillValue ?? 0,
        activeTables: metrics?.activeTables ?? 0,
      };
    }
    const branch = filteredPerformance[0];
    return {
      totalInvoices: branch?.ordersCount ?? 0,
      completedOrders: branch?.ordersCount ?? 0,
      avgTicketValue: branch?.avgTicketSize ?? 0,
      activeTables: metrics?.activeTables ?? 0,
    };
  }, [selectedBranch, metrics, filteredPerformance]);

  return (
    <div className="owner-container">
      {/* Header */}
      <div className="owner-header">
        <div className="owner-title-group">
          <div className="owner-icon-badge">
            <BarChart3 size={22} />
          </div>
          <div>
            <h1>{tr('Billing & Operational Performance')}</h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {canUpgradePlan && (
            <button
              type="button"
              onClick={() => navigate('/owner/subscription')}
              className="btn-owner-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              title={tr('Upgrade Plan')}
            >
              <Crown size={15} />
              <span>{tr('Upgrade Plan')}</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadMetrics}
            className="btn-owner-secondary"
            disabled={loading}
            title={tr('Refresh')}
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            <span>{tr('Refresh')}</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="owner-panel" style={{ padding: '14px 18px', marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.84rem', fontWeight: 700, color: '#D97706' }}>
            <Filter size={15} />
            <span>{tr('Filters')}:</span>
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
              minWidth: '220px',
            }}
          >
            <option value="ALL">{tr('All Active Branches')}</option>
            {(metrics?.branchPerformance ?? []).map((bp) => (
              <option key={bp.branchId} value={String(bp.branchId)}>
                {bp.branchName}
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

      {/* Primary KPI Cards */}
      <div className="owner-stat-grid">
        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Total Invoices')}</span>
            <ReceiptIndianRupee size={18} color="#2563EB" />
          </div>
          <div className="owner-stat-value" style={{ color: '#2563EB' }}>
            {kpiSummary.totalInvoices} {tr('Bills')}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Completed Orders')}</span>
            <CheckCircle2 size={18} color="#059669" />
          </div>
          <div className="owner-stat-value" style={{ color: '#059669' }}>
            {kpiSummary.completedOrders}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Average Ticket Value')}</span>
            <TrendingUp size={18} color="#7C3AED" />
          </div>
          <div className="owner-stat-value">
            ₹{kpiSummary.avgTicketValue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="owner-stat-card">
          <div className="owner-stat-header">
            <span className="owner-stat-label">{tr('Live Active Tables')}</span>
            <Layers size={18} color="#EA580C" />
          </div>
          <div className="owner-stat-value">{kpiSummary.activeTables}</div>
        </div>
      </div>

      {/* Branch Comparison Table */}
      <div className="owner-panel">
        <div className="owner-panel-header">
          <h3 className="owner-panel-title">{tr('Branch Comparison: Billing & Operational Performance')}</h3>
        </div>

        <div className="owner-table-wrapper">
          <table className="owner-table">
            <thead>
              <tr>
                <th>{tr('Branch')}</th>
                <th>{tr('Total Bills')}</th>
                <th>{tr('Total Billed')}</th>
                <th>{tr('Avg Ticket')}</th>
                <th>{tr('Status')}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: '#64748B' }}>
                    {tr('Gathering operational insights...')}
                  </td>
                </tr>
              ) : filteredPerformance.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '36px', color: '#64748B' }}>
                    {tr('No operational billing data found.')}
                  </td>
                </tr>
              ) : (
                filteredPerformance.map((bp) => (
                  <tr key={bp.branchId}>
                    <td style={{ fontWeight: 600, color: '#0F172A' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <Building2 size={15} color="#C18553" />
                        <span>{bp.branchName}</span>
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>{bp.ordersCount}</td>
                    <td style={{ fontWeight: 700, color: '#059669' }}>
                      ₹{bp.revenue.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ fontWeight: 600, color: '#2563EB' }}>
                      ₹{bp.avgTicketSize.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td>
                      <span className="status-pill active">
                        {tr('Optimal')}
                      </span>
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
