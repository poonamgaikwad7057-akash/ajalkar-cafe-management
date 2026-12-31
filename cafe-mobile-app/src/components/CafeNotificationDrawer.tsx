import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  ScrollView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import { useDrawer } from '../context/DrawerContext';
import { useAuth } from '../context/AuthContext';
import { navigate } from '../navigation/navigationRef';
import { useCafeLanguage } from '../utils/useCafeLanguage';
import { getTrialInfo } from '../utils/trialUtils';
import {
  supportService,
  tableService,
  billService,
  orderService,
  qrOrderService,
} from '../services/cafeApi';
import { useRealTimeSync } from '../services/realTimeSyncService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(315, Math.round(SCREEN_WIDTH * 0.84));

const THEME = {
  bg: '#332218',
  bgHeader: '#2B1B12',
  bgCard: '#3E2B20',
  border: '#4A3427',
  accent: '#C18553',
  textPrimary: '#FFF8F0',
  textSecondary: '#DEC3AA',
  textMuted: '#A68D7E',
  urgent: '#F87171',
  urgentBg: 'rgba(239, 68, 68, 0.16)',
  info: '#60A5FA',
  infoBg: 'rgba(59, 130, 246, 0.16)',
  warning: '#FBBF24',
  warningBg: 'rgba(245, 158, 11, 0.16)',
};

export interface MobileNotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  type: 'urgent' | 'warning' | 'info';
  icon: keyof typeof Feather.glyphMap;
  target: string;
  isTab?: boolean;
}

