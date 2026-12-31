import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Animated,
  Dimensions,
  Platform,
  Alert,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';

import { useDrawer } from '../context/DrawerContext';
import { useAuth } from '../context/AuthContext';
import { navigate, getCurrentRouteName } from '../navigation/navigationRef';
import { useCafeLanguage } from '../utils/useCafeLanguage';
import { getTrialInfo } from '../utils/trialUtils';
import { settingsService, addSettingsChangeListener } from '../services/cafeApi';
import { useRealTimeSync } from '../services/realTimeSyncService';

const SCREEN_WIDTH = Dimensions.get('window').width;
const DRAWER_WIDTH = Math.min(Math.round(SCREEN_WIDTH * 0.82), 310);

// Espresso Dark Palette matching exact Web Cafe Sidebar
const THEME = {
  background: '#332218',
  border: '#432E22',
  borderSubtle: 'rgba(255, 255, 255, 0.08)',
  textPrimary: '#FFFFFF',
  textSecondary: '#DEC3AA',
  textMuted: '#A68D7E',
  accent: '#C18553',
  cardBg: '#FFFFFF',
  cardTitle: '#2C1810',
  cardText: '#787774',
};

interface NavItem {
  id: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
  target?: string;
  isTab?: boolean;
  action?: () => void;
}

