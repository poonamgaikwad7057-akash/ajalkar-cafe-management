import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  RefreshCw,
  UserCheck,
  UserX,
  Edit2,
  Search,
} from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { useSuperAdminLiveSync } from '../../../services/superAdminSync';
import { useToast } from '../../../context/ToastContext';
import {
  SaModal,
  SaPagination,
  SaStatusBadge,
  saCardStyle,
  saInputStyle,
  saPrimaryBtn,
  saSecondaryBtn,
} from '../components/SuperAdminUI';

interface UserSummary {
  id: number;
  username: string;
  fullName?: string;
  email?: string;
  phone?: string;
  role: string;
  userScope?: string;
  businessId?: number | null;
  businessName?: string | null;
  branchId?: number | null;
  branchName?: string | null;
  active: boolean;
  twoFactorEnabled?: boolean;
  lastLoginAt?: string | null;
  createdAt?: string | null;
}

interface BusinessOption {
  id: number;
  businessName: string;
  businessType?: string;
}

interface BranchOption {
  id: number;
  branchName: string;
  businessId: number;
}

const TENANT_ROLE_OPTIONS = [
  'BUSINESS_OWNER',
  'BUSINESS_ADMIN',
  'BRANCH_ADMIN',
  'MANAGER',
  'STAFF',
];

const PLATFORM_ROLES = new Set([
  'SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_FINANCE',
  'PLATFORM_ANALYST',
]);