export const CafeNotificationDrawer: React.FC = () => {
  const { isNotifOpen, closeNotifDrawer, setNotifBadgeCount } = useDrawer();
  const { user, businessId, selectedBranchId } = useAuth();
  const { tr } = useCafeLanguage();
  const insets = useSafeAreaInsets();

  const slideAnim = useRef(new Animated.Value(DRAWER_WIDTH)).current;
  const backdropAnim = useRef(new Animated.Value(0)).current;
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<MobileNotificationItem[]>([]);
  const [readIds, setReadIds] = useState<string[]>([]);

  const readStorageKey = `@cafe_read_notifications_${businessId}`;

  useEffect(() => {
    AsyncStorage.getItem(readStorageKey)
      .then((raw) => {
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) setReadIds(parsed);
        }
      })
      .catch(() => {});
  }, [readStorageKey]);

  const unreadItems = items.filter((it) => !readIds.includes(it.id));

  useEffect(() => {
    setNotifBadgeCount(unreadItems.length);
  }, [unreadItems.length, setNotifBadgeCount]);

  const markAsRead = useCallback(
    async (id: string) => {
      setReadIds((prev) => {
        if (prev.includes(id)) return prev;
        const next = [...prev.slice(-199), id];
        AsyncStorage.setItem(readStorageKey, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [readStorageKey]
  );

  const markAllAsRead = useCallback(async () => {
    const allIds = unreadItems.map((it) => it.id);
    if (allIds.length === 0) return;
    setReadIds((prev) => {
      const merged = Array.from(new Set([...prev, ...allIds])).slice(-200);
      AsyncStorage.setItem(readStorageKey, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, [unreadItems, readStorageKey]);

  const effectiveBranchId = user?.branchId != null ? Number(user.branchId) : selectedBranchId ?? undefined;

  const loadNotifications = useCallback(async (silent = false) => {
    if (!user) return;
    if (!silent) setLoading(true);
    try {
      const [tickets, tables, bills, orders, qrOrders] = await Promise.all([
        supportService.listTickets().catch(() => []),
        tableService.getTables(businessId, undefined, effectiveBranchId).catch(() => []),
        billService.getBills(businessId, undefined, effectiveBranchId).catch(() => []),
        orderService.getOrders(businessId, undefined, undefined, effectiveBranchId).catch(() => []),
        qrOrderService.getPendingQrOrders(businessId, effectiveBranchId).catch(() => []),
      ]);

      const next: MobileNotificationItem[] = [];

      // 1. Trial Alert
      const isBranch =
        String(user?.role || '').toUpperCase().includes('BRANCH') ||
        Boolean((user as any)?.userScope === 'BRANCH');
      const trial = getTrialInfo(businessId);
      if (!isBranch && trial.isExpiringSoon) {
        next.push({
          id: `trial-${trial.daysRemaining}`,
          title: trial.isExpired
            ? tr('Free Trial Expired!')
            : `${tr('Free Trial')}: ${trial.daysRemaining} ${trial.daysRemaining === 1 ? 'Day' : 'Days'} Left`,
          description: tr('Upgrade your plan to keep cafe billing uninterrupted.'),
          time: tr('Plan Alert'),
          type: trial.daysRemaining <= 3 ? 'urgent' : 'warning',
          icon: 'award',
          target: 'PlanUpgrade',
        });
      }

      // 2. Support & Complaint Reply Notifications
      (Array.isArray(tickets) ? tickets : []).forEach((ticket) => {
        const visibleReplies = Array.isArray(ticket.replies)
          ? ticket.replies.filter((r: any) => !r.isInternalNote)
          : [];
        const supportReplies = visibleReplies.filter(
          (r: any) => r.authorUserId == null || Number(r.authorUserId) !== Number(user?.id)
        );
        const latestReply = supportReplies[supportReplies.length - 1];
        const statusUpper = String(ticket.status || '').toUpperCase();
        if (latestReply || statusUpper === 'WAITING_FOR_CUSTOMER' || statusUpper === 'RESOLVED') {
          next.push({
            id: `support-${ticket.id}-${latestReply?.id || statusUpper}`,
            title: `Support Reply • ${ticket.ticketNumber || `#${ticket.id}`}`,
            description: latestReply
              ? `${ticket.subject}: ${latestReply.authorName || 'Support Team'} — ${latestReply.message}`
              : `${ticket.subject} (${statusUpper.replace(/_/g, ' ')})`,
            time: latestReply?.createdAt
              ? new Date(latestReply.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              : 'Support',
            type: statusUpper === 'WAITING_FOR_CUSTOMER' ? 'urgent' : 'info',
            icon: 'message-circle',
            target: 'Support',
          });
        }
      });

      // 3. Pending QR Orders
      (Array.isArray(qrOrders) ? qrOrders : []).forEach((qr: any) => {
        const qty = Array.isArray(qr.items)
          ? qr.items.reduce((s: number, it: any) => s + Number(it.quantity || 1), 0)
          : 0;
        next.push({
          id: `qr-${qr.id}`,
          title: `QR Order • Table ${qr.tableNumber || qr.tableId || ''}`,
          description: `${qty} item${qty === 1 ? '' : 's'} · Ready to Send to KOT`,
          time: 'QR Order',
          type: 'urgent',
          icon: 'smartphone',
          target: 'Kitchen',
          isTab: true,
        });
      });

      // 4. Tables requesting bill
      (Array.isArray(tables) ? tables : [])
        .filter((t) => String(t.status || '').toUpperCase() === 'BILLING')
        .forEach((t) => {
          next.push({
            id: `tbl-bill-${t.id}`,
            title: `Table ${t.tableNumber} Requested Bill`,
            description: `Guests ready to pay${t.currentOrderNumber ? ` • ${t.currentOrderNumber}` : ''}`,
            time: 'Billing',
            type: 'urgent',
            icon: 'credit-card',
            target: 'Payments',
            isTab: true,
          });
        });

      // 5. Pending unpaid bills
      (Array.isArray(bills) ? bills : [])
        .filter((b) => String(b.status || '').toUpperCase() === 'BILL_REQUESTED')
        .slice(0, 3)
        .forEach((b) => {
          next.push({
            id: `bill-req-${b.id}`,
            title: `Pending Bill ₹${Number(b.grandTotal || 0).toFixed(0)}`,
            description: `${b.billNumber || `Bill #${b.id}`} (${b.tableNumber ? `Table ${b.tableNumber}` : 'Takeaway'})`,
            time: 'Unpaid',
            type: 'urgent',
            icon: 'file-text',
            target: 'Payments',
            isTab: true,
          });
        });

      // 6. Kitchen preparing orders
      (Array.isArray(orders) ? orders : [])
        .filter((o) => String(o.status || '').toUpperCase() === 'PREPARING')
        .slice(0, 3)
        .forEach((o) => {
          next.push({
            id: `prep-${o.id}`,
            title: `Order ${o.orderNumber} in Kitchen`,
            description: `${o.tableNumber ? `Table ${o.tableNumber}` : o.orderType} • ${o.items?.length || 0} items preparing`,
            time: 'Kitchen',
            type: 'info',
            icon: 'zap',
            target: 'Kitchen',
            isTab: true,
          });
        });

      setItems(next);
    } catch {
      // keep existing notifications
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user, businessId, effectiveBranchId, setNotifBadgeCount, tr]);

  useEffect(() => {
    if (user) {
      void loadNotifications(true);
    }
  }, [user, loadNotifications]);

  useEffect(() => {
    if (isNotifOpen) {
      void loadNotifications(items.length > 0);
    }
  }, [isNotifOpen, loadNotifications]);

  useRealTimeSync(
    ['ORDER_CREATED', 'ORDER_UPDATED', 'BILL_CREATED', 'BILL_UPDATED', 'KOT_CREATED', 'KOT_UPDATED', 'TABLE_UPDATED', 'PAYMENT_RECORDED', 'SETTINGS_UPDATED'],
    () => {
      void loadNotifications(true);
    },
    [loadNotifications]
  );

  useEffect(() => {
    if (isNotifOpen) {
      setVisible(true);
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 150,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 1,
          duration: 150,
          useNativeDriver: true,
        }),
      ]).start();
    } else if (visible) {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: DRAWER_WIDTH,
          duration: 120,
          useNativeDriver: true,
        }),
        Animated.timing(backdropAnim, {
          toValue: 0,
          duration: 120,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) setVisible(false);
      });
    }
  }, [isNotifOpen]);

  const handlePressItem = (item: MobileNotificationItem) => {
    void markAsRead(item.id);
    closeNotifDrawer();
    if (item.isTab) {
      navigate('MainTabs', { screen: item.target });
    } else {
      navigate(item.target);
    }
  };

  if (!visible && !isNotifOpen) {
    return null;
  }

  const topInset = Math.max(insets.top, Platform.OS === 'android' ? 28 : 20);
  const bottomInset = Math.max(insets.bottom, 16);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={isNotifOpen ? 'auto' : 'none'}>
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
        <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={closeNotifDrawer} />
      </Animated.View>

      {/* Right-Side Notification Drawer */}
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
        {/* Header */}
        <View style={styles.header}>
          <View style={[styles.headerTitleRow, { flex: 1, minWidth: 0, marginRight: 8 }]}>
            <View style={styles.bellBadge}>
              <Feather name="bell" size={16} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.headerTitle} numberOfLines={1}>
                {tr('Notifications')}
              </Text>
              <Text style={styles.headerSub} numberOfLines={1}>
                {unreadItems.length} {unreadItems.length === 1 ? tr('alert') : tr('alerts')}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            {unreadItems.length > 0 && (
              <TouchableOpacity
                onPress={() => void markAllAsRead()}
                style={styles.markAllBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.markAllBtnText}>{tr('Mark all read')}</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity onPress={closeNotifDrawer} style={styles.iconBtn} activeOpacity={0.7}>
              <Feather name="x" size={18} color={THEME.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Notification List */}
        <ScrollView
          style={styles.scrollList}
          contentContainerStyle={{ padding: 12, paddingBottom: bottomInset + 16, gap: 10 }}
          showsVerticalScrollIndicator={false}
        >
          {loading && unreadItems.length === 0 ? (
            <View style={styles.emptyBox}>
              <ActivityIndicator size="small" color={THEME.accent} />
              <Text style={styles.emptyText}>{tr('Loading notifications...')}</Text>
            </View>
          ) : unreadItems.length === 0 ? (
            <View style={styles.emptyBox}>
              <Feather name="check-circle" size={32} color={THEME.textMuted} />
              <Text style={styles.emptyTitle}>{tr('All caught up!')}</Text>
              <Text style={styles.emptyText}>{tr('No active alerts or support replies right now.')}</Text>
            </View>
          ) : (
            unreadItems.map((item) => {
              const badgeColor =
                item.type === 'urgent' ? THEME.urgent : item.type === 'warning' ? THEME.warning : THEME.info;
              const badgeBg =
                item.type === 'urgent' ? THEME.urgentBg : item.type === 'warning' ? THEME.warningBg : THEME.infoBg;
              return (
                <TouchableOpacity
                  key={item.id}
                  onPress={() => handlePressItem(item)}
                  activeOpacity={0.8}
                  style={styles.card}
                >
                  <View style={[styles.cardIconBox, { backgroundColor: badgeBg }]}>
                    <Feather name={item.icon} size={16} color={badgeColor} />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <View style={styles.cardTopRow}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
                      <Text style={[styles.cardTime, { color: badgeColor }]}>{item.time}</Text>
                    </View>
                    <Text style={styles.cardDesc} numberOfLines={3}>
                      {item.description}
                    </Text>
                    <View style={styles.cardFooterRow}>
                      <TouchableOpacity
                        onPress={(e) => {
                          e.stopPropagation();
                          void markAsRead(item.id);
                        }}
                        hitSlop={{ top: 6, bottom: 6, left: 10, right: 6 }}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.markReadLink}>{tr('Mark read')}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                </TouchableOpacity>
              );
            })
          )}
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000000',
    zIndex: 998,
  },
  drawerContainer: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    right: 0,
    backgroundColor: THEME.bg,
    borderLeftWidth: 1,
    borderLeftColor: THEME.border,
    zIndex: 999,
    shadowColor: '#000',
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    backgroundColor: THEME.bgHeader,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bellBadge: {
    width: 34,
    height: 34,
    borderRadius: 9,
    backgroundColor: THEME.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: THEME.textPrimary,
  },
  headerSub: {
    fontSize: 11.5,
    color: THEME.textMuted,
    fontWeight: '600',
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: THEME.bgCard,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: THEME.border,
  },
  scrollList: {
    flex: 1,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 56,
    paddingHorizontal: 20,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: THEME.textPrimary,
    marginTop: 4,
  },
  emptyText: {
    fontSize: 12.5,
    color: THEME.textMuted,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: THEME.bgCard,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: THEME.border,
  },
  cardIconBox: {
    width: 34,
    height: 34,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 3,
  },
  cardTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
  cardTime: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  cardDesc: {
    fontSize: 12,
    color: THEME.textSecondary,
    lineHeight: 17,
  },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 6,
  },
  markReadLink: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.accent,
  },
  markAllBtn: {
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(193, 133, 83, 0.2)',
    borderWidth: 1,
    borderColor: THEME.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  markAllBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: THEME.textPrimary,
  },
});
