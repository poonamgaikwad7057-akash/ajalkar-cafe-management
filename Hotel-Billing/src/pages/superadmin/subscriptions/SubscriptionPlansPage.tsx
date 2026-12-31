import React, { useEffect, useState, useCallback } from 'react';
import { ReceiptIndianRupee, Plus, Edit2, CheckSquare, RefreshCw, Trash2, Power } from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { notifySuperAdminSync, useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { PlatformApiResponse } from '../../../types/superAdmin';
import { useToast } from '../../../context/ToastContext';
import { SaModal, SaConfirmModal, SaStatusBadge, saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn } from '../components/SuperAdminUI';

interface PlanRow {
  id: number;
  productId: number;
  productCode: string;
  code: string;
  name: string;
  planType: string;
  durationDays?: number | null;
  durationMonths?: number | null;
  basePrice: number;
  gstRate: number;
  discountAmount: number;
  finalPrice: number;
  taxInclusive: boolean;
  userLimit: number;
  branchEligibility: string;
  description?: string;
  status: string;
}

interface ModuleItem {
  id: number;
  productId: number;
  moduleCode: string;
  moduleName: string;
  description: string;
  displayOrder: number;
  active: boolean;
}

const ALL_PERMS = ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'EXPORT', 'MANAGE'] as const;

