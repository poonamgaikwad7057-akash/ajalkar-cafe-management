import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Bell, ChefHat, X, Clock, User, UtensilsCrossed, CheckCircle2 } from 'lucide-react';
import api from '../../services/api';
import { cafeService } from '../../services/cafeService';
import { useRealTimeSync } from '../../services/realTimeSyncService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useTenant } from '../../hooks/useTenant';
import { autoPrintKotSlip } from '../../utils/kotAutoPrint';

export interface PendingQrOrder {
  id: number;
  qrOrderRef: string;
  businessId: number;
  branchId?: number;
  branchName?: string;
  tableId?: number;
  tableNumber?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  items: Array<{
    menuItemId: number;
    itemName: string;
    quantity: number;
    unitPrice: number;
    totalPrice: number;
    variant?: string;
    notes?: string;
  }>;
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: string;
  createdAt?: string;
}

function playQrAlertSound() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [659.25, 880, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const start = ctx.currentTime + idx * 0.09;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.14);
    });
  } catch {
    // non-blocking
  }
}

export const QrOrderNotificationCenter: React.FC = () => {
  const { isAuthenticated, user, selectedBranchId } = useAuth();
  const businessId = useTenant();
  const { showToast } = useToast();

  const effectiveBranchId = selectedBranchId != null ? Number(selectedBranchId) : user?.branchId != null ? Number(user.branchId) : undefined;

  const [pendingOrders, setPendingOrders] = useState<PendingQrOrder[]>([]);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('qr_notif_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const updateCollapsed = useCallback((val: boolean) => {
    setCollapsed(val);
    try {
      sessionStorage.setItem('qr_notif_collapsed', val ? 'true' : 'false');
    } catch {
      // ignore storage errors
    }
  }, []);
  const seenIdsRef = useRef<Set<number>>(new Set());

  const loadPending = useCallback(async (announceNew = false) => {
    if (!isAuthenticated || user?.userScope === 'PLATFORM') return;
    try {
      const res = await api.get('/cafe/qr-orders/pending', {
        params: {
          businessId,
          branchId: effectiveBranchId,
        },
      });
      const list: PendingQrOrder[] = res.data?.data || [];
      if (announceNew) {
        const newlyArrived = list.filter((o) => !seenIdsRef.current.has(o.id));
        if (newlyArrived.length > 0) {
          playQrAlertSound();
          updateCollapsed(false);
          const first = newlyArrived[0];
          showToast(
            'info',
            `New QR Order from Table ${first.tableNumber || 'Guest'} (${first.items?.length || 0} items)`
          );
        }
      }
      list.forEach((o) => seenIdsRef.current.add(o.id));
      setPendingOrders(list);
    } catch {
      // silent if offline/unmounted
    }
  }, [isAuthenticated, user?.userScope, businessId, effectiveBranchId, showToast]);

  useEffect(() => {
    void loadPending(false);
  }, [loadPending]);

  useEffect(() => {
    const handleOpenFromNavbar = (ev: Event) => {
      const detail = (ev as CustomEvent<{ orderId?: number }>).detail;
      updateCollapsed(false);
      if (detail?.orderId) {
        setPendingOrders((prev) => {
          const target = prev.find((p) => p.id === detail.orderId);
          if (!target) return prev;
          return [target, ...prev.filter((p) => p.id !== detail.orderId)];
        });
      }
      void loadPending(false);
    };
    window.addEventListener('open_qr_notification_center', handleOpenFromNavbar);
    return () => window.removeEventListener('open_qr_notification_center', handleOpenFromNavbar);
  }, [loadPending]);

  useRealTimeSync(
    ['QR_ORDER_RECEIVED', 'QR_ORDER_UPDATED'],
    (event) => {
      if (event.eventType === 'QR_ORDER_RECEIVED' && event.payload) {
        const incoming = event.payload as PendingQrOrder;
        if (effectiveBranchId && incoming.branchId && Number(incoming.branchId) !== Number(effectiveBranchId)) {
          return;
        }
        if (!seenIdsRef.current.has(incoming.id)) {
          seenIdsRef.current.add(incoming.id);
          playQrAlertSound();
          updateCollapsed(false);
          showToast(
            'info',
            `New QR Order from Table ${incoming.tableNumber || 'Guest'} (${incoming.items?.length || 0} items)`
          );
        }
        setPendingOrders((prev) => {
          if (prev.some((p) => p.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
      } else if (event.eventType === 'QR_ORDER_UPDATED' && event.payload) {
        const updated = event.payload as PendingQrOrder;
        setPendingOrders((prev) => prev.filter((p) => p.id !== updated.id));
      } else {
        void loadPending(true);
      }
    },
    [effectiveBranchId, loadPending, showToast]
  );

  const handleSendToKot = async (order: PendingQrOrder) => {
    if (processingId !== null) return;
    setProcessingId(order.id);
    try {
      const res = await api.post(`/cafe/qr-orders/${order.id}/send-to-kot`);
      const kotData = res.data?.data;
      setPendingOrders((prev) => prev.filter((p) => p.id !== order.id));
      cafeService.clearCache();
      window.dispatchEvent(new Event('cafe_data_updated'));

      const kotNumber = kotData?.kot?.kotNumber || kotData?.order?.orderNumber || '';
      showToast('success', `QR Order ${order.qrOrderRef} sent to KOT ${kotNumber} (Table ${order.tableNumber || ''})`);

      if (kotData?.kot) {
        const settings = await cafeService.getSettings(true).catch(() => null);
        if (settings?.kotSoundAlert !== false) {
          playQrAlertSound();
        }
        await autoPrintKotSlip(kotData.kot, settings, showToast);
      }
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to send QR order to KOT');
      await loadPending(false);
    } finally {
      setProcessingId(null);
    }
  };

  const handleReject = async (order: PendingQrOrder) => {
    if (processingId !== null) return;
    setProcessingId(order.id);
    try {
      await api.post(`/cafe/qr-orders/${order.id}/reject`);
      setPendingOrders((prev) => prev.filter((p) => p.id !== order.id));
      showToast('info', `Dismissed QR Order ${order.qrOrderRef}`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to dismiss QR order');
    } finally {
      setProcessingId(null);
    }
  };

  if (!isAuthenticated || user?.userScope === 'PLATFORM' || pendingOrders.length === 0) {
    return null;
  }

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        right: '20px',
        bottom: '20px',
        zIndex: 1200,
        width: collapsed ? 'auto' : '380px',
        maxWidth: 'calc(100vw - 32px)',
        fontFamily: 'Inter, system-ui, sans-serif',
      }}
    >
      {collapsed ? (
        <button
          type="button"
          onClick={() => updateCollapsed(false)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            backgroundColor: '#934B2D',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '999px',
            padding: '12px 18px',
            fontWeight: 800,
            fontSize: '0.88rem',
            boxShadow: '0 10px 25px rgba(147, 75, 45, 0.35)',
            cursor: 'pointer',
          }}
        >
          <Bell size={18} />
          <span>{pendingOrders.length} New QR Order{pendingOrders.length > 1 ? 's' : ''}</span>
        </button>
      ) : (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            border: '2px solid #D97706',
            boxShadow: '0 18px 40px rgba(15, 23, 42, 0.22)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #934B2D 0%, #B45309 100%)',
              color: '#FFFFFF',
              padding: '12px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Bell size={18} />
              <div>
                <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>
                  Incoming Table QR Orders ({pendingOrders.length})
                </div>
                <div style={{ fontSize: '0.72rem', opacity: 0.9 }}>
                  Review and click Send to KOT
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => updateCollapsed(true)}
              style={{
                background: 'rgba(255,255,255,0.2)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                padding: '4px 8px',
                cursor: 'pointer',
                fontSize: '0.74rem',
                fontWeight: 700,
              }}
            >
              Minimize
            </button>
          </div>

          <div style={{ maxHeight: '380px', overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {pendingOrders.map((order) => (
              <div
                key={order.id}
                style={{
                  border: '1px solid #EEDFCF',
                  borderRadius: '12px',
                  padding: '12px',
                  backgroundColor: '#FFFDF9',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span
                      style={{
                        backgroundColor: '#934B2D',
                        color: '#FFFFFF',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                      }}
                    >
                      Table {order.tableNumber || 'Guest'}
                    </span>
                    <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 600 }}>
                      {order.qrOrderRef}
                    </span>
                  </div>
                  <span style={{ fontSize: '0.72rem', color: '#94A3B8', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <Clock size={12} />
                    {order.createdAt ? new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now'}
                  </span>
                </div>

                {(order.customerName || order.customerPhone) && (
                  <div style={{ fontSize: '0.76rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px' }}>
                    <User size={12} />
                    <span>{order.customerName}{order.customerPhone ? ` · ${order.customerPhone}` : ''}</span>
                  </div>
                )}

                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginBottom: '8px', padding: '8px', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #F1E8DD' }}>
                  {(order.items || []).map((it, idx) => (
                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: '#1E293B' }}>
                      <div style={{ fontWeight: 600 }}>
                        <UtensilsCrossed size={11} style={{ marginRight: '5px', color: '#934B2D', display: 'inline' }} />
                        {it.quantity} × {it.itemName}
                        {it.variant ? <span style={{ color: '#64748B', fontWeight: 400 }}> ({it.variant})</span> : null}
                      </div>
                      <div style={{ fontWeight: 700 }}>₹{Number(it.totalPrice || 0).toFixed(0)}</div>
                    </div>
                  ))}
                  {order.notes && (
                    <div style={{ fontSize: '0.74rem', color: '#B45309', marginTop: '4px', fontStyle: 'italic' }}>
                      Note: {order.notes}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    disabled={processingId === order.id}
                    onClick={() => handleSendToKot(order)}
                    style={{
                      flex: 1,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      backgroundColor: '#059669',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '9px 12px',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      cursor: processingId === order.id ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {processingId === order.id ? (
                      <span>Sending...</span>
                    ) : (
                      <>
                        <ChefHat size={15} />
                        <span>Send to KOT</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={processingId === order.id}
                    onClick={() => handleReject(order)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: '#FEE2E2',
                      color: '#B91C1C',
                      border: '1px solid #FECACA',
                      borderRadius: '8px',
                      padding: '9px 10px',
                      cursor: 'pointer',
                    }}
                    title="Dismiss QR order"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
