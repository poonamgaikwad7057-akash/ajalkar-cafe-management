import React, { useState, useEffect, useRef, useCallback } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Layers,
  Users,
  BarChart3,
  LifeBuoy,
  Settings,
  LogOut,
  Menu,
  X,
  Coffee,
  KeyRound,
  Bell,
  DatabaseBackup,
} from 'lucide-react';
import { useSuperAdminAuth } from '../context/SuperAdminAuthContext';
import { superAdminApi } from '../services/superAdminApi';
import { notifySuperAdminSync, useSuperAdminRealtimeEngine } from '../services/superAdminSync';
import { isSuperAdminNotifRead, resolveSuperAdminNotificationTarget } from '../pages/superadmin/components/SuperAdminUI';
import { useToast } from '../context/ToastContext';
import '../pages/superadmin/superadmin.css';

interface SidebarItem {
  label: string;
  to: string;
  icon: React.ReactNode;
  badge?: string;
}

const SIDEBAR_ITEMS: SidebarItem[] = [
  { label: 'Dashboard', to: '/superadmin/dashboard', icon: <LayoutDashboard size={18} /> },
  { label: 'Business Management', to: '/superadmin/businesses', icon: <Building2 size={18} /> },
  { label: 'Subscription Management', to: '/superadmin/subscriptions', icon: <Layers size={18} /> },
  { label: 'Payment & Finance', to: '/superadmin/payments', icon: <CreditCard size={18} /> },
  { label: 'User & Role Management', to: '/superadmin/users', icon: <Users size={18} /> },
  { label: 'Reports & Analytics', to: '/superadmin/reports', icon: <BarChart3 size={18} /> },
  { label: 'Support & Complaints', to: '/superadmin/support', icon: <LifeBuoy size={18} /> },
  { label: 'Notification Management', to: '/superadmin/notifications', icon: <Bell size={18} /> },
  { label: 'System Backup', to: '/superadmin/backup', icon: <DatabaseBackup size={18} /> },
  { label: 'Settings', to: '/superadmin/settings', icon: <Settings size={18} /> },
];