export const CafeSidebarDrawer: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { isOpen, closeDrawer, openNotifDrawer, notifBadgeCount } = useDrawer();
  const { user, businessId, isOwner, isSingleUser, isBranchUser, logout, selectedBranchId } = useAuth();
  const effectiveBranchId = selectedBranchId != null ? Number(selectedBranchId) : user?.branchId != null ? Number(user.branchId) : 1;
  const isMainBranchAdmin = isOwner && (effectiveBranchId === 1 || !user?.branchId);
  const canAccessPlans = isSingleUser;
  const trial = getTrialInfo(user?.businessId);
  const { language, tr } = useCafeLanguage();

  const [cafeBrandName, setCafeBrandName] = useState<string>((user as any)?.businessName || 'My Cafe');
  const [cafeLogo, setCafeLogo] = useState<string | null>(null);

  const syncBrandFromSettings = React.useCallback(async () => {
    try {
      const cfg = await settingsService.getSettings(businessId || user?.businessId || 1);
      if (cfg?.restaurantName?.trim()) {
        setCafeBrandName(cfg.restaurantName.trim());
      } else if ((user as any)?.businessName) {
        setCafeBrandName((user as any).businessName);
      }
      setCafeLogo(cfg?.logo && cfg.logo.trim() ? cfg.logo.trim() : null);
    } catch {}
  }, [businessId, user]);

  useEffect(() => {
    void syncBrandFromSettings();
    const unsub = addSettingsChangeListener((cfg) => {
      if (cfg?.restaurantName?.trim()) {
        setCafeBrandName(cfg.restaurantName.trim());
      }
      if (cfg?.logo !== undefined) {
        setCafeLogo(cfg.logo && cfg.logo.trim() ? cfg.logo.trim() : null);
      }
    });
    return unsub;
  }, [syncBrandFromSettings]);

  useEffect(() => {
    if (isOpen) {
      void syncBrandFromSettings();
    }
  }, [isOpen, syncBrandFromSettings]);

  useRealTimeSync(
    ['SETTINGS_UPDATED'],
    () => {
      void syncBrandFromSettings();
    },
    [syncBrandFromSettings]
  );

  const [visible, setVisible] = useState(false);
  const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;

  // Track active item
  const [activeItemId, setActiveItemId] = useState<string>('pos');

  useEffect(() => {
    const route = getCurrentRouteName();
    if (route) {
      if (route === 'POS') setActiveItemId('pos');
      else if (route === 'Dashboard') setActiveItemId('dashboard');
      else if (route === 'OwnerDashboard') setActiveItemId('owner');
      else if (route === 'BranchManagement') setActiveItemId('branches');
      else if (route === 'Tables') setActiveItemId('tables');
      else if (route === 'Kitchen') setActiveItemId('kitchen');
      else if (route === 'Payments') setActiveItemId('payments');
      else if (route === 'MenuManagement') setActiveItemId('menu');
      else if (route === 'Reports') setActiveItemId('reports');
      else if (route === 'Purchases' || route === 'Kitchen') setActiveItemId('kitchen');
      else if (route === 'Settings') setActiveItemId('settings');
      else if (route === 'Support') setActiveItemId('support');
    }
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setVisible(true);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 140,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 140,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -DRAWER_WIDTH,
          duration: 110,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 110,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }
  }, [isOpen]);

  const handleNavigate = (item: NavItem) => {
    setActiveItemId(item.id);
    closeDrawer();
    if (item.action) {
      item.action();
    } else if (item.isTab && item.target) {
      navigate('MainTabs', { screen: item.target });
    } else if (item.target) {
      navigate(item.target);
    }
  };

  const handleNavigateToAdmin = () => {
    setActiveItemId('owner');
    closeDrawer();
    navigate('OwnerDashboard');
  };

  const handleLogout = () => {
    closeDrawer();
    setTimeout(() => {
      Alert.alert(tr('Sign Out'), tr('Are you sure you want to sign out?'), [
        { text: tr('Cancel'), style: 'cancel' },
        {
          text: tr('Sign Out'),
          style: 'destructive',
          onPress: async () => {
            await logout();
          },
        },
      ]);
    }, 250);
  };

  const NAV_ITEMS: NavItem[] = useMemo(
    () => [
      {
        id: 'dashboard',
        label: tr('Dashboard'),
        icon: 'grid',
        target: 'Dashboard',
        isTab: true,
      },
      {
        id: 'pos',
        label: tr('Live POS'),
        icon: 'shopping-bag',
        target: 'POS',
        isTab: true,
      },
      {
        id: 'tables',
        label: tr('Tables'),
        icon: 'layout',
        target: 'Tables',
        isTab: true,
      },
      {
        id: 'payments',
        label: tr('Payments'),
        icon: 'credit-card',
        target: 'Payments',
        isTab: true,
      },
      {
        id: 'kitchen',
        label: tr('Kitchen / KOT'),
        icon: 'zap',
        target: 'Kitchen',
        isTab: true,
      },
      {
        id: 'menu',
        label: tr('Menu & Pricing'),
        icon: 'coffee',
        target: 'MenuManagement',
        isTab: true,
      },
      {
        id: 'reports',
        label: tr('Reports & Analytics'),
        icon: 'bar-chart-2',
        target: 'Reports',
        isTab: true,
      },
      {
        id: 'settings',
        label: tr('Settings'),
        icon: 'settings',
        target: 'Settings',
        isTab: true,
      },
      {
        id: 'support',
        label: tr('Support & Complaints'),
        icon: 'life-buoy',
        target: 'Support',
      },
    ],
    [language, tr]
  );

  if (!visible && !isOpen) {
    return null;
  }

  const topInset = Math.max(insets.top, Platform.OS === 'android' ? 28 : 20);
  const bottomInset = Math.max(insets.bottom, 16);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isOpen ? 'auto' : 'none'}>
      {/* Dimmed Backdrop */}
      <Animated.View
        style={[
          styles.backdrop,
          {
            opacity: backdropAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0, 0.65],
            }),
          },
        ]}
      >
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={closeDrawer}
        />
      </Animated.View>

      {/* Deep Espresso Drawer Panel */}
      <Animated.View
        style={[
          styles.drawerContainer,
          {
            width: DRAWER_WIDTH,
            transform: [{ translateX: slideAnim }],
            paddingTop: topInset + 6,
          },
        ]}
      >
        {/* Workspace Brand Header */}
        <View style={styles.header}>
          <View style={[styles.brandRow, { flex: 1, minWidth: 0 }]}>
            <View style={[styles.logoBadge, { overflow: 'hidden' }]}>
              {cafeLogo ? (
                <Image source={{ uri: cafeLogo }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
              ) : (
                <Feather name="coffee" size={17} color="#FFFFFF" />
              )}
            </View>
            <View style={[styles.brandTextWrap, { flex: 1, minWidth: 0 }]}>
              <Text style={styles.brandTitle} numberOfLines={1}>
                {cafeBrandName}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              onPress={openNotifDrawer}
              style={styles.notifBellBtn}
              activeOpacity={0.7}
              accessibilityLabel="Notifications"
            >
              <Feather name="bell" size={17} color={THEME.textPrimary} />
              {notifBadgeCount > 0 && (
                <View style={styles.notifBadge}>
                  <Text style={styles.notifBadgeText}>
                    {notifBadgeCount > 99 ? '99+' : notifBadgeCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity onPress={closeDrawer} style={styles.closeBtn} activeOpacity={0.7}>
              <Feather name="x" size={18} color={THEME.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Scrollable Area: Top Nav Items + Bottom Footer Pinning */}
        <ScrollView
          style={styles.scrollList}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: bottomInset + 12 },
          ]}
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
        >
          {/* Top Section: Nav Items */}
          <View style={styles.topSection}>
            {/* Prominent Owner Admin Panel Button (Restricted to Central Owner Only) */}
            {isOwner && (
              <View style={styles.adminBannerWrap}>
                <TouchableOpacity
                  onPress={handleNavigateToAdmin}
                  activeOpacity={0.85}
                  style={[
                    styles.ownerAdminBtn,
                    activeItemId === 'owner' && styles.ownerAdminBtnActive,
                  ]}
                >
                  <View style={styles.ownerCrownBox}>
                    <Feather name="award" size={17} color="#F59E0B" />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.ownerAdminTitle}>{tr('Owner Admin Panel')}</Text>
                    <Text style={styles.ownerAdminSubtitle}>{tr('Multi-Branch Central')}</Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.navGroup}>
              {NAV_ITEMS.map((item) => {
                const isActive = activeItemId === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => handleNavigate(item)}
                    activeOpacity={0.8}
                    style={[styles.navItem, isActive && styles.navItemActive]}
                  >
                    <View style={styles.navIconBox}>
                      <Feather
                        name={item.icon}
                        size={18}
                        color={isActive ? '#FFFFFF' : THEME.textSecondary}
                      />
                    </View>
                    <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Bottom Section: Plan Card -> Sign Out Button */}
          <View style={styles.bottomSection}>
            {/* Bistro POS Pro Plan Card - Strictly for Single User & Main Branch Admin */}
            {canAccessPlans && (
              <View style={[styles.planCard, trial.isExpiringSoon && { borderColor: '#DC2626', borderWidth: 1.5 }]}>
                <View style={styles.planHeader}>
                  <Feather name={trial.isExpiringSoon ? 'alert-triangle' : 'award'} size={16} color={trial.isExpiringSoon ? '#EF4444' : THEME.accent} />
                  <Text style={styles.planTitle}>{tr('Bistro POS Pro Plan')}</Text>
                </View>
                <Text style={[styles.planValidity, trial.isExpiringSoon && { color: '#F87171', fontWeight: '700' }]}>
                  {trial.isExpiringSoon
                    ? `⚡ ${tr('28-Day Trial')}: ${trial.daysRemaining} ${tr('Days Left')}`
                    : `${tr('Valid Till')} : 31 Dec 2026`}
                </Text>
                <TouchableOpacity
                  style={styles.planUpgradeBtn}
                  activeOpacity={0.85}
                  onPress={() => {
                    closeDrawer();
                    navigate('PlanUpgrade');
                  }}
                >
                  <Text style={styles.planUpgradeText}>{tr('Upgrade Plan')}</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Tagline matching reference */}
           
            {/* Sign Out Button - Placed at the LAST BOTTOM */}
            <TouchableOpacity onPress={handleLogout} style={styles.signOutBtn} activeOpacity={0.75}>
              <Feather name="log-out" size={16} color="#FF8A80" />
              <Text style={styles.signOutText}>
                {tr('Sign Out')} ({user?.username || 'admin'})
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#000000',
  },
  drawerContainer: {
    flex: 1,
    backgroundColor: THEME.background,
    borderRightWidth: 1,
    borderRightColor: THEME.border,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 4, height: 0 },
        shadowOpacity: 0.35,
        shadowRadius: 16,
      },
      android: {
        elevation: 20,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.borderSubtle,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logoBadge: {
    width: 34,
    height: 34,
    borderRadius: 7,
    backgroundColor: THEME.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: THEME.accent,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  brandTextWrap: {
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: THEME.textPrimary,
    letterSpacing: -0.2,
  },
  notifBellBtn: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: THEME.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: THEME.background,
  },
  notifBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  brandSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: THEME.textSecondary,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollList: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
  },
  topSection: {
    paddingTop: 8,
  },
  adminBannerWrap: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 10,
  },
  ownerAdminBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: '#26170E',
    borderWidth: 1.5,
    borderColor: '#D97706',
    ...Platform.select({
      ios: {
        shadowColor: '#D97706',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.28,
        shadowRadius: 6,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  ownerAdminBtnActive: {
    borderColor: '#F59E0B',
    backgroundColor: '#351F14',
  },
  ownerCrownBox: {
    width: 32,
    height: 32,
    borderRadius: 7,
    backgroundColor: 'rgba(245, 158, 11, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ownerAdminTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FEF3C7',
    letterSpacing: -0.2,
  },
  ownerAdminSubtitle: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#FBBF24',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  navGroup: {
    paddingHorizontal: 12,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 8,
    marginVertical: 2,
  },
  navItemActive: {
    backgroundColor: THEME.accent,
    ...Platform.select({
      ios: {
        shadowColor: THEME.accent,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 6,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  navIconBox: {
    width: 26,
    alignItems: 'flex-start',
    justifyContent: 'center',
    marginRight: 10,
  },
  navLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: THEME.textSecondary,
    letterSpacing: -0.1,
  },
  navLabelActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  bottomSection: {
    paddingTop: 16,
  },
  planCard: {
    marginHorizontal: 12,
    padding: 13,
    borderRadius: 8,
    backgroundColor: THEME.cardBg,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  planHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 4,
  },
  planTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: THEME.cardTitle,
  },
  planValidity: {
    fontSize: 11,
    color: THEME.cardText,
    marginBottom: 10,
    marginTop: 1,
  },
  planUpgradeBtn: {
    width: '100%',
    height: 32,
    borderRadius: 6,
    backgroundColor: THEME.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planUpgradeText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  taglineWrap: {
    paddingTop: 14,
    paddingBottom: 8,
    alignItems: 'center',
  },
  tagline: {
    fontStyle: 'italic',
    fontSize: 13,
    color: THEME.textSecondary,
    letterSpacing: 0.4,
    fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
    opacity: 0.95,
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginTop: 6,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 107, 0.25)',
  },
  signOutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FF8A80',
    letterSpacing: 0.2,
  },
});
