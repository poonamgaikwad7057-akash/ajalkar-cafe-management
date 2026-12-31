import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, KeyRound } from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { PlatformApiResponse } from '../../../types/superAdmin';
import { useToast } from '../../../context/ToastContext';
import { SaModal, SaStatusBadge, SaInfoGrid, saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn } from '../components/SuperAdminUI';

const fmtDate = (iso?: string | null) => {
  if (!iso) return 'Lifetime';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const BusinessDetailPage: React.FC = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [detail, setDetail] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<'overview' | 'branches' | 'users' | 'subscriptions' | 'payments' | 'activity' | 'tickets'>('overview');

  // Modals for Super Admin account controls
  const [pwdModalUser, setPwdModalUser] = useState<any>(null);
  const [newPassword, setNewPassword] = useState('');

  const loadDetail = React.useCallback((silent = false) => {
    if (!silent) setLoading(true);
    superAdminApi.get<PlatformApiResponse<any>>(`/superadmin/businesses/${id}`)
      .then((res) => setDetail(res.data.data))
      .catch((err: any) => {
        if (!silent) showToast('error', err?.message || 'Failed to load business detail');
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  }, [id, showToast]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  useSuperAdminLiveSync(() => {
    loadDetail(true);
  }, [loadDetail]);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdModalUser || !newPassword) return;
    setSaving(true);
    try {
      await superAdminApi.post(`/superadmin/users/${pwdModalUser.id}/reset-password`, { newPassword });
      showToast('success', `Password reset for ${pwdModalUser.username}`);
      setPwdModalUser(null);
      setNewPassword('');
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to reset password');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div style={{ ...saCardStyle, padding: '32px' }}>Loading business 360 profile...</div>;
  if (!detail) return <div style={{ ...saCardStyle, padding: '32px' }}>Business not found.</div>;

  const primarySub = (detail.activeSubscriptions && detail.activeSubscriptions[0])
    || (detail.subscriptionHistory && detail.subscriptionHistory[0])
    || null;

  const tabs = [
    { key: 'overview', label: 'Overview & Plan' },
    { key: 'branches', label: `Branches (${detail.branches?.length || 0})` },
    { key: 'users', label: `Users (${detail.users?.length || 0})` },
    { key: 'subscriptions', label: `Subscriptions (${detail.subscriptionHistory?.length || 0})` },
    { key: 'payments', label: `Payments (${detail.payments?.length || 0})` },
    { key: 'activity', label: `Activity (${detail.activities?.length || 0})` },
    { key: 'tickets', label: `Tickets (${detail.supportTickets?.length || 0})` },
  ] as const;

  return (
    <div>
      <button type="button" onClick={() => navigate('/superadmin/businesses')} style={{ ...saSecondaryBtn, marginBottom: '16px' }}>
        <ArrowLeft size={15} /> Back to Businesses
      </button>

      {/* Top Header with Full Authority Controls */}
      <div style={{ ...saCardStyle, padding: '20px', marginBottom: '16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: '#EBF1FA', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#14376E' }}>
            <Building2 size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '22px', color: '#0F274D' }}>{detail.businessName}</h1>
              <SaStatusBadge status={detail.status} />
            </div>
            <div style={{ fontSize: '13.5px', color: '#475569', marginTop: '3px' }}>
              ID #{detail.id} • {detail.businessType} • {[detail.city, detail.state, detail.country].filter(Boolean).join(', ')}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            style={{
              padding: '9px 15px',
              borderRadius: '8px',
              border: tab === t.key ? 'none' : '1px solid #CBD5E1',
              background: tab === t.key ? '#14376E' : '#FFFFFF',
              color: tab === t.key ? '#FFFFFF' : '#334155',
              fontSize: '13.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div style={{ ...saCardStyle, padding: '20px' }}>
        {tab === 'overview' && (
          <div className="sa-grid-2" style={{ gap: '20px' }}>
            <div>
              <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px', color: '#0F274D' }}>Business Information</h3>
              <SaInfoGrid
                fields={[
                  { label: 'Email Address', value: detail.email || '—' },
                  { label: 'Mobile Number', value: detail.mobile || '—' },
                  { label: 'GSTIN', value: detail.gstin || '—', mono: true },
                  { label: 'PIN Code', value: detail.pinCode || '—', mono: true },
                  { label: 'Address', value: detail.address || '—', spanFull: true },
                  { label: 'Products', value: (detail.products || []).map((p: any) => p.productName).join(', ') || 'Cafe Management', spanFull: true },
                ]}
              />
            </div>

            <div>
              <h3 style={{ marginTop: 0, marginBottom: '12px', fontSize: '16px', color: '#0F274D' }}>Owner Account</h3>
              {detail.owner ? (
                <SaInfoGrid
                  fields={[
                    { label: 'Owner Name', value: detail.owner.fullName || '—' },
                    { label: 'Username', value: detail.owner.username || '—', mono: true },
                    { label: 'Email', value: detail.owner.email || '—' },
                    { label: 'Phone', value: detail.owner.phone || '—' },
                    { label: 'Account Status', value: <SaStatusBadge status={detail.owner.active ? 'ACTIVE' : 'INACTIVE'} /> },
                    { label: 'Last Login', value: detail.owner.lastLoginAt || 'Never' },
                  ]}
                />
              ) : (
                <p style={{ color: '#475569', fontSize: '14px' }}>No owner account linked.</p>
              )}
            </div>

            <div style={{ padding: '16px', borderRadius: '12px', background: '#F8FAFC', border: '1px solid #E2E8F0', gridColumn: '1 / -1' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '16px', color: '#0F274D' }}>Current Plan &amp; Trial Status</h3>
                {primarySub && <SaStatusBadge status={primarySub.status} />}
              </div>
              {primarySub ? (
                <SaInfoGrid
                  columns={4}
                  fields={[
                    { label: 'Active Plan', value: primarySub.planName },
                    { label: 'Plan Type', value: primarySub.planType },
                    { label: 'Started On', value: fmtDate(primarySub.startsAtUtc) },
                    { label: 'Expires On', value: primarySub.planType === 'LIFETIME' ? 'Lifetime' : fmtDate(primarySub.expiresAtUtc) },
                  ]}
                />
              ) : (
                <p style={{ color: '#475569', fontSize: '14px', margin: 0 }}>No plan or trial assigned yet.</p>
              )}
            </div>
          </div>
        )}

        {tab === 'branches' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                  <th style={{ padding: '11px 12px' }}>Branch</th>
                  <th style={{ padding: '11px 12px' }}>Code</th>
                  <th style={{ padding: '11px 12px' }}>City</th>
                  <th style={{ padding: '11px 12px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {(detail.branches || []).map((b: any) => (
                  <tr key={b.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '11px 12px', fontWeight: 600 }}>{b.branchName}</td>
                    <td style={{ padding: '11px 12px' }}>{b.branchCode}</td>
                    <td style={{ padding: '11px 12px' }}>{b.city}</td>
                    <td style={{ padding: '11px 12px' }}><SaStatusBadge status={b.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'users' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                  <th style={{ padding: '11px 12px' }}>Name</th>
                  <th style={{ padding: '11px 12px' }}>Username</th>
                  <th style={{ padding: '11px 12px' }}>Role</th>
                  <th style={{ padding: '11px 12px' }}>Branch</th>
                  <th style={{ padding: '11px 12px' }}>Status</th>
                  <th style={{ padding: '11px 12px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {(detail.users || []).map((u: any) => (
                  <tr key={u.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '11px 12px', fontWeight: 600 }}>{u.fullName || '—'}</td>
                    <td style={{ padding: '11px 12px' }}>{u.username}</td>
                    <td style={{ padding: '11px 12px' }}>{u.role}</td>
                    <td style={{ padding: '11px 12px' }}>{u.branchName}</td>
                    <td style={{ padding: '11px 12px' }}><SaStatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                    <td style={{ padding: '11px 12px' }}>
                      <button type="button" onClick={() => { setPwdModalUser(u); setNewPassword(''); }} style={{ ...saSecondaryBtn, padding: '5px 9px', fontSize: '12.5px' }}>
                        <KeyRound size={13} /> Reset Password
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'subscriptions' && (
          <div>
            <div style={{ marginBottom: '12px', fontSize: '13.5px', color: '#475569' }}>
              Active subscription status and history (shared across all branches).
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                    <th style={{ padding: '11px 12px' }}>Plan</th>
                    <th style={{ padding: '11px 12px' }}>Starts (UTC)</th>
                    <th style={{ padding: '11px 12px' }}>Expires (UTC)</th>
                    <th style={{ padding: '11px 12px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.subscriptionHistory || []).map((s: any) => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '11px 12px', fontWeight: 600 }}>{s.planName} ({s.planType})</td>
                      <td style={{ padding: '11px 12px' }}>{fmtDate(s.startsAtUtc)}</td>
                      <td style={{ padding: '11px 12px' }}>{s.planType === 'LIFETIME' ? 'Lifetime' : fmtDate(s.expiresAtUtc)}</td>
                      <td style={{ padding: '11px 12px' }}><SaStatusBadge status={s.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'payments' && (
          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: '16px', color: '#0F274D' }}>Payments</h4>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                    <th style={{ padding: '10px 12px' }}>Ref</th>
                    <th style={{ padding: '10px 12px' }}>Branch</th>
                    <th style={{ padding: '10px 12px' }}>Amount</th>
                    <th style={{ padding: '10px 12px' }}>Payment Mode</th>
                    <th style={{ padding: '10px 12px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(detail.payments || []).map((p: any) => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                      <td style={{ padding: '10px 12px', fontWeight: 600 }}>{p.paymentRef}</td>
                      <td style={{ padding: '10px 12px' }}>{p.branchName}</td>
                      <td style={{ padding: '10px 12px' }}>₹{p.totalAmount}</td>
                      <td style={{ padding: '10px 12px' }}>{!p.gateway || p.gateway === 'MANUAL_UPI' ? 'UPI / Offline' : p.gateway}</td>
                      <td style={{ padding: '10px 12px' }}><SaStatusBadge status={p.status} /></td>
                    </tr>
                  ))}
                  {(!detail.payments || detail.payments.length === 0) && (
                    <tr><td colSpan={5} style={{ padding: '18px', color: '#475569' }}>No payments recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'activity' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                  <th style={{ padding: '10px 12px' }}>Timestamp (UTC)</th>
                  <th style={{ padding: '10px 12px' }}>Actor</th>
                  <th style={{ padding: '10px 12px' }}>Module</th>
                  <th style={{ padding: '10px 12px' }}>Action</th>
                  <th style={{ padding: '10px 12px' }}>Result</th>
                </tr>
              </thead>
              <tbody>
                {(detail.activities || []).map((a: any) => (
                  <tr key={a.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 12px' }}>{a.createdAtUtc}</td>
                    <td style={{ padding: '10px 12px' }}>{a.username}</td>
                    <td style={{ padding: '10px 12px' }}>{a.module}</td>
                    <td style={{ padding: '10px 12px' }}>{a.action}</td>
                    <td style={{ padding: '10px 12px' }}><SaStatusBadge status={a.result} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'tickets' && (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid #E2E8F0', color: '#475569', fontSize: '13px' }}>
                  <th style={{ padding: '10px 12px' }}>Ticket #</th>
                  <th style={{ padding: '10px 12px' }}>Subject</th>
                  <th style={{ padding: '10px 12px' }}>Priority</th>
                  <th style={{ padding: '10px 12px' }}>Status</th>
                  <th style={{ padding: '10px 12px' }}>Updated</th>
                </tr>
              </thead>
              <tbody>
                {(detail.supportTickets || []).map((t: any) => (
                  <tr key={t.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600 }}>{t.ticketNumber}</td>
                    <td style={{ padding: '10px 12px' }}>{t.subject}</td>
                    <td style={{ padding: '10px 12px' }}><SaStatusBadge status={t.priority} /></td>
                    <td style={{ padding: '10px 12px' }}><SaStatusBadge status={t.status} /></td>
                    <td style={{ padding: '10px 12px' }}>{t.updatedAt}</td>
                  </tr>
                ))}
                {(!detail.supportTickets || detail.supportTickets.length === 0) && (
                  <tr><td colSpan={5} style={{ padding: '18px', color: '#475569' }}>No support tickets for this business.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset User Password Modal */}
      <SaModal open={Boolean(pwdModalUser)} title={`Reset Password: ${pwdModalUser?.username || ''}`} onClose={() => setPwdModalUser(null)} maxWidth="400px">
        <form onSubmit={handleResetPassword}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ fontSize: '13px', fontWeight: 600, display: 'block', marginBottom: '4px' }}>New Password *</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              style={saInputStyle}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button type="button" onClick={() => setPwdModalUser(null)} style={saSecondaryBtn}>Cancel</button>
            <button type="submit" disabled={saving} style={saPrimaryBtn}>{saving ? 'Resetting...' : 'Reset Password'}</button>
          </div>
        </form>
      </SaModal>
    </div>
  );
};