export const SuperAdminLayout: React.FC = () => {
  const { user, logout } = useSuperAdminAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [notiOpen, setNotiOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([]);
  const notiRef = useRef<HTMLDivElement | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await superAdminApi.get('/superadmin/notifications', { params: { page: 0, size: 20 } });
      setNotifications(res.data?.data?.content || []);
    } catch {
      // ignore non-fatal navbar notification poll failure
    }
  }, []);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notiRef.current && !notiRef.current.contains(e.target as Node)) {
        setNotiOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useSuperAdminRealtimeEngine((detail) => {
    const name = detail.businessName || detail.payload?.businessName || detail.message;
    showToast('info', name ? `New Cafe Registered: ${name}` : 'New business registered — list updated!');
    void loadNotifications();
  });

  React.useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth < 640;
      setIsMobile(mobile);
      if (!mobile) {
        setSidebarOpen(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate('/superadmin/login', { replace: true });
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await superAdminApi.post('/superadmin/auth/change-password', { currentPassword, newPassword });
      showToast('success', 'Password changed successfully');
      setCurrentPassword('');
      setNewPassword('');
      setSecurityModalOpen(false);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to change password');
    }
  };

  return (
    <div className="sa-shell">
      {/* Mobile Overlay */}
      {isMobile && sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.55)', zIndex: 40 }}
        />
      )}

      {/* Sidebar */}
      {sidebarOpen && (
        <aside
          className="sa-sidebar"
          style={{
            position: isMobile ? 'fixed' : 'sticky',
            height: '100dvh',
            boxShadow: isMobile ? '6px 0 24px rgba(15,23,42,0.35)' : undefined,
          }}
        >
          <div style={{
            padding: '16px 18px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.10)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '11px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'rgba(255, 255, 255, 0.10)',
                border: '1px solid rgba(255, 255, 255, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                flexShrink: 0,
              }}>
                <Coffee size={20} />
              </div>
              <div>
                <div style={{ fontSize: '15.5px', fontWeight: 700, color: '#FFFFFF', lineHeight: 1.2, letterSpacing: '0.02em' }}>AJALKAR SAAS</div>
                <div style={{ fontSize: '12.5px', color: '#B7CAE6', marginTop: '2px' }}>Super Admin Console</div>
              </div>
            </div>
            {isMobile && (
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                style={{ background: 'none', border: 'none', color: '#CBD5E1', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
              >
                <X size={20} />
              </button>
            )}
          </div>

        <nav className="sa-sidebar-nav">
          {SIDEBAR_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => { if (isMobile) setSidebarOpen(false); }}
                className={({ isActive }) => `sa-nav-link${isActive ? ' active' : ''}`}
              >
                {item.icon}
                <span style={{ flex: 1 }}>{item.label}</span>
                {item.badge && (
                  <span style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 7px',
                    borderRadius: '999px',
                    background: 'rgba(99, 102, 241, 0.25)',
                    color: '#C7D2FE',
                    border: '1px solid rgba(129, 140, 248, 0.4)',
                  }}>
                    {item.badge}
                  </span>
                )}
              </NavLink>
            ))}
        </nav>

        <div style={{ padding: '12px 14px', borderTop: '1px solid rgba(255, 255, 255, 0.10)' }}>
          <button
            type="button"
            onClick={() => setSecurityModalOpen(true)}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              background: 'rgba(255, 255, 255, 0.08)',
              color: '#FFFFFF',
              fontSize: '13.5px',
              fontWeight: 600,
              cursor: 'pointer',
              marginBottom: '8px',
            }}
          >
            <KeyRound size={16} />
            <span>Change Password</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '9px',
              padding: '9px 12px',
              borderRadius: '10px',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              background: 'rgba(255, 255, 255, 0.06)',
              color: '#E2ECFA',
              fontSize: '13.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>
      )}

      {/* Main Content */}
      <div className="sa-main-wrap">
        <header
          className="sa-header"
          style={{ padding: isMobile ? '0 14px' : '0 26px' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <button
              type="button"
              onClick={() => setSidebarOpen((o) => !o)}
              title="Toggle Sidebar"
              style={{ background: '#FFFFFF', border: '1px solid #DFD7C4', borderRadius: '8px', padding: '8px', cursor: 'pointer', color: '#0F274D', display: 'flex', alignItems: 'center', flexShrink: 0 }}
            >
              <Menu size={19} />
            </button>
            <span style={{ fontSize: '16px', fontWeight: 700, color: '#0F274D', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Centralized Cafe SaaS Administration
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexShrink: 0 }}>
            <div ref={notiRef} style={{ position: 'relative' }}>
              <button
                type="button"
                title="Notifications"
                aria-label="Notifications"
                onClick={() => {
                  setNotiOpen((prev) => !prev);
                  void loadNotifications();
                }}
                style={{
                  position: 'relative',
                  background: '#FFFFFF',
                  border: '1px solid #DFD7C4',
                  borderRadius: '10px',
                  padding: '8px',
                  cursor: 'pointer',
                  color: '#0F274D',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Bell size={19} />
                {(() => {
                  const unreadCount = notifications.filter((n) => !isSuperAdminNotifRead(n)).length;
                  return unreadCount > 0 ? (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-5px',
                        right: '-5px',
                        minWidth: '18px',
                        height: '18px',
                        padding: '0 5px',
                        borderRadius: '999px',
                        background: '#DC2626',
                        color: '#FFFFFF',
                        fontSize: '11px',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {unreadCount}
                    </span>
                  ) : null;
                })()}
              </button>

              {notiOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: '44px',
                    right: 0,
                    width: isMobile ? '290px' : '360px',
                    maxHeight: '420px',
                    background: '#FFFFFF',
                    borderRadius: '12px',
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 14px 34px rgba(15, 23, 42, 0.14)',
                    zIndex: 60,
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      padding: '12px 14px',
                      borderBottom: '1px solid #E2E8F0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      background: '#F8FAFC',
                    }}
                  >
                    <span style={{ fontSize: '14px', fontWeight: 700, color: '#0F172A' }}>
                      Notifications ({notifications.length})
                    </span>
                  </div>

                  <div style={{ overflowY: 'auto', maxHeight: '315px' }}>
                    {notifications.length === 0 ? (
                      <div style={{ padding: '24px 16px', textAlign: 'center', fontSize: '13.5px', color: '#64748B' }}>
                        No notifications yet.
                      </div>
                    ) : (
                      notifications.map((n) => {
                        const unread = !isSuperAdminNotifRead(n);
                        const target = resolveSuperAdminNotificationTarget(n);
                        return (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotiOpen(false);
                              if (unread) {
                                setNotifications((prev) => prev.map((it) => (it.id === n.id ? { ...it, deliveryStatus: 'READ', readAtUtc: new Date().toISOString() } : it)));
                                void superAdminApi.patch(`/superadmin/notifications/${n.id}/read`).then(() => notifySuperAdminSync('BUSINESS_UPDATED')).catch(() => {});
                              }
                              navigate(target.route, target.state ? { state: target.state } : undefined);
                            }}
                            style={{
                              width: '100%',
                              textAlign: 'left',
                              padding: '11px 14px',
                              border: 'none',
                              borderBottom: '1px solid #EFEADF',
                              background: unread ? '#EBF1FA' : '#FFFFFF',
                              cursor: 'pointer',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '3px',
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontSize: '13.5px', fontWeight: 700, color: '#0F274D' }}>
                                {n.title || n.eventCode || 'Notification'}
                              </span>
                              <span style={{ fontSize: '11px', color: '#14376E', fontWeight: 700, flexShrink: 0 }}>
                                {target.actionLabel} →
                              </span>
                            </div>
                            <div style={{ fontSize: '12.5px', color: '#475569', lineHeight: 1.35 }}>
                              {n.customerName && n.customerName !== 'Platform Broadcast' && (
                                <strong style={{ color: '#0F274D', marginRight: '6px' }}>{n.customerName}:</strong>
                              )}
                              {n.message || '—'}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setNotiOpen(false);
                      navigate('/superadmin/notifications');
                    }}
                    style={{
                      padding: '10px 14px',
                      border: 'none',
                      borderTop: '1px solid #E7E0CE',
                      background: '#FAF7EE',
                      color: '#14376E',
                      fontSize: '13px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      textAlign: 'center',
                    }}
                  >
                    Open Notification Management →
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '5px 12px 5px 6px', borderRadius: '999px', background: '#FFFFFF', border: '1px solid #DFD7C4' }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '999px',
                  background: '#0F274D',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {(user?.fullName || user?.username || 'SA').slice(0, 2).toUpperCase()}
              </div>
              <div style={{ textAlign: 'left', lineHeight: 1.25 }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F274D' }}>
                  {user?.fullName || user?.username}
                </div>
                <div style={{ fontSize: '11px', color: '#475569', fontWeight: 600 }}>
                  {user?.role}
                </div>
              </div>
            </div>
          </div>
        </header>

        <main className="sa-main" style={{ padding: isMobile ? '14px' : '22px 24px' }}>
          <div className="sa-container">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Change Password Modal */}
      {securityModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.55)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          zIndex: 100,
        }}>
          <div style={{ width: '100%', maxWidth: '440px', background: '#fff', borderRadius: '16px', padding: '24px', boxShadow: '0 24px 56px -8px rgba(15, 23, 42, 0.25)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#0F172A' }}>Change Password</h3>
              <button onClick={() => setSecurityModalOpen(false)} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', cursor: 'pointer', color: '#64748B', padding: '4px', display: 'flex', alignItems: 'center' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleChangePassword}>
              <input
                type="password"
                required
                placeholder="Current password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', marginBottom: '10px', boxSizing: 'border-box', fontSize: '14px' }}
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="New password (min 8 chars)"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                style={{ width: '100%', padding: '10px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', marginBottom: '14px', boxSizing: 'border-box', fontSize: '14px' }}
              />
              <button type="submit" style={{ width: '100%', padding: '10px 16px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #123368, #1C488D)', color: '#fff', fontSize: '14px', fontWeight: 600, cursor: 'pointer' }}>
                Update Password
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