export const UsersRolesPage: React.FC = () => {
  const { showToast } = useToast();
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [businesses, setBusinesses] = useState<BusinessOption[]>([]);
  const [branches, setBranches] = useState<BranchOption[]>([]);

  const [loading, setLoading] = useState(false);

  // Filters & pagination
  const [search, setSearch] = useState('');
  const [businessTypeFilter, setBusinessTypeFilter] = useState('');
  const [activeFilter, setActiveFilter] = useState('');
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [totalElements, setTotalElements] = useState(0);

  // Edit User modal
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserSummary | null>(null);
  const [userForm, setUserForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    role: 'STAFF',
    userScope: 'BRANCH',
    businessId: '',
    branchId: '',
    active: true,
  });

  // Reset Password modal
  const [pwdModalUser, setPwdModalUser] = useState<UserSummary | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [savingAction, setSavingAction] = useState(false);

  const loadLookups = async () => {
    try {
      const [bizRes, brRes] = await Promise.all([
        superAdminApi.get('/superadmin/businesses', { params: { page: 0, size: 200 } }),
        superAdminApi.get('/superadmin/branches', { params: { page: 0, size: 300 } }),
      ]);
      setBusinesses(bizRes.data?.data?.content || []);
      setBranches(brRes.data?.data?.content || []);
    } catch {
      // Non-fatal lookup error handled on main fetch
    }
  };

  const fetchUsers = async (targetPage = page, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params: any = { page: targetPage, size: 50 };
      if (search.trim()) params.search = search.trim();
      if (activeFilter !== '') params.active = activeFilter === 'true';

      const res = await superAdminApi.get('/superadmin/users', { params });
      const pg = res.data?.data;
      setUsers(pg?.content || []);
      setTotalPages(pg?.totalPages ?? 1);
      setTotalElements(pg?.totalElements ?? 0);
      setPage(pg?.number ?? targetPage);
    } catch (err: any) {
      if (!silent) showToast('error', err?.response?.data?.message || 'Failed to load users');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadLookups();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchUsers(0);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, activeFilter]);

  useSuperAdminLiveSync(() => {
    void loadLookups();
    void fetchUsers(page, true);
  }, [page, search, activeFilter]);

  const openEditModal = (u: UserSummary) => {
    setEditingUser(u);
    setUserForm({
      fullName: u.fullName || '',
      email: u.email || '',
      phone: u.phone || '',
      role: u.role,
      userScope: u.userScope || 'BRANCH',
      businessId: u.businessId ? String(u.businessId) : '',
      branchId: u.branchId ? String(u.branchId) : '',
      active: u.active,
    });
    setUserModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingAction(true);
    try {
      const payload: any = {
        fullName: userForm.fullName,
        email: userForm.email || null,
        phone: userForm.phone || null,
        role: userForm.role,
        userScope: userForm.userScope,
        businessId: !userForm.businessId ? null : Number(userForm.businessId),
        branchId: !userForm.branchId ? null : Number(userForm.branchId),
        active: userForm.active,
      };
      await superAdminApi.put(`/superadmin/users/${editingUser.id}`, payload);
      showToast('success', 'User updated successfully');
      setUserModalOpen(false);
      fetchUsers(page);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to save user');
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleStatus = async (u: UserSummary) => {
    try {
      await superAdminApi.patch(`/superadmin/users/${u.id}/status`, null, {
        params: { active: !u.active },
      });
      showToast('success', `User ${u.username} ${!u.active ? 'activated' : 'deactivated'}`);
      fetchUsers(page);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to update status');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwdModalUser) return;
    setSavingAction(true);
    try {
      await superAdminApi.post(`/superadmin/users/${pwdModalUser.id}/reset-password`, {
        newPassword,
      });
      showToast('success', `Password reset for ${pwdModalUser.username}`);
      setPwdModalUser(null);
      setNewPassword('');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || 'Failed to reset password');
    } finally {
      setSavingAction(false);
    }
  };

  const filteredFormBranches = userForm.businessId
    ? branches.filter((b) => String(b.businessId) === userForm.businessId)
    : [];

  const isPlatformUser = (u: UserSummary) =>
    (u.userScope || '').toUpperCase() === 'PLATFORM' ||
    PLATFORM_ROLES.has((u.role || '').toUpperCase());

  const businessTypeById = new Map<number, string>();
  businesses.forEach((b) => {
    if (b.id != null && b.businessType) {
      businessTypeById.set(b.id, b.businessType.toUpperCase());
    }
  });

  const displayedUsers = users.filter((u) => {
    if (isPlatformUser(u)) return false;
    if (businessTypeFilter) {
      const bizType = u.businessId != null ? businessTypeById.get(u.businessId) : undefined;
      if (bizType !== businessTypeFilter) return false;
    }
    return true;
  });

  const formatLastActivity = (iso?: string | null) => {
    if (!iso) return 'Never';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Never';
    const diffMin = Math.floor((Date.now() - d.getTime()) / 60000);
    if (diffMin < 2) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    if (diffMin < 1440) return `${Math.floor(diffMin / 60)}h ago`;
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const getPermissionsScopeLabel = (u: UserSummary) => {
    if (u.businessName && u.branchName) return `${u.businessName} • ${u.branchName}`;
    return u.businessName || 'Tenant Scope';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D' }}>
            User &amp; Role Management
          </h1>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            title="Refresh"
            aria-label="Refresh"
            style={{ ...saSecondaryBtn, padding: '9px 11px' }}
            onClick={() => { void loadLookups(); void fetchUsers(0); showToast('success', 'Users refreshed'); }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Full-width Search Bar + Filter Dropdowns */}
        <div style={{ ...saCardStyle, padding: '12px 14px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 280px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
            <input
              style={{ ...saInputStyle, paddingLeft: '38px' }}
              placeholder="Search business owners & branch staff by name, username, email, or role..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select style={{ ...saInputStyle, width: '165px' }} value={businessTypeFilter} onChange={(e) => setBusinessTypeFilter(e.target.value)}>
            <option value="">All</option>
            <option value="SINGLE">Single</option>
            <option value="MULTIPLE">Multiple</option>
          </select>
          <select style={{ ...saInputStyle, width: '130px' }} value={activeFilter} onChange={(e) => setActiveFilter(e.target.value)}>
            <option value="">Any Status</option>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
          </select>
        </div>

          <div style={{ ...saCardStyle, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: '#F8FAFC', textAlign: 'left', color: '#64748B', borderBottom: '1px solid #E2E8F0', fontSize: '12px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <th style={{ padding: '13px 16px' }}>User Details</th>
                    <th style={{ padding: '13px 16px' }}>Assigned Role</th>
                    <th style={{ padding: '13px 16px' }}>Permissions Scope</th>
                    <th style={{ padding: '13px 16px' }}>Last Activity</th>
                    <th style={{ padding: '13px 16px' }}>Status</th>
                    <th style={{ padding: '13px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>Loading users...</td>
                    </tr>
                  ) : displayedUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px', textAlign: 'center', color: '#475569' }}>No users match the active filters.</td>
                    </tr>
                  ) : (
                    displayedUsers.map((u) => {
                      const initial = (u.fullName || u.username || 'U').trim().charAt(0).toUpperCase();
                      return (
                        <tr key={u.id} style={{ borderBottom: '1px solid #F1F5F9' }}>
                          <td style={{ padding: '13px 16px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <div
                                style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '999px',
                                  background: '#EBF1FA',
                                  color: '#14376E',
                                  fontWeight: 700,
                                  fontSize: '14px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  flexShrink: 0,
                                }}
                              >
                                {initial}
                              </div>
                              <div>
                                <div style={{ fontWeight: 700, color: '#0F274D' }}>{u.fullName || `@${u.username}`}</div>
                                <div style={{ fontSize: '13px', color: '#64748B', marginTop: '2px' }}>
                                  {u.fullName ? `@${u.username}` : ''}
                                  {u.fullName && u.email ? ' • ' : ''}
                                  {u.email || (!u.fullName ? 'No email' : '')}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '13px 16px' }}>
                            <span
                              style={{
                                display: 'inline-block',
                                padding: '4px 11px',
                                borderRadius: '999px',
                                fontSize: '12px',
                                fontWeight: 700,
                                background: '#EBF1FA',
                                color: '#14376E',
                                border: '1px solid #C3D4EC',
                              }}
                            >
                              {u.role}
                            </span>
                          </td>
                          <td style={{ padding: '13px 16px', color: '#334155', fontSize: '13.5px', fontWeight: 500 }}>
                            {getPermissionsScopeLabel(u)}
                          </td>
                          <td style={{ padding: '13px 16px', color: '#475569', fontSize: '13.5px' }}>
                            {formatLastActivity(u.lastLoginAt)}
                          </td>
                          <td style={{ padding: '13px 16px' }}>
                            <SaStatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} />
                          </td>
                          <td style={{ padding: '12px 16px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'nowrap', justifyContent: 'flex-end', alignItems: 'center' }}>
                              <button type="button" title="Edit User" style={{ ...saSecondaryBtn, width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => openEditModal(u)}>
                                <Edit2 size={14} />
                              </button>
                              <button type="button" title="Reset Password" style={{ ...saSecondaryBtn, width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => { setPwdModalUser(u); setNewPassword(''); }}>
                                <KeyRound size={14} />
                              </button>
                              <button
                                type="button"
                                title={u.active ? 'Deactivate' : 'Activate'}
                                style={{ ...saSecondaryBtn, width: '32px', height: '32px', padding: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                                onClick={() => handleToggleStatus(u)}
                              >
                                {u.active ? <UserX size={14} color="#B91C1C" /> : <UserCheck size={14} color="#047857" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <SaPagination
              page={page}
              totalPages={totalPages}
              totalElements={totalPages <= 1 ? displayedUsers.length : totalElements}
              onPageChange={(next) => fetchUsers(next)}
            />
          </div>
        </div>

      {/* Edit User Modal */}
      <SaModal
        open={userModalOpen}
        title={`Edit User: ${editingUser?.username || ''}`}
        onClose={() => setUserModalOpen(false)}
      >
        <form onSubmit={handleSaveUser} style={{ display: 'grid', gap: '12px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Full Name</label>
              <input
                style={saInputStyle}
                value={userForm.fullName}
                onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
              />
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Phone</label>
              <input
                style={saInputStyle}
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Email</label>
            <input
              type="email"
              style={saInputStyle}
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
            />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '10px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Role *</label>
              <select
                style={saInputStyle}
                value={userForm.role}
                onChange={(e) => {
                  const role = e.target.value;
                  const scope = role.startsWith('BUSINESS') ? 'BUSINESS' : 'BRANCH';
                  setUserForm({ ...userForm, role, userScope: scope });
                }}
              >
                {TENANT_ROLE_OPTIONS.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>User Scope</label>
              <select
                style={saInputStyle}
                value={userForm.userScope}
                onChange={(e) => setUserForm({ ...userForm, userScope: e.target.value })}
              >
                <option value="BUSINESS">BUSINESS</option>
                <option value="BRANCH">BRANCH</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '10px' }}>
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Business *</label>
                <select
                  required
                  style={saInputStyle}
                  value={userForm.businessId}
                  onChange={(e) => setUserForm({ ...userForm, businessId: e.target.value, branchId: '' })}
                >
                  <option value="">Select Business</option>
                  {businesses.map((b) => (
                    <option key={b.id} value={String(b.id)}>{b.businessName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>Branch (Optional for Owner)</label>
                <select
                  style={saInputStyle}
                  value={userForm.branchId}
                  onChange={(e) => setUserForm({ ...userForm, branchId: e.target.value })}
                >
                  <option value="">All Business Branches</option>
                  {filteredFormBranches.map((br) => (
                    <option key={br.id} value={String(br.id)}>{br.branchName}</option>
                  ))}
                </select>
              </div>
            </div>

          <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '14px' }}>
            <input
              type="checkbox"
              checked={userForm.active}
              onChange={(e) => setUserForm({ ...userForm, active: e.target.checked })}
              style={{ width: '16px', height: '16px', accentColor: '#14376E' }}
            />
            Active Account
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '6px' }}>
            <button type="button" style={saSecondaryBtn} onClick={() => setUserModalOpen(false)}>Cancel</button>
            <button type="submit" disabled={savingAction} style={saPrimaryBtn}>
              {savingAction ? 'Saving...' : 'Save User'}
            </button>
          </div>
        </form>
      </SaModal>

      {/* Reset Password Modal */}
      <SaModal
        open={!!pwdModalUser}
        title={`Reset Password: ${pwdModalUser?.username || ''}`}
        onClose={() => setPwdModalUser(null)}
        maxWidth="440px"
      >
        <form onSubmit={handleResetPassword} style={{ display: 'grid', gap: '12px' }}>
          <div>
            <label style={{ fontSize: '13px', fontWeight: 600, color: '#334155', display: 'block', marginBottom: '4px' }}>New Password (min 8 chars) *</label>
            <input
              required
              type="password"
              minLength={8}
              style={saInputStyle}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
            <button type="button" style={saSecondaryBtn} onClick={() => setPwdModalUser(null)}>Cancel</button>
            <button type="submit" disabled={savingAction} style={saPrimaryBtn}>Reset Password</button>
          </div>
        </form>
      </SaModal>
    </div>
  );
};