export const SubscriptionPlansPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { showToast } = useToast();
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [cafeModules, setCafeModules] = useState<ModuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editPlan, setEditPlan] = useState<PlanRow | null>(null);
  const [saving, setSaving] = useState(false);

  // Plan Module Features Modal state
  const [featPlan, setFeatPlan] = useState<PlanRow | null>(null);
  const [featMap, setFeatMap] = useState<Record<number, { active: boolean; perms: string[] }>>({});
  const [featSaving, setFeatSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PlanRow | null>(null);

  const [form, setForm] = useState({
    code: '',
    name: '',
    planType: 'YEARLY',
    durationDays: '365',
    durationMonths: '12',
    basePrice: '2999',
    gstRate: '18',
    discountAmount: '0',
    taxInclusive: false,
    userLimit: '25',
    branchEligibility: 'ALL_BRANCHES',
    description: '',
    status: 'ACTIVE',
  });

  const loadPlans = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [plansRes, prodRes] = await Promise.all([
        superAdminApi.get<PlatformApiResponse<PlanRow[]>>('/superadmin/plans'),
        superAdminApi.get<PlatformApiResponse<any[]>>('/superadmin/products'),
      ]);
      setPlans(plansRes.data.data || []);
      const prods = prodRes.data.data || [];
      const cafeProd = prods.find((p: any) => p.code === 'CAFE') || prods[0];
      if (cafeProd?.id) {
        const modRes = await superAdminApi.get<PlatformApiResponse<ModuleItem[]>>(`/superadmin/products/${cafeProd.id}/modules`);
        setCafeModules(modRes.data.data || []);
      }
    } catch (err: any) {
      if (!silent) showToast('error', err?.message || 'Failed to load plans');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  useSuperAdminLiveSync(() => {
    void loadPlans(true);
  }, [loadPlans]);

  const previewFinal = () => {
    const base = Math.max(0, Number(form.basePrice || 0) - Number(form.discountAmount || 0));
    if (form.taxInclusive) return base.toFixed(2);
    const gst = (base * Number(form.gstRate || 0)) / 100;
    return (base + gst).toFixed(2);
  };

  const openCreate = () => {
    setEditPlan(null);
    setForm({
      code: '', name: '', planType: 'YEARLY', durationDays: '365', durationMonths: '12',
      basePrice: '2999', gstRate: '18', discountAmount: '0', taxInclusive: false,
      userLimit: '25', branchEligibility: 'ALL_BRANCHES', description: '', status: 'ACTIVE',
    });
    setModalOpen(true);
  };

  const openEdit = (p: PlanRow) => {
    setEditPlan(p);
    setForm({
      code: p.code,
      name: p.name,
      planType: p.planType,
      durationDays: p.durationDays != null ? String(p.durationDays) : '',
      durationMonths: p.durationMonths != null ? String(p.durationMonths) : '',
      basePrice: String(p.basePrice),
      gstRate: String(p.gstRate),
      discountAmount: String(p.discountAmount || 0),
      taxInclusive: Boolean(p.taxInclusive),
      userLimit: String(p.userLimit),
      branchEligibility: p.branchEligibility || 'ALL_BRANCHES',
      description: p.description || '',
      status: p.status || 'ACTIVE',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        planType: form.planType,
        durationDays: form.durationDays ? Number(form.durationDays) : null,
        durationMonths: form.durationMonths ? Number(form.durationMonths) : null,
        basePrice: Number(form.basePrice || 0),
        gstRate: Number(form.gstRate || 0),
        discountAmount: Number(form.discountAmount || 0),
        taxInclusive: form.taxInclusive,
        userLimit: Number(form.userLimit || 25),
        branchEligibility: form.branchEligibility,
        description: form.description,
        status: form.status,
      };
      if (editPlan) {
        await superAdminApi.put(`/superadmin/plans/${editPlan.id}`, payload);
        showToast('success', 'Subscription plan updated');
      } else {
        await superAdminApi.post('/superadmin/plans', payload);
        showToast('success', 'Subscription plan created');
      }
      setModalOpen(false);
      notifySuperAdminSync('SUBSCRIPTION_UPDATED', { action: editPlan ? 'PLAN_UPDATED' : 'PLAN_CREATED' });
      loadPlans();
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save plan');
    } finally {
      setSaving(false);
    }
  };

  const openPlanModules = async (p: PlanRow) => {
    setFeatPlan(p);
    const initial: Record<number, { active: boolean; perms: string[] }> = {};
    cafeModules.forEach((m) => {
      initial[m.id] = { active: true, perms: ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'EXPORT', 'MANAGE'] };
    });
    try {
      const res = await superAdminApi.get<PlatformApiResponse<any[]>>(`/superadmin/plans/${p.id}/modules`);
      const list = res.data.data || [];
      if (list.length > 0) {
        list.forEach((pf: any) => {
          const perms = String(pf.allowedPermissions || 'VIEW')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          initial[pf.moduleId] = { active: Boolean(pf.active), perms };
        });
      }
    } catch {
      // keep defaults
    }
    setFeatMap(initial);
  };

  const toggleFeatActive = (moduleId: number) => {
    setFeatMap((prev) => ({
      ...prev,
      [moduleId]: {
        active: !(prev[moduleId]?.active ?? true),
        perms: prev[moduleId]?.perms || ['VIEW'],
      },
    }));
  };

  const toggleFeatPerm = (moduleId: number, perm: string) => {
    setFeatMap((prev) => {
      const cur = prev[moduleId] || { active: true, perms: [] };
      const exists = cur.perms.includes(perm);
      const nextPerms = exists ? cur.perms.filter((p) => p !== perm) : [...cur.perms, perm];
      return { ...prev, [moduleId]: { ...cur, perms: nextPerms } };
    });
  };

  const handleSavePlanModules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!featPlan) return;
    setFeatSaving(true);
    try {
      const payload = cafeModules.map((m) => {
        const entry = featMap[m.id] || { active: true, perms: ['VIEW'] };
        return {
          moduleId: m.id,
          allowedPermissions: entry.perms.join(','),
          active: entry.active,
        };
      });
      await superAdminApi.put(`/superadmin/plans/${featPlan.id}/modules`, payload);
      showToast('success', `Modules updated for "${featPlan.name}"`);
      setFeatPlan(null);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to save plan modules');
    } finally {
      setFeatSaving(false);
    }
  };

  const handleToggleStatus = async (p: PlanRow) => {
    const nextActive = p.status !== 'ACTIVE';
    try {
      await superAdminApi.patch(`/superadmin/plans/${p.id}/status`, null, { params: { active: nextActive } });
      showToast('success', `Plan "${p.name}" ${nextActive ? 'activated' : 'deactivated'}`);
      notifySuperAdminSync('SUBSCRIPTION_UPDATED', { action: 'PLAN_STATUS_UPDATED' });
      loadPlans(true);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to update plan status');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await superAdminApi.delete(`/superadmin/plans/${deleteTarget.id}`);
      showToast('success', `Plan "${deleteTarget.name}" deleted`);
      notifySuperAdminSync('SUBSCRIPTION_UPDATED', { action: 'PLAN_DELETED' });
      setDeleteTarget(null);
      loadPlans(true);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Cannot delete plan in use');
    }
  };

  const filteredPlans = plans.filter((p) => {
    const pc = String(p.productCode || p.code || p.name || '').toUpperCase();
    return !pc.includes('HOTEL') && !pc.includes('MESS');
  });

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: embedded ? 'flex-end' : 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        {!embedded && (
          <div>
            <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ReceiptIndianRupee size={24} color="#14376E" /> Cafe Subscription Plans Catalog
            </h1>
          </div>
        )}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            onClick={() => { void loadPlans(); showToast('success', 'Plans refreshed'); }}
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
          >
            <RefreshCw size={16} />
          </button>
          <button type="button" onClick={openCreate} style={saPrimaryBtn}>
            <Plus size={16} /> Create Plan
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ ...saCardStyle, padding: '32px', fontSize: '15px', color: '#475569' }}>Loading plans...</div>
      ) : filteredPlans.length === 0 ? (
        <div style={{ ...saCardStyle, padding: '32px', textAlign: 'center', fontSize: '15px', color: '#475569' }}>
          No Cafe subscription plans found.
        </div>
      ) : (
        <div className="sa-grid-4" style={{ alignItems: 'stretch' }}>
          {filteredPlans.map((p) => {
            const billingInterval =
              p.planType === 'LIFETIME'
                ? 'One-Time (Lifetime)'
                : p.planType === 'TRIAL'
                ? `${p.durationDays || 28} Days Free Trial`
                : p.durationMonths
                ? `${p.durationMonths} Months`
                : `${p.durationDays || 365} Days`;
            const coverageLabel = 'Business-Wide (All Branches)';
            return (
              <div key={p.id} style={{ ...saCardStyle, padding: '16px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', gap: '6px' }}>
                    <span style={{ fontSize: '11px', fontWeight: 700, padding: '3px 8px', borderRadius: '999px', background: '#EBF1FA', color: '#0F274D' }}>
                      {p.planType}
                    </span>
                    <SaStatusBadge status={p.status} />
                  </div>
                  <h3 style={{ margin: '0 0 4px', fontSize: '16px', fontWeight: 700, color: '#0F274D' }}>{p.name}</h3>
                  <div style={{ fontSize: '12px', color: '#64748B', marginBottom: '10px' }}>Code: {p.code}</div>
                  <div style={{ fontSize: '22px', fontWeight: 800, color: '#14376E', marginBottom: '4px' }}>
                    ₹{Number(p.finalPrice).toLocaleString('en-IN')}
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748B', marginLeft: '5px' }}>
                      (+ {p.gstRate ?? 18}% GST)
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#475569', marginBottom: '10px' }}>
                    Base: ₹{p.basePrice} • Disc: ₹{p.discountAmount || 0}
                  </div>
                  {p.description && (
                    <p style={{ fontSize: '12.5px', color: '#475569', margin: '0 0 10px', lineHeight: 1.4 }}>{p.description}</p>
                  )}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', padding: '8px 10px', borderRadius: '8px', background: '#F8FAFC', border: '1px solid #E2E8F0', fontSize: '12px', color: '#334155' }}>
                    <div>
                      <div style={{ color: '#64748B', fontSize: '11px' }}>Interval</div>
                      <div style={{ fontWeight: 700 }}>{billingInterval}</div>
                    </div>
                    <div>
                      <div style={{ color: '#64748B', fontSize: '11px' }}>Coverage</div>
                      <div style={{ fontWeight: 700 }}>{coverageLabel}</div>
                    </div>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <div style={{ color: '#64748B', fontSize: '11px' }}>User Limit</div>
                      <div style={{ fontWeight: 700 }}>{p.userLimit} Users</div>
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '12px', flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => openEdit(p)} style={{ ...saSecondaryBtn, flex: 1, justifyContent: 'center', padding: '7px 8px', fontSize: '12.5px' }}>
                    <Edit2 size={13} /> Edit
                  </button>
                  <button type="button" onClick={() => openPlanModules(p)} style={{ ...saPrimaryBtn, flex: 1, justifyContent: 'center', fontSize: '12.5px', padding: '7px 8px' }}>
                    <CheckSquare size={13} /> Features
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                  <button
                    type="button"
                    onClick={() => void handleToggleStatus(p)}
                    style={{
                      ...saSecondaryBtn,
                      flex: 1,
                      justifyContent: 'center',
                      padding: '6px 8px',
                      fontSize: '12px',
                      color: p.status === 'ACTIVE' ? '#B45309' : '#047857',
                    }}
                  >
                    <Power size={13} /> {p.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(p)}
                    title="Delete unused plan"
                    style={{
                      ...saSecondaryBtn,
                      padding: '6px 10px',
                      fontSize: '12px',
                      color: '#B91C1C',
                      borderColor: '#FECACA',
                      background: '#FEF2F2',
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SaModal open={modalOpen} title={editPlan ? `Edit Plan: ${editPlan.name}` : 'Create Subscription Plan'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSave}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '12px', marginBottom: '14px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Plan Code *</label>
              <input required disabled={Boolean(editPlan)} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} style={saInputStyle} placeholder="CAFE_YEARLY_PRO" />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Plan Name *</label>
              <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Plan Type</label>
              <select
                value={form.planType}
                onChange={(e) => {
                  const pt = e.target.value;
                  const defaults: Record<string, { days: string; months: string }> = {
                    TRIAL: { days: '28', months: '' },
                    MONTHLY: { days: '30', months: '1' },
                    QUARTERLY: { days: '90', months: '3' },
                    HALF_YEARLY: { days: '180', months: '6' },
                    YEARLY: { days: '365', months: '12' },
                    THREE_YEAR: { days: '1095', months: '36' },
                    LIFETIME: { days: '', months: '' },
                  };
                  const d = defaults[pt] || { days: form.durationDays, months: form.durationMonths };
                  setForm({ ...form, planType: pt, durationDays: d.days, durationMonths: d.months });
                }}
                style={saInputStyle}
              >
                <option value="TRIAL">TRIAL (28 Days Free Trial)</option>
                <option value="MONTHLY">MONTHLY (1 Month)</option>
                <option value="QUARTERLY">QUARTERLY (3 Months)</option>
                <option value="HALF_YEARLY">HALF_YEARLY (6 Months)</option>
                <option value="YEARLY">YEARLY (12 Months)</option>
                <option value="THREE_YEAR">THREE_YEAR (36 Months)</option>
                <option value="LIFETIME">LIFETIME</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Status</label>
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} style={saInputStyle}>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Duration Days</label>
              <input type="number" value={form.durationDays} onChange={(e) => setForm({ ...form, durationDays: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Duration Months</label>
              <input type="number" value={form.durationMonths} onChange={(e) => setForm({ ...form, durationMonths: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Base Price (₹)</label>
              <input type="number" step="0.01" required value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Discount (₹)</label>
              <input type="number" step="0.01" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>GST Rate (%)</label>
              <input type="number" step="0.01" value={form.gstRate} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} style={saInputStyle} />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>User Limit</label>
              <input type="number" value={form.userLimit} onChange={(e) => setForm({ ...form, userLimit: e.target.value })} style={saInputStyle} />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', marginBottom: '12px' }}>
            <input type="checkbox" checked={form.taxInclusive} onChange={(e) => setForm({ ...form, taxInclusive: e.target.checked })} style={{ width: '16px', height: '16px', accentColor: '#14376E' }} />
            <span>Tax-inclusive pricing (Calculated Final Price: <strong>₹{previewFinal()}</strong>)</span>
          </label>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>Description</label>
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} style={saInputStyle} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" onClick={() => setModalOpen(false)} style={saSecondaryBtn}>Cancel</button>
            <button type="submit" disabled={saving} style={saPrimaryBtn}>{saving ? 'Saving...' : 'Save Plan'}</button>
          </div>
        </form>
      </SaModal>

      {/* Plan Modules & Permissions Modal */}
      <SaModal open={Boolean(featPlan)} title={`Configure Cafe Modules: ${featPlan?.name || ''}`} onClose={() => setFeatPlan(null)} maxWidth="780px">
        <form onSubmit={handleSavePlanModules}>
          <div style={{ fontSize: '13.5px', color: '#475569', marginBottom: '12px' }}>
            Select which Cafe modules and permissions are included in <strong>{featPlan?.name}</strong>.
          </div>
          <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
            {cafeModules.map((mod) => {
              const entry = featMap[mod.id] || { active: true, perms: [] };
              return (
                <div
                  key={mod.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1px solid #E2E8F0',
                    background: entry.active ? '#FFFFFF' : '#F8FAFC',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                  }}
                >
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', minWidth: '210px' }}>
                    <input
                      type="checkbox"
                      checked={entry.active}
                      onChange={() => toggleFeatActive(mod.id)}
                      style={{ width: '16px', height: '16px', accentColor: '#14376E' }}
                    />
                    <span>
                      <strong style={{ fontSize: '13.5px', color: '#0F274D' }}>{mod.moduleName}</strong>
                      <span style={{ fontSize: '12px', color: '#64748B', marginLeft: '6px' }}>({mod.moduleCode})</span>
                    </span>
                  </label>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    {ALL_PERMS.map((perm) => (
                      <label key={perm} style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#334155', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          disabled={!entry.active}
                          checked={entry.perms.includes(perm)}
                          onChange={() => toggleFeatPerm(mod.id, perm)}
                          style={{ accentColor: '#14376E' }}
                        />
                        {perm}
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" onClick={() => setFeatPlan(null)} style={saSecondaryBtn}>Cancel</button>
            <button type="submit" disabled={featSaving} style={saPrimaryBtn}>{featSaving ? 'Saving...' : 'Save Plan Modules'}</button>
          </div>
        </form>
      </SaModal>

      <SaConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Subscription Plan"
        message={`Delete "${deleteTarget?.name || ''}"? Only plans with zero linked subscriptions or payments can be deleted.`}
        confirmLabel="Delete Plan"
        danger
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
};
