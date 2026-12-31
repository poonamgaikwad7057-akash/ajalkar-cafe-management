import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useIndustry } from '../context/IndustryContext';
import {
  Crown,
  LayoutDashboard,
  GitBranch,
  BarChart3,
  LogOut,
  Palette,
  ArrowLeft,
  Coffee,
  Menu,
  X,
  ChevronDown,
  TrendingUp,
  ReceiptIndianRupee,
  Bell,
} from 'lucide-react';
import { branchService } from '../services/branchService';
import { CafeBranch } from '../types';
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import { useRealTimeConnectionStatus } from '../services/realTimeSyncService';
import { CafeLanguageSelector } from '../cafe/components/CafeLanguageSelector';
import { QrOrderNotificationCenter } from '../cafe/components/QrOrderNotificationCenter';
import { getTrialInfo } from '../utils/trialUtils';
import './ownerStyles.css';

export const OwnerLayout: React.FC = () => {
  const { user, business, logout, selectedBranchId, setSelectedBranchId } = useAuth();
  const { activeIndustryCode } = useIndustry();
  const { language, t, tr } = useCafeLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const isMainBranchAdmin = !user?.roles?.some((r: string) => r.toUpperCase().includes('BRANCH'));

  // Branch selector state for Owner Dashboard header
  const [branches, setBranches] = useState<CafeBranch[]>([]);
  const [isBranchMenuOpen, setIsBranchMenuOpen] = useState(false);

  useEffect(() => {
    const bizId = user?.businessId || business?.id || 1;
    branchService
      .getBranches(bizId)
      .then((res) => {
        const list = Array.isArray((res as any)?.data) ? (res as any).data : Array.isArray(res) ? res : [];
        if (list.length > 0) setBranches(list);
      })
      .catch(() => {});
  }, [user?.businessId, business?.id]);

  const activeBranchLabel = React.useMemo(() => {
    if (selectedBranchId == null) return tr('All Branches');
    const found = branches.find((b) => Number(b.id) === Number(selectedBranchId));
    return found?.branchName || `Branch #${selectedBranchId}`;
  }, [selectedBranchId, branches, tr]);

  // Mobile sidebar drawer state
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const { isConnected } = useRealTimeConnectionStatus();
  const [, setEntitlementTick] = useState(0);
  const [isNotifOpen, setIsNotifOpen] = useState(false);

  // Load profile and theme from storage or fallbacks
  const [profile, setProfile] = useState<{
    brandName: string;
    ownerName: string;
    logo?: string;
  }>({
    brandName: business?.name || 'AJALKAR Cafe & Bistro',
    ownerName: user?.fullName || user?.username || 'Owner Admin',
    logo: '',
  });

  const [accentColor, setAccentColor] = useState<string>('#C18553');

  const syncSettings = () => {
    try {
      const rawProfile = localStorage.getItem('ajalkar_owner_profile');
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        setProfile((prev) => ({
          ...prev,
          brandName: parsed.brandName || prev.brandName,
          ownerName: parsed.ownerName || prev.ownerName,
          logo: parsed.logo || '',
        }));
      }

      const rawTheme = localStorage.getItem('ajalkar_owner_theme');
      let loadedMode = 'light';
      let activeAccent = '#C18553';
      if (rawTheme) {
        const parsedTheme = JSON.parse(rawTheme);
        if (parsedTheme.accentColor) {
          activeAccent = parsedTheme.accentColor;
        }
        if (parsedTheme.themeMode === 'dark') {
          loadedMode = 'dark';
        }
      }

      setAccentColor(activeAccent);
      document.documentElement.style.setProperty('--owner-theme-accent', activeAccent);
      document.documentElement.setAttribute('data-theme', loadedMode);
    } catch (e) {
      console.error('Error syncing owner settings', e);
    }
  };

  useEffect(() => {
    syncSettings();
    const handleEntitlementRefresh = () => setEntitlementTick((t) => t + 1);
    window.addEventListener('owner_profile_updated', syncSettings);
    window.addEventListener('owner_theme_updated', syncSettings);
    window.addEventListener('ajalkar_trial_updated', handleEntitlementRefresh);

    return () => {
      window.removeEventListener('owner_profile_updated', syncSettings);
      window.removeEventListener('owner_theme_updated', syncSettings);
      window.removeEventListener('ajalkar_trial_updated', handleEntitlementRefresh);
    };
  }, []);

  // Close mobile drawer on route change
  useEffect(() => {
    setIsMobileOpen(false);
  }, [location.pathname]);

  const returnIndustry = (activeIndustryCode || business?.industryType || 'CAFE').toLowerCase();

  const handleSignOut = () => {
    logout();
    navigate(`/login?industry=${returnIndustry}`, { replace: true });
  };

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: 'var(--owner-bg-canvas, #F8FAFC)', flexDirection: 'column' }}>
      {/* MOBILE TOP BAR (Shown on <= 1024px screens) */}
      <header className="owner-mobile-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '8px',
              background: accentColor,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#FFFFFF',
              overflow: 'hidden',
              flexShrink: 0,
            }}
          >
            {profile.logo ? (
              <img src={profile.logo} alt="Logo" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            ) : (
              <Crown size={18} />
            )}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.90rem', fontWeight: 750, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {tr('Owner Admin Panel')}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CafeLanguageSelector variant="compact" />
          <button
            type="button"
            className="owner-hamburger-btn"
            onClick={() => setIsMobileOpen((prev) => !prev)}
            aria-label={isMobileOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
          >
            {isMobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
        {/* MOBILE SIDEBAR BACKDROP */}
        <div
          className={`owner-sidebar-backdrop ${isMobileOpen ? 'active' : ''}`}
          onClick={() => setIsMobileOpen(false)}
          aria-hidden="true"
        />

        {/* 1. DARK EXECUTIVE SIDEBAR (Responsive Drawer on Mobile) */}
        <aside
          className={`owner-sidebar-wrapper ${isMobileOpen ? 'mobile-open' : ''}`}
          style={{
            width: '260px',
            height: '100%',
            overflowY: 'auto',
            backgroundColor: '#18181B',
            color: '#FFFFFF',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            flexShrink: 0,
            borderRight: '1px solid #27272A',
            zIndex: 100,
          }}
        >
          <div>
            {/* Header Brand */}
            <div
              style={{
                padding: '20px 18px',
                borderBottom: '1px solid #27272A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '8px',
                    background: accentColor,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#FFFFFF',
                    boxShadow: `0 2px 8px ${accentColor}66`,
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  {profile.logo ? (
                    <img
                      src={profile.logo}
                      alt="Logo"
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <Crown size={20} />
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize: '0.94rem',
                      fontWeight: 700,
                      color: '#FFFFFF',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={tr('Owner Admin Panel')}
                  >
                    {tr('Owner Admin Panel')}
                  </div>
                </div>
              </div>

              {/* Close Button on Mobile Drawer */}
              <button
                type="button"
                onClick={() => setIsMobileOpen(false)}
                className="owner-hamburger-btn mobile-only"
                style={{ display: isMobileOpen ? 'flex' : 'none' }}
                aria-label="Close drawer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Central Navigation */}
            <div style={{ padding: '16px 12px' }}>
              <div
                style={{
                  fontSize: '0.66rem',
                  fontWeight: 700,
                  color: '#71717A',
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  padding: '0 12px 10px',
                }}
              >
                {tr('Admin Modules')}
              </div>

              <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                {/* 1. Overview */}
                <NavLink
                  to="/owner/dashboard"
                  end
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <LayoutDashboard size={17} style={{ color: (location.pathname === '/owner/dashboard' || location.pathname === '/owner') ? accentColor : '#94A3B8' }} />
                  <span>{t.nav?.overview || tr('Overview')}</span>
                </NavLink>

                {/* 2. Branch Management */}
                <NavLink
                  to="/owner/branches"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <GitBranch size={17} style={{ color: location.pathname.includes('/branches') ? accentColor : '#94A3B8' }} />
                  <span>{t.nav?.branchManagement || tr('Branch Management')}</span>
                </NavLink>

                {/* 3. Billing Performance */}
                <NavLink
                  to="/owner/billing-performance"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <ReceiptIndianRupee size={17} style={{ color: location.pathname.includes('/billing-performance') ? accentColor : '#94A3B8' }} />
                  <span>{tr('Billing Performance')}</span>
                </NavLink>

                {/* 4. Profit Analysis */}
                <NavLink
                  to="/owner/profit-analysis"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <TrendingUp size={17} style={{ color: location.pathname.includes('/profit-analysis') ? accentColor : '#94A3B8' }} />
                  <span>{tr('Profit Analysis')}</span>
                </NavLink>

                {/* 5. Reports & Analytics */}
                <NavLink
                  to="/owner/reports"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <BarChart3 size={17} style={{ color: location.pathname.includes('/reports') ? accentColor : '#94A3B8' }} />
                  <span>{tr('Reports & Analytics')}</span>
                </NavLink>

                {/* 6. My Subscription */}
                <NavLink
                  to="/owner/subscription"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive || location.pathname.includes('/plans')
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <Crown size={17} style={{ color: (location.pathname.includes('/subscription') || location.pathname.includes('/plans')) ? accentColor : '#94A3B8' }} />
                  <span>{tr('My Subscription')}</span>
                </NavLink>

                {/* 4. Settings & Theme */}
                <NavLink
                  to="/owner/settings"
                  className={({ isActive }) => `owner-nav-item ${isActive ? 'active' : ''}`}
                  style={({ isActive }) =>
                    isActive
                      ? {
                          backgroundColor: '#27272A',
                          color: '#FFFFFF',
                          borderLeft: `3px solid ${accentColor}`,
                        }
                      : {}
                  }
                >
                  <Palette size={17} style={{ color: location.pathname.includes('/settings') ? accentColor : '#94A3B8' }} />
                  <span>{t.nav?.themeSettings || tr('Settings & Theme')}</span>
                </NavLink>
              </nav>
            </div>
          </div>

          {/* Bottom Actions */}
          <div style={{ padding: '16px 14px', borderTop: '1px solid #27272A', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {/* Return Button to Branch POS */}
            <button
              type="button"
              onClick={() => navigate(`/${returnIndustry}/dashboard`)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                background: '#27272A',
                color: '#F4F4F5',
                border: '1px solid #3F3F46',
                fontSize: '0.80rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = accentColor;
                e.currentTarget.style.color = '#FFFFFF';
                e.currentTarget.style.borderColor = accentColor;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#27272A';
                e.currentTarget.style.color = '#F4F4F5';
                e.currentTarget.style.borderColor = '#3F3F46';
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                <ArrowLeft size={14} />
                {t.nav?.returnToPos || tr('Return to Cafe POS')}
              </span>
              <span style={{ fontSize: '0.70rem', opacity: 0.7 }}>{t.nav?.outlet || tr('Outlet')}</span>
            </button>

            {/* Admin Sign Out */}
            <button
              type="button"
              onClick={handleSignOut}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                background: 'transparent',
                color: '#A1A1AA',
                border: 'none',
                fontSize: '0.78rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.color = '#EF4444';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.color = '#A1A1AA';
              }}
            >
              <LogOut size={14} />
              <span>{t.nav?.signOut || tr('Sign Out')}</span>
            </button>
          </div>
        </aside>

        {/* 2. MAIN CONTENT VIEW */}
        <main style={{ flex: 1, minWidth: 0, height: '100%', overflowY: 'auto', overflowX: 'hidden', display: 'flex', flexDirection: 'column' }}>
          {/* Executive Top Bar with Trial Pill for Admin Suite */}
          <div
            style={{
              padding: '12px 24px',
              background: 'var(--owner-bg-surface, #FFFFFF)',
              borderBottom: '1px solid var(--owner-border, #E2E8F0)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '16px',
              flexShrink: 0,
              position: 'sticky',
              top: 0,
              zIndex: 20,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              {/* Branch Icon & Selector */}
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => setIsBranchMenuOpen((o) => !o)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '5px 11px',
                    borderRadius: '8px',
                    border: `1px solid ${accentColor}40`,
                    background: `${accentColor}12`,
                    color: '#332218',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                  title="Select Branch"
                >
                  <GitBranch size={14} color={accentColor} />
                  <span>{activeBranchLabel}</span>
                  <ChevronDown size={13} color="#64748B" />
                </button>

                {isBranchMenuOpen && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      top: 'calc(100% + 6px)',
                      minWidth: '210px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E2E8F0',
                      borderRadius: '10px',
                      boxShadow: '0 10px 30px rgba(15, 23, 42, 0.14)',
                      padding: '6px',
                      zIndex: 1200,
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBranchId(null);
                        setIsBranchMenuOpen(false);
                      }}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: '7px',
                        border: 'none',
                        background: selectedBranchId == null ? `${accentColor}18` : 'transparent',
                        color: selectedBranchId == null ? accentColor : '#1E293B',
                        fontWeight: selectedBranchId == null ? 700 : 500,
                        fontSize: '0.8rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <GitBranch size={13} />
                      <span>{tr('All Branches')}</span>
                    </button>
                    {branches.map((b) => {
                      const isSel = Number(selectedBranchId) === Number(b.id);
                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setSelectedBranchId(b.id);
                            setIsBranchMenuOpen(false);
                          }}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderRadius: '7px',
                            border: 'none',
                            background: isSel ? `${accentColor}18` : 'transparent',
                            color: isSel ? accentColor : '#1E293B',
                            fontWeight: isSel ? 700 : 500,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                          }}
                        >
                          <GitBranch size={13} />
                          <span>{b.branchName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Executive Language Selector */}
              <CafeLanguageSelector variant="compact" />

              {/* Trial Pill (Admin Page) */}
              {isMainBranchAdmin && (() => {
                const trial = getTrialInfo(user?.businessId);
                const showRenewalNotif = trial.isExpiringSoon;
                return (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', position: 'relative' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: trial.isExpiringSoon ? '#FEF2F2' : '#FEF3C7',
                        border: `1px solid ${trial.isExpiringSoon ? '#FCA5A5' : '#FDE68A'}`,
                        padding: '5px 12px',
                        borderRadius: '8px',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        color: trial.isExpiringSoon ? '#991B1B' : '#92400E',
                      }}
                    >
                      <span style={{ color: trial.isExpiringSoon ? '#DC2626' : '#D97706' }}>⚡</span>
                      <span>
                        {trial.subscriptionStatus === 'ACTIVE'
                          ? trial.formattedStatus
                          : (language as string) === 'mr'
                          ? `२८ दिवस मोफत चाचणी • ${trial.daysRemaining} दिवस शिल्लक`
                          : (language as string) === 'hi'
                          ? `२८ दिन फ्री ट्रायल • ${trial.daysRemaining} दिन शेष`
                          : trial.formattedStatus}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigate('/owner/subscription')}
                        style={{
                          background: trial.isExpiringSoon ? '#DC2626' : '#D97706',
                          color: '#FFFFFF',
                          border: 'none',
                          padding: '3px 9px',
                          borderRadius: '5px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          marginLeft: '4px',
                        }}
                      >
                        {t.nav?.renew || tr('Renew')}
                      </button>
                    </div>

                    {/* Application Notification Bell */}
                    <button
                      type="button"
                      onClick={() => setIsNotifOpen((prev) => !prev)}
                      aria-label="Notifications"
                      style={{
                        position: 'relative',
                        width: '36px',
                        height: '36px',
                        borderRadius: '9px',
                        border: '1px solid var(--owner-border-subtle, #E2E8F0)',
                        background: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        color: '#334155',
                      }}
                    >
                      <Bell size={17} />
                      {showRenewalNotif && (
                        <span
                          style={{
                            position: 'absolute',
                            top: '-4px',
                            right: '-4px',
                            minWidth: '17px',
                            height: '17px',
                            borderRadius: '999px',
                            background: '#DC2626',
                            color: '#FFFFFF',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0 4px',
                          }}
                        >
                          1
                        </span>
                      )}
                    </button>

                    {isNotifOpen && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '44px',
                          right: 0,
                          width: '320px',
                          background: '#FFFFFF',
                          border: '1px solid #E2E8F0',
                          borderRadius: '12px',
                          boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                          zIndex: 100,
                          overflow: 'hidden',
                        }}
                      >
                        <div style={{ padding: '12px 14px', borderBottom: '1px solid #F1F5F9', fontWeight: 700, fontSize: '0.85rem', color: '#0F172A' }}>
                          {tr('Notifications')} ({showRenewalNotif ? 1 : 0})
                        </div>
                        {showRenewalNotif ? (
                          <div
                            onClick={() => {
                              setIsNotifOpen(false);
                              navigate('/owner/subscription');
                            }}
                            style={{
                              padding: '12px 14px',
                              cursor: 'pointer',
                              background: '#FEF2F2',
                              borderLeft: '3px solid #DC2626',
                            }}
                          >
                            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#991B1B', marginBottom: '4px' }}>
                              {trial.daysRemaining <= 0
                                ? tr('Plan Expired — Renew Now')
                                : `${tr('Plan Expiring Soon')}: ${trial.daysRemaining} ${trial.daysRemaining === 1 ? 'Day' : 'Days'} Left`}
                            </div>
                            <div style={{ fontSize: '0.76rem', color: '#7F1D1D', lineHeight: 1.4 }}>
                              {trial.daysRemaining <= 0
                                ? 'Your subscription plan has expired. Click here to renew your plan.'
                                : `Your subscription plan will expire in ${trial.daysRemaining} day${trial.daysRemaining === 1 ? '' : 's'}. Click here to renew.`}
                            </div>
                          </div>
                        ) : (
                          <div style={{ padding: '18px 14px', textAlign: 'center', fontSize: '0.8rem', color: '#64748B' }}>
                            {tr('No new notifications')}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>

          <Outlet />
        </main>
      </div>
      <QrOrderNotificationCenter />
    </div>
  );
};
