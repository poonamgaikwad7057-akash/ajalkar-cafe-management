import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Modal,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  Vibration,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import {
  clearCafeApiCache,
  MobilePendingQrOrder,
  qrOrderService,
  settingsService,
} from '../services/cafeApi';
import { realTimeSyncService, useRealTimeSync } from '../services/realTimeSyncService';
import { thermalPrinterManager } from '../services/thermalPrinterManager';
import { toast } from '../services/cafeToastService';
import { CafeKOT } from '../types';
import { COLORS, RADIUS, SHADOWS } from '../theme/cafeTheme';

export const QrOrderNotificationOverlay: React.FC = () => {
  const { user, businessId, selectedBranchId, branches } = useAuth();
  const { width: winWidth, height: winHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const effectiveBranchId =
    selectedBranchId != null
      ? Number(selectedBranchId)
      : user?.branchId != null
      ? Number(user.branchId)
      : branches?.[0]?.id ?? null;
  const [pendingOrders, setPendingOrders] = useState<MobilePendingQrOrder[]>([]);
  const [expanded, setExpanded] = useState<boolean>(false);
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const seenIdsRef = useRef<Set<number>>(new Set());
  const isInitialFetchRef = useRef<boolean>(true);
  const isFetchingRef = useRef<boolean>(false);

  // Draggable floating badge position (default: bottom-right above tab bar, clear of header)
  const badgeSizeRef = useRef({ width: 54, height: 54 });
  const boundsRef = useRef({
    winWidth,
    winHeight,
    top: insets.top,
    bottom: insets.bottom,
  });
  boundsRef.current = { winWidth, winHeight, top: insets.top, bottom: insets.bottom };
  const initialPos = {
    x: Math.max(12, winWidth - 70),
    y: Math.max(insets.top + 68, winHeight - insets.bottom - 148),
  };
  const posRef = useRef(initialPos);
  const hasMovedRef = useRef(false);
  const pan = useRef(new Animated.ValueXY(initialPos)).current;

  useEffect(() => {
    if (hasMovedRef.current) {
      const clampedX = Math.min(Math.max(8, posRef.current.x), Math.max(8, winWidth - badgeSizeRef.current.width - 8));
      const clampedY = Math.min(Math.max(insets.top + 8, posRef.current.y), Math.max(insets.top + 8, winHeight - insets.bottom - badgeSizeRef.current.height - 12));
      posRef.current = { x: clampedX, y: clampedY };
      pan.setValue(posRef.current);
    } else {
      const next = {
        x: Math.max(12, winWidth - badgeSizeRef.current.width - 14),
        y: Math.max(insets.top + 68, winHeight - insets.bottom - 148),
      };
      posRef.current = next;
      pan.setValue(next);
    }
  }, [winWidth, winHeight, insets.top, insets.bottom, pan]);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, gs) => Math.abs(gs.dx) > 4 || Math.abs(gs.dy) > 4,
      onPanResponderGrant: () => {
        pan.setOffset(posRef.current);
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: (_, gs) => {
        pan.flattenOffset();
        hasMovedRef.current = true;
        const b = boundsRef.current;
        const maxX = Math.max(8, b.winWidth - badgeSizeRef.current.width - 8);
        const minY = b.top + 8;
        const maxY = Math.max(minY, b.winHeight - b.bottom - badgeSizeRef.current.height - 12);
        const clampedX = Math.min(Math.max(8, posRef.current.x + gs.dx), maxX);
        const clampedY = Math.min(Math.max(minY, posRef.current.y + gs.dy), maxY);
        posRef.current = { x: clampedX, y: clampedY };
        Animated.spring(pan, {
          toValue: posRef.current,
          useNativeDriver: false,
          friction: 7,
          tension: 90,
        }).start();
      },
    })
  ).current;

  const fetchPending = useCallback(async () => {
    if (!user || !businessId || isFetchingRef.current) return;
    isFetchingRef.current = true;
    try {
      const list = await qrOrderService.getPendingQrOrders(businessId, effectiveBranchId);
      const newOrders = list.filter((o) => !seenIdsRef.current.has(o.id));
      list.forEach((o) => seenIdsRef.current.add(o.id));

      if (newOrders.length > 0 && !isInitialFetchRef.current) {
        if (Platform.OS !== 'web') {
          Vibration.vibrate([0, 220, 120, 220]);
        }
        const first = newOrders[0];
        toast.info(
          newOrders.length === 1
            ? `New QR Order • Table ${first.tableNumber || first.tableId || ''}`
            : `${newOrders.length} New Table QR Orders received`
        );
        setExpanded(true);
      } else if (isInitialFetchRef.current && list.length > 0) {
        setExpanded(true);
      }

      isInitialFetchRef.current = false;
      setPendingOrders(list);
      if (list.length === 0) {
        setExpanded(false);
      }
    } catch {
      // ignore transient network errors
    } finally {
      isFetchingRef.current = false;
    }
  }, [user, businessId, effectiveBranchId]);

  useEffect(() => {
    if (!user) return;
    isInitialFetchRef.current = true;
    seenIdsRef.current.clear();
    const initialTimer = setTimeout(fetchPending, 800);
    const timer = setInterval(fetchPending, 4000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(timer);
    };
  }, [user, fetchPending]);

  useRealTimeSync(
    ['QR_ORDER_RECEIVED', 'QR_ORDER_UPDATED'],
    () => {
      fetchPending();
    },
    [fetchPending]
  );

  const handleSendToKot = async (qrOrder: MobilePendingQrOrder) => {
    setBusyOrderId(qrOrder.id);
    try {
      const res = await qrOrderService.sendToKot(qrOrder.id);
      setPendingOrders((prev) => prev.filter((o) => o.id !== qrOrder.id));

      clearCafeApiCache(businessId);
      realTimeSyncService.dispatchLocal({
        eventType: 'KOT_CREATED',
        businessId: businessId || 1,
        branchId: qrOrder.branchId ?? effectiveBranchId,
        action: 'CREATE',
        timestamp: Date.now(),
        payload: res?.kot || res,
      });
      realTimeSyncService.dispatchLocal({
        eventType: 'ORDER_CREATED',
        businessId: businessId || 1,
        branchId: qrOrder.branchId ?? effectiveBranchId,
        action: 'CREATE',
        timestamp: Date.now(),
        payload: res?.order || res,
      });
      realTimeSyncService.dispatchLocal({
        eventType: 'TABLE_UPDATED',
        businessId: businessId || 1,
        branchId: qrOrder.branchId ?? effectiveBranchId,
        action: 'UPDATE',
        timestamp: Date.now(),
      });

      toast.saved(`Table ${qrOrder.tableNumber || ''} sent to KOT!`);

      const kotObj = res?.kot || res;
      const orderObj = res?.order;
      const kotPayload: CafeKOT = {
        id: String(kotObj?.id || qrOrder.id),
        businessId: businessId || 1,
        branchId: qrOrder.branchId ?? effectiveBranchId,
        orderId: kotObj?.orderId ?? orderObj?.id,
        orderNumber: kotObj?.orderNumber || orderObj?.orderNumber || qrOrder.qrOrderRef,
        kotNumber: kotObj?.kotNumber || kotObj?.orderNumber || qrOrder.qrOrderRef,
        tableId: kotObj?.tableId ?? qrOrder.tableId,
        tableNumber: kotObj?.tableNumber || qrOrder.tableNumber,
        orderType: 'DINE_IN',
        status: 'PENDING',
        items: (kotObj?.items || qrOrder.items || []).map((it: any) => ({
          menuItemId: it.menuItemId || 0,
          itemName: it.itemName,
          quantity: it.quantity || 1,
          specialInstructions: it.specialInstructions || it.notes,
          notes: it.notes,
          variant: it.variant,
        })),
        createdAt: kotObj?.createdAt || new Date().toISOString(),
      };

      settingsService
        .getSettings(businessId || 1)
        .then(async (settings) => {
          await thermalPrinterManager.init();
          const printRes = await thermalPrinterManager.printKot(kotPayload, settings);
          if (printRes?.success) {
            toast.saved(`KOT printed on ${printRes.printerName || 'printer'}`);
          }
        })
        .catch((err) => {
          console.warn('[QrOrderNotificationOverlay] KOT auto-print skipped/failed:', err);
        });
    } catch (e: any) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to send order to KOT');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleDismiss = async (qrOrder: MobilePendingQrOrder) => {
    setBusyOrderId(qrOrder.id);
    try {
      await qrOrderService.rejectQrOrder(qrOrder.id);
      setPendingOrders((prev) => prev.filter((o) => o.id !== qrOrder.id));
      toast.info(`Dismissed QR order for Table ${qrOrder.tableNumber || ''}`);
    } catch (e: any) {
      toast.error(e?.message || 'Could not dismiss order');
    } finally {
      setBusyOrderId(null);
    }
  };

  if (!user || pendingOrders.length === 0) {
    return null;
  }

  return (
    <>
      {!expanded && (
        <Animated.View
          {...panResponder.panHandlers}
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
              badgeSizeRef.current = { width, height };
            }
          }}
          style={[
            styles.floatingBadgeWrap,
            { transform: pan.getTranslateTransform() },
          ]}
        >
          <TouchableOpacity
            style={[styles.floatingBadgeBtn, SHADOWS.card]}
            activeOpacity={0.85}
            onPress={() => setExpanded(true)}
          >
            <Feather name="bell" size={22} color="#FFFFFF" />
            <View style={styles.countBadge}>
              <Text style={styles.countBadgeText}>{pendingOrders.length}</Text>
            </View>
          </TouchableOpacity>
        </Animated.View>
      )}

      <Modal
        visible={expanded}
        transparent
        animationType="slide"
        onRequestClose={() => setExpanded(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.sheetCard, SHADOWS.card, { paddingBottom: Math.max(insets.bottom, 14) }]}>
            <View style={styles.sheetHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.bellIconBox}>
                  <Feather name="bell" size={18} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.sheetTitle}>
                    Incoming Table QR {pendingOrders.length === 1 ? 'Order' : 'Orders'} ({pendingOrders.length})
                  </Text>
                  <Text style={styles.sheetSub}>Review customer items and tap Send to KOT</Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setExpanded(false)}
                style={styles.minimizeBtn}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Feather name="x" size={18} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ padding: 14, gap: 12 }}>
              {pendingOrders.map((order) => {
                const isBusy = busyOrderId === order.id;
                return (
                  <View key={order.id} style={styles.orderCard}>
                    <View style={styles.orderTopRow}>
                      <View style={styles.tablePill}>
                        <Text style={styles.tablePillText}>
                          Table {order.tableNumber || order.tableId}
                        </Text>
                      </View>
                      <Text style={styles.orderRefText}>{order.qrOrderRef}</Text>
                    </View>

                    {order.customerName ? (
                      <Text style={styles.customerNameText}>Customer: {order.customerName}</Text>
                    ) : null}

                    <View style={styles.itemsBox}>
                      {(order.items || []).map((item, idx) => (
                        <View key={`${order.id}-${idx}`} style={styles.itemRow}>
                          <Text style={styles.itemQty}>{item.quantity}x</Text>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.itemName}>{item.itemName}</Text>
                            {item.variant ? (
                              <Text style={styles.itemMeta}>Size/Option: {item.variant}</Text>
                            ) : null}
                            {item.notes ? (
                              <Text style={styles.itemMeta}>Note: {item.notes}</Text>
                            ) : null}
                          </View>
                        </View>
                      ))}
                    </View>

                    {order.notes ? (
                      <Text style={styles.orderNotes}>Kitchen Note: {order.notes}</Text>
                    ) : null}

                    <View style={styles.actionRow}>
                      <TouchableOpacity
                        style={[styles.dismissBtn, isBusy && { opacity: 0.6 }]}
                        disabled={isBusy}
                        onPress={() => handleDismiss(order)}
                      >
                        <Text style={styles.dismissBtnText}>Dismiss</Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.sendKotBtn, isBusy && { opacity: 0.7 }]}
                        disabled={isBusy}
                        onPress={() => handleSendToKot(order)}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <>
                            <Feather name="send" size={14} color="#FFFFFF" />
                            <Text style={styles.sendKotBtnText}>Send to KOT &amp; Print</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  floatingBadgeWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9999,
    elevation: 12,
  },
  floatingBadgeBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#B45309',
    borderWidth: 2,
    borderColor: '#FEF3C7',
  },
  countBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  countBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '84%',
    paddingBottom: Platform.OS === 'ios' ? 24 : 14,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: '#FFFBEB',
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
  },
  bellIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#78350F',
  },
  sheetSub: {
    fontSize: 11,
    fontWeight: '600',
    color: '#B45309',
    marginTop: 1,
  },
  minimizeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    padding: 12,
    gap: 8,
  },
  orderTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tablePill: {
    backgroundColor: '#8B4513',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
  },
  tablePillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  orderRefText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  customerNameText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  itemsBox: {
    backgroundColor: COLORS.subtle,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  itemQty: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primary,
    minWidth: 26,
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  itemMeta: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  orderNotes: {
    fontSize: 12,
    fontWeight: '600',
    color: '#92400E',
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  dismissBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  sendKotBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendKotBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
