import React, { useState, useEffect } from 'react'; 
import { NavLink, useNavigate } from 'react-router-dom'; 
import { useIndustry } from '../context/IndustryContext'; 
import { useAuth } from '../context/AuthContext';
import { isOwnerUser, isSingleUserUser, isBranchUser } from '../routes/OwnerGuard';
import { getTrialInfo } from '../utils/trialUtils';
import { 
  Building2, 
  UtensilsCrossed, 
  Coffee, 
  LayoutDashboard, 
  BedDouble, 
  CalendarCheck,
  ScrollText, 
  Clock, 
  Truck, 
  ClipboardList, 
  Grid, 
  ShoppingBag, 
  FileText, 
  Boxes, 
  UserCheck, 
  TruckIcon, 
  CreditCard, 
  BarChart3, 
  BadgeIndianRupee, 
  Crown, 
  ReceiptIndianRupee, 
  ShoppingCart, 
  Settings as SettingsIcon, 
  GitBranch,
  TrendingUp, 
  Flame, 
  X,
  PieChart,
  ShieldCheck,
  Layers,
  LifeBuoy,
} from 'lucide-react'; 
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import { getTenantStorageKey } from '../services/cafeService';
 
export const Sidebar: React.FC = () => { 
  const { activeIndustryCode, selectedIndustry } = useIndustry(); 
  const { user, business, selectedBranchId } = useAuth();
  const isOwner = isOwnerUser(user);
  const isSingle = isSingleUserUser(user);
  const isBranch = isBranchUser(user);
  // In /cafe/* workspace, My Subscription & Upgrade Plan are shown ONLY to Single Users.
  // Multi-branch Admins manage subscriptions exclusively in /owner/subscription; Sub-branches never see them.
  const canAccessPlans = isSingle;
  const { language: cafeLang, t, tr } = useCafeLanguage();
  const [cafeLogo, setCafeLogo] = useState<string | null>(null);
  const [cafeBrandName, setCafeBrandName] = useState<string>(() => business?.name || user?.businessName || 'My Cafe');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    const handleToggle = () => setIsMobileOpen((prev) => !prev);
    const handleClose = () => setIsMobileOpen(false);
    window.addEventListener('toggle_mobile_sidebar', handleToggle);
    window.addEventListener('close_mobile_sidebar', handleClose);
    return () => {
      window.removeEventListener('toggle_mobile_sidebar', handleToggle);
      window.removeEventListener('close_mobile_sidebar', handleClose);
    };
  }, []);

  useEffect(() => {
    const syncBrandAndLogo = () => {
      let resolvedLogo: string | null = null;
      let resolvedName = '';

      try {
        const tenantKey = getTenantStorageKey(business?.id || user?.businessId, selectedBranchId ?? user?.branchId ?? null);
        const rawTenant = localStorage.getItem(tenantKey);
        if (rawTenant) {
          const parsedTenant = JSON.parse(rawTenant);
          if (parsedTenant?.settings?.logo) resolvedLogo = parsedTenant.settings.logo;
          if (parsedTenant?.settings?.restaurantName?.trim()) resolvedName = parsedTenant.settings.restaurantName.trim();
        }
      } catch {}

      try {
        const rawLegacy = localStorage.getItem('ajalkar_cafe_settings');
        if (rawLegacy) {
          const parsed = JSON.parse(rawLegacy);
          if (!resolvedLogo && parsed.settings?.logo) resolvedLogo = parsed.settings.logo;
          if (!resolvedName && parsed.settings?.restaurantName?.trim()) resolvedName = parsed.settings.restaurantName.trim();
        }
      } catch {}

      try {
        const rawOwnerProfile = localStorage.getItem('ajalkar_owner_profile');
        if (rawOwnerProfile) {
          const parsedOwner = JSON.parse(rawOwnerProfile);
          if (!resolvedLogo && parsedOwner?.logo) resolvedLogo = parsedOwner.logo;
          if (!resolvedName && parsedOwner?.brandName?.trim()) resolvedName = parsedOwner.brandName.trim();
        }
      } catch {}

      if (!resolvedName) {
        resolvedName = business?.name || user?.businessName || 'My Cafe';
      }

      setCafeLogo(resolvedLogo);
      setCafeBrandName(resolvedName);
    };

    syncBrandAndLogo();
    window.addEventListener('cafe_data_updated', syncBrandAndLogo);
    window.addEventListener('owner_profile_updated', syncBrandAndLogo);
    return () => {
      window.removeEventListener('cafe_data_updated', syncBrandAndLogo);
      window.removeEventListener('owner_profile_updated', syncBrandAndLogo);
    };
  }, [business?.id, business?.name, user?.businessId, user?.businessName, user?.branchId, selectedBranchId]); 
 
  const getIndustryTheme = () => {
    return {
      title: 'Cafe & Bistro',
      icon: <Coffee size={20} color="#C18553" />,
      accentColor: '#C18553',
      badgeClass: 'badge-cafe',
    };
  }; 
 
  const theme = getIndustryTheme(); 
 
  return ( 
    <>
      {isMobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setIsMobileOpen(false)}
        />
      )}
      <aside className={`sidebar ${isMobileOpen ? 'open' : ''}`}> 
        {/* Workspace Brand Header */} 
        <div
          className="sidebar-header"
          style={{
            padding: '14px 14px 12px',
            borderBottom: '1px solid var(--border-default, #E9E9E7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        > 
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}> 
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: activeIndustryCode === 'CAFE' ? '#C18553' : '#2563EB',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                color: '#FFFFFF',
                boxShadow: activeIndustryCode === 'CAFE' ? '0 1px 3px rgba(193, 133, 83, 0.35)' : '0 1px 3px rgba(37, 99, 235, 0.25)',
                overflow: 'hidden',
              }}
            >
              {activeIndustryCode === 'CAFE' && cafeLogo ? (
                <img
                  src={cafeLogo}
                  alt="Ajalkar"
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
              ) : activeIndustryCode === 'CAFE' ? (
                <Coffee size={17} color="#FFFFFF" />
              ) : activeIndustryCode === 'MESS' ? (
                <UtensilsCrossed size={17} color="#FFFFFF" />
              ) : (
                <Building2 size={17} color="#FFFFFF" />
              )}
            </div>
            <div style={{ minWidth: 0 }}>
              <h2
                style={{
                  fontSize: '0.98rem',
                  fontWeight: 700,
                  color: 'var(--text-primary, #37352F)',
                  margin: 0,
                  lineHeight: 1.2,
                  letterSpacing: '-0.01em',
                }}
              >
                {cafeBrandName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            className="mobile-sidebar-close"
            onClick={() => setIsMobileOpen(false)}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-secondary, #787774)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '4px',
              display: 'none',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div> 

        <div className="sidebar-content" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', height: 'calc(100% - 64px)', overflowY: 'auto' }}> 
        <div> 
          {/* Dynamic Isolated Industry Navigation */} 
          <nav
            className="sidebar-nav"
            onClick={(e) => {
              if ((e.target as HTMLElement).closest('a')) {
                setIsMobileOpen(false);
              }
            }}
            style={{ paddingTop: '8px' }}
          > 
            {/* Prominent Owner Admin Panel Button (Image 1 reference) */}
            {isOwner && (
              <div style={{ padding: '4px 10px 12px 10px' }}>
                <button
                  type="button"
                  onClick={() => navigate('/owner/dashboard')}
                  style={{
                    width: '100%',
                    padding: '11px 13px',
                    borderRadius: '10px',
                    background: 'linear-gradient(135deg, #2D1A10 0%, #1A110B 100%)',
                    border: '1.5px solid #D97706',
                    boxShadow: '0 2px 8px rgba(217, 119, 6, 0.25)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    cursor: 'pointer',
                    color: '#FFFFFF',
                    transition: 'all 0.15s ease',
                    textAlign: 'left',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-1px)';
                    e.currentTarget.style.boxShadow = '0 4px 14px rgba(217, 119, 6, 0.38)';
                    e.currentTarget.style.borderColor = '#F59E0B';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'none';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(217, 119, 6, 0.25)';
                    e.currentTarget.style.borderColor = '#D97706';
                  }}
                >
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '7px',
                      background: 'rgba(245, 158, 11, 0.25)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#F59E0B',
                      flexShrink: 0,
                    }}
                  >
                    <Crown size={16} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#FEF3C7', letterSpacing: '-0.01em' }}>
                      {t.nav?.ownerAdminPanel || tr('Owner Admin Panel')}
                    </div>
                    <div style={{ fontSize: '0.65rem', color: '#FBBF24', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      {t.nav?.multiBranchCentral || tr('Multi-Branch Central')}
                    </div>
                  </div>
                </button>
              </div>
            )}

            {/* Cafe-only navigation */}
            {/* ================= CAFE INDUSTRY NAVIGATION ================= */}
            {activeIndustryCode === 'CAFE' && ( 
              <> 
                <NavLink to="/cafe/dashboard" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <LayoutDashboard size={18} /> 
                  <span>{t.nav?.cafeOverview || (cafeLang === 'Hindi' ? 'डैशबोर्ड ओवरव्यू' : cafeLang === 'Marathi' ? 'डॅशबोर्ड ओव्हरव्ह्यू' : 'Cafe Overview')}</span> 
                </NavLink> 
                <NavLink to="/cafe/pos" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <ShoppingBag size={18} /> 
                  <span>{t.nav?.livePos || (cafeLang === 'Hindi' ? 'लाइव बिलिंग (POS)' : cafeLang === 'Marathi' ? 'à¤²à¤¾à¤ˆà¤µà¥à¤¹ à¤¬à¤¿à¤²à¤¿à¤‚à¤— (POS)' : 'Live POS Billing')}</span> 
                </NavLink> 
                <NavLink to="/cafe/tables" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <Grid size={18} /> 
                  <span>{t.nav?.floorLayout || (cafeLang === 'Hindi' ? 'फ्लोर टेबल लेआउट' : cafeLang === 'Marathi' ? 'फ्लोअर टेबल लेआउट' : 'Floor Table Layout')}</span> 
                </NavLink> 
                <NavLink to="/cafe/payments" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <CreditCard size={18} /> 
                  <span>{t.nav?.payments || (cafeLang === 'Hindi' ? 'भुगतान एवं रसीदें' : cafeLang === 'Marathi' ? 'पेमेंट आणि पावत्या' : 'Payments')}</span> 
                </NavLink> 
                <NavLink to="/cafe/kitchen" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <Flame size={18} /> 
                  <span>{t.nav?.kitchenKot || (cafeLang === 'Hindi' ? 'रसोई / KOT' : cafeLang === 'Marathi' ? 'स्वयंपाकघर / KOT' : 'Kitchen / KOT')}</span> 
                </NavLink> 
                <NavLink to="/cafe/menu" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <Coffee size={18} /> 
                  <span>{t.nav?.menuPricing || (cafeLang === 'Hindi' ? 'मेनू और मूल्य' : cafeLang === 'Marathi' ? 'मेनू व किंमती' : 'Menu & Pricing')}</span> 
                </NavLink> 
                <NavLink to="/cafe/reports" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <BarChart3 size={18} /> 
                  <span>{t.nav?.reportsAnalytics || (cafeLang === 'Hindi' ? 'à¤°à¤¿à¤ªà¥‹à¤°à¥à¤Ÿà¥à¤¸ à¤”à¤° à¤œà¥€à¤à¤¸à¤Ÿà¥€' : cafeLang === 'Marathi' ? 'à¤…à¤¹à¤µà¤¾à¤² à¤µ à¤œà¥€à¤à¤¸à¤Ÿà¥€' : 'Reports & Analytics')}</span> 
                </NavLink> 
                <NavLink to="/cafe/settings" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <SettingsIcon size={18} /> 
                  <span>{t.nav?.settings || (cafeLang === 'Hindi' ? 'à¤¸à¥‡à¤Ÿà¤¿à¤‚à¤—à¥à¤¸' : cafeLang === 'Marathi' ? 'à¤¸à¥‡à¤Ÿà¤¿à¤‚à¤—à¥à¤œ' : 'Settings')}</span> 
                </NavLink> 
                <NavLink to="/cafe/support" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}> 
                  <LifeBuoy size={18} /> 
                  <span>{tr('Support & Complaints')}</span> 
                </NavLink>
                {canAccessPlans && (
                  <NavLink to="/cafe/subscription" className={({ isActive }) => `nav-item ${isActive || location.pathname === '/cafe/plans' ? 'active' : ''}`}>
                    <Crown size={18} />
                    <span>{tr('My Subscription')}</span>
                  </NavLink>
                )} 
              </> 
            )} 
          </nav> 
        </div> 
 
        {/* Bottom Subscription Widget (Strictly for Single User & Main Branch Admin) */} 
        {canAccessPlans && (
          <div 
            style={{ 
              margin: '12px 10px', 
              padding: '12px 12px', 
              borderRadius: '8px', 
              background: '#FFFFFF', 
              border: '1px solid var(--border-default, #E9E9E7)', 
              boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(15, 15, 15, 0.04))', 
            }} 
          > 
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', marginBottom: '4px' }}> 
              <Crown size={15} color="#C18553" /> 
              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary, #37352F)' }}>
                Bistro POS Pro Plan
              </span> 
            </div> 
            <p style={{ fontSize: '0.72rem', color: getTrialInfo(user?.businessId).isExpiringSoon ? '#DC2626' : 'var(--text-secondary, #787774)', fontWeight: getTrialInfo(user?.businessId).isExpiringSoon ? 700 : 400, marginBottom: '10px', marginTop: '2px' }}> 
              {getTrialInfo(user?.businessId).formattedStatus}
            </p> 
            
              <button 
                onClick={() => navigate('/cafe/plans')}
                className="btn btn-primary"
                style={{ 
                  width: '100%', 
                  height: '30px', 
                  borderRadius: '6px', 
                  fontSize: '0.78rem', 
                  fontWeight: 600, 
                }} 
              >
                {tr('Upgrade Plan')}
              </button>
          </div>
        )} 

        {activeIndustryCode === 'CAFE' && (
          <div
            style={{
              padding: '10px 16px 14px',
              textAlign: 'center',
              fontStyle: 'italic',
              fontFamily: "'Playfair Display', Georgia, serif",
              fontSize: '0.88rem',
              color: '#DEC3AA',
              letterSpacing: '0.03em',
              opacity: 0.95,
              userSelect: 'none',
              borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            }}
          >
            {cafeLang === 'Hindi' ? 'à¤…à¤šà¥à¤›à¤¾ à¤–à¤¾à¤¨à¤¾, à¤¬à¥‡à¤¹à¤¤à¤° à¤®à¥‚à¤¡' : cafeLang === 'Marathi' ? 'à¤‰à¤¤à¥à¤¤à¤® à¤–à¤¾à¤¦à¥à¤¯, à¤†à¤¨à¤‚à¤¦à¥€ à¤®à¤¨' : 'Good Food, Better Mood'}
          </div>
        )}
      </div>
    </aside> 
    </>
  ); 
};
