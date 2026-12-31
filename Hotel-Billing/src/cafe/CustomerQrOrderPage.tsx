import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import axios from 'axios';
import {
  Search,
  Plus,
  Minus,
  CheckCircle2,
  Coffee,
  UtensilsCrossed,
  SlidersHorizontal,
  ArrowRight,
  X,
  AlertCircle,
} from 'lucide-react';
import { CafeMenuItem } from '../types';
import { CafeMenuItemThumb } from './components';
import { ItemCustomizationModal } from './ItemCustomizationModal';
import { getItemCustomizations, SelectedCustomization } from './customizationConfig';

interface PublicTable {
  id: number;
  tableNumber: string;
  seatingCapacity?: number;
  section?: string;
  status?: string;
}

interface PublicContext {
  businessId: number;
  branchId?: number;
  branchName?: string;
  cafeName: string;
  logo?: string;
  currency?: string;
  selectedTable?: PublicTable | null;
  tables: PublicTable[];
  menuItems: CafeMenuItem[];
}

interface CartLine {
  key: string;
  item: CafeMenuItem;
  quantity: number;
  unitPrice: number;
  customizations?: SelectedCustomization[];
  notes?: string;
}

const getCurrencySymbol = (_currencyStr?: string): string => {
  return '₹';
};

export const CustomerQrOrderPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const qBusinessId = searchParams.get('businessId');
  const qBranchId = searchParams.get('branchId');
  const qTableId = searchParams.get('tableId');
  const qTable = searchParams.get('table');

  const [context, setContext] = useState<PublicContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedTableId, setSelectedTableId] = useState<number | ''>('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customizingItem, setCustomizingItem] = useState<CafeMenuItem | null>(null);
  const [isTablePickerOpen, setIsTablePickerOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const cacheKey = `ajalkar_qr_menu_ctx_${qBusinessId || '1'}_${qBranchId || 'all'}`;
    let hydratedFromCache = false;

    try {
      const cachedRaw = localStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cachedData: PublicContext = JSON.parse(cachedRaw);
        if (cachedData && Array.isArray(cachedData.menuItems)) {
          setContext(cachedData);
          if (qTableId) {
            const matched = cachedData.tables?.find((t) => String(t.id) === String(qTableId));
            if (matched) setSelectedTableId(matched.id);
          }
          setLoading(false);
          hydratedFromCache = true;
        }
      }
    } catch {
      // ignore invalid cache
    }

    const loadMenu = async () => {
      if (!hydratedFromCache) setLoading(true);
      setError(null);
      try {
        const res = await axios.get('/api/public/qr/menu-context', {
          params: {
            businessId: qBusinessId || undefined,
            branchId: qBranchId || undefined,
            tableId: qTableId || undefined,
            table: qTable || undefined,
          },
        });
        const data: PublicContext = res.data?.data;
        if (!active) return;
        setContext(data);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(data));
        } catch {
          // ignore storage quota exceeded
        }
        if (data?.selectedTable?.id) {
          setSelectedTableId(data.selectedTable.id);
        } else if (!hydratedFromCache) {
          setSelectedTableId('');
        }
      } catch (err: any) {
        if (!active || hydratedFromCache) return;
        setError(err?.response?.data?.message || err?.message || 'Unable to load cafe menu. Please ask staff for assistance.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadMenu();
    return () => {
      active = false;
    };
  }, [qBusinessId, qBranchId, qTableId, qTable]);

  const currencySymbol = getCurrencySymbol(context?.currency);

  const selectedTable = useMemo(() => {
    if (!context?.tables) return context?.selectedTable || null;
    return context.tables.find((t) => t.id === selectedTableId) || context.selectedTable || null;
  }, [context, selectedTableId]);

  const categories = useMemo(() => {
    const items = context?.menuItems || [];
    return ['ALL', ...Array.from(new Set(items.map((i) => i.categoryName || 'Menu'))).sort()];
  }, [context]);

  const filteredItems = useMemo(() => {
    const items = context?.menuItems || [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategory !== 'ALL' && (item.categoryName || 'Menu') !== selectedCategory) return false;
      if (q && !item.itemName.toLowerCase().includes(q) && !(item.description || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [context, selectedCategory, searchQuery]);

  const getItemQty = (itemId: number) => {
    return cart.filter((c) => c.item.id === itemId).reduce((sum, c) => sum + c.quantity, 0);
  };

  const handleAddSimple = (item: CafeMenuItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.item.id === item.id && !c.customizations?.length);
      if (existing) {
        return prev.map((c) => (c.key === existing.key ? { ...c, quantity: c.quantity + 1 } : c));
      }
      return [
        ...prev,
        {
          key: `item-${item.id}`,
          item,
          quantity: 1,
          unitPrice: Number(item.price || 0),
        },
      ];
    });
  };

  const handleDecrementSimple = (item: CafeMenuItem) => {
    setCart((prev) => {
      let idx = -1;
      for (let i = prev.length - 1; i >= 0; i--) {
        if (prev[i].item.id === item.id) {
          idx = i;
          break;
        }
      }
      if (idx < 0) return prev;
      const target = prev[idx];
      if (target.quantity <= 1) {
        return prev.filter((_, i) => i !== idx);
      }
      return prev.map((c, i) => (i === idx ? { ...c, quantity: c.quantity - 1 } : c));
    });
  };

  const handleAddCustomized = (data: {
    item: CafeMenuItem;
    quantity: number;
    unitPriceWithCustomizations: number;
    customizations: SelectedCustomization[];
    notes?: string;
  }) => {
    const custKey = data.customizations.map((c) => c.optionId).sort().join(',');
    const key = `item-${data.item.id}-${custKey}-${data.notes || ''}`;
    setCart((prev) => {
      const existing = prev.find((c) => c.key === key);
      if (existing) {
        return prev.map((c) => (c.key === key ? { ...c, quantity: c.quantity + data.quantity } : c));
      }
      return [
        ...prev,
        {
          key,
          item: data.item,
          quantity: data.quantity,
          unitPrice: data.unitPriceWithCustomizations,
          customizations: data.customizations,
          notes: data.notes,
        },
      ];
    });
    setCustomizingItem(null);
  };

  const updateCartLineQty = (key: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.key === key ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const totalItems = useMemo(() => cart.reduce((s, c) => s + c.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((s, c) => s + c.unitPrice * c.quantity, 0), [cart]);

  const handleConfirmOrder = async () => {
    if (!context || cart.length === 0 || submitting) return;
    if (!selectedTable && context.tables.length > 0) {
      setError('Please select your table first.');
      setIsReviewOpen(false);
      setIsTablePickerOpen(true);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await axios.post('/api/public/qr/orders', {
        businessId: context.businessId,
        branchId: context.branchId,
        tableId: selectedTable?.id || undefined,
        tableNumber: selectedTable?.tableNumber || qTable || undefined,
        customerName: customerName.trim() || undefined,
        customerPhone: customerPhone.trim() || undefined,
        notes: orderNotes.trim() || undefined,
        items: cart.map((c) => {
          const variantText = c.customizations?.length
            ? c.customizations.map((x) => x.optionName).join(' · ')
            : undefined;
          return {
            menuItemId: c.item.id,
            quantity: c.quantity,
            unitPrice: c.unitPrice,
            variant: variantText,
            notes: c.notes || undefined,
          };
        }),
      });
      const created = res.data?.data;
      setConfirmedRef(created?.qrOrderRef || 'CONFIRMED');
      setCart([]);
      setOrderNotes('');
      setIsReviewOpen(false);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Could not confirm order. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#FFFBF7', color: '#332218', fontFamily: 'Inter, system-ui, sans-serif', padding: '24px' }}>
        <Coffee size={36} color="#934B2D" />
        <p style={{ marginTop: '12px', fontWeight: 600 }}>Loading menu...</p>
      </div>
    );
  }

  if (error && !context) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#FFFBF7', color: '#332218', fontFamily: 'Inter, system-ui, sans-serif', padding: '24px', textAlign: 'center' }}>
        <AlertCircle size={40} color="#DC2626" />
        <h2 style={{ marginTop: '12px', fontSize: '1.2rem', fontWeight: 800 }}>Menu Unavailable</h2>
        <p style={{ color: '#7B6252', maxWidth: '340px' }}>{error}</p>
      </div>
    );
  }

  const handleConfirmPopupOk = () => {
    setConfirmedRef(null);
    try {
      const rnWebView = (window as any).ReactNativeWebView;
      if (rnWebView && typeof rnWebView.postMessage === 'function') {
        rnWebView.postMessage(JSON.stringify({ type: 'QR_ORDER_CONFIRMED' }));
      }
    } catch {
      // ignore
    }
    try {
      window.close();
    } catch {
      // ignore
    }
    try {
      if (window.history.length > 1) {
        window.history.back();
      }
    } catch {
      // ignore
    }
  };

  return (
    <div style={{ minHeight: '100dvh', background: '#FFFBF7', paddingBottom: totalItems > 0 ? 'calc(96px + env(safe-area-inset-bottom, 0px))' : '28px', fontFamily: 'Inter, system-ui, sans-serif' }}>
      {confirmedRef && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-order-thankyou-title"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 120,
            backgroundColor: 'rgba(26, 16, 11, 0.58)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '380px',
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              border: '1px solid #EEDFCF',
              padding: '28px 22px 22px',
              textAlign: 'center',
              boxShadow: '0 18px 40px rgba(26, 16, 11, 0.25)',
            }}
          >
            <div
              style={{
                width: '62px',
                height: '62px',
                borderRadius: '999px',
                backgroundColor: '#ECFDF5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px',
              }}
            >
              <CheckCircle2 size={36} color="#059669" />
            </div>
            <h2
              id="qr-order-thankyou-title"
              style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 800, color: '#332218' }}
            >
              Thank You for Your Order!
            </h2>
            <p style={{ margin: '0 0 14px', fontSize: '0.88rem', color: '#5C4738', lineHeight: 1.5 }}>
              Your order{selectedTable?.tableNumber || qTable ? ` for Table ${selectedTable?.tableNumber || qTable}` : ''} has been sent to <strong>{context?.cafeName || 'the cafe'}</strong>.
            </p>
            <div
              style={{
                backgroundColor: '#FAF0E6',
                borderRadius: '10px',
                padding: '9px 12px',
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#934B2D',
                marginBottom: '18px',
              }}
            >
              Order Reference: {confirmedRef}
            </div>
            <button
              type="button"
              onClick={handleConfirmPopupOk}
              style={{
                width: '100%',
                padding: '12px 18px',
                borderRadius: '12px',
                border: 'none',
                backgroundColor: '#2B1810',
                color: '#FFFFFF',
                fontSize: '0.95rem',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              OK
            </button>
          </div>
        </div>
      )}
      <style>{`
        html, body, .qr-hide-scroll, .qr-cat-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        html::-webkit-scrollbar, body::-webkit-scrollbar, .qr-hide-scroll::-webkit-scrollbar, .qr-cat-scroll::-webkit-scrollbar {
          display: none;
          width: 0;
          height: 0;
        }
      `}</style>
      {/* Cafe Header (Logo + Full Name + Compact Table Icon Button) */}
      <header style={{ position: 'sticky', top: 0, zIndex: 40, backgroundColor: '#FFFFFF', borderBottom: '1px solid #EEDFCF', padding: '10px 14px', boxShadow: '0 2px 10px rgba(51,34,24,0.05)' }}>
        <div style={{ maxWidth: '720px', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
            {context?.logo ? (
              <img
                src={context.logo}
                alt={context.cafeName}
                style={{ width: '42px', height: '42px', borderRadius: '11px', objectFit: 'cover', border: '1px solid #EEDFCF', flexShrink: 0 }}
              />
            ) : (
              <div style={{ width: '42px', height: '42px', borderRadius: '11px', backgroundColor: '#FAF0E6', display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #EEDFCF', flexShrink: 0 }}>
                <Coffee size={20} color="#934B2D" />
              </div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <h1 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#332218', lineHeight: 1.2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {context?.cafeName || 'Cafe & Bistro'}
              </h1>
              {context?.branchName && (
                <div style={{ fontSize: '0.72rem', color: '#8C6D58', fontWeight: 600, marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {context.branchName}
                </div>
              )}
            </div>
          </div>

          {/* Compact Icon-Based Table Selector */}
          {context?.tables && context.tables.length > 0 ? (
            <button
              type="button"
              onClick={() => setIsTablePickerOpen(true)}
              aria-label="Select Table"
              title="Select Table"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: selectedTable ? '8px 12px' : '9px 11px',
                borderRadius: '12px',
                border: selectedTable ? '1.5px solid #934B2D' : '2px solid #D97706',
                backgroundColor: selectedTable ? '#FAF0E6' : '#FEF3C7',
                color: selectedTable ? '#934B2D' : '#92400E',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <UtensilsCrossed size={16} />
              {selectedTable ? (
                <span>{selectedTable.tableNumber}</span>
              ) : (
                <span style={{ fontSize: '0.74rem' }}>Table</span>
              )}
            </button>
          ) : (
            <span style={{ padding: '7px 11px', borderRadius: '10px', backgroundColor: '#FAF0E6', border: '1px solid #EEDFCF', fontWeight: 700, fontSize: '0.8rem', color: '#934B2D', flexShrink: 0 }}>
              {qTable || 'Guest'}
            </span>
          )}
        </div>
      </header>

      <main style={{ maxWidth: '720px', margin: '0 auto', padding: '14px 16px' }}>
        {error && (
          <div style={{ marginBottom: '12px', padding: '10px 14px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '0.84rem', fontWeight: 600 }}>
            {error}
          </div>
        )}

        {/* Search Bar (Veg Only removed as requested) */}
        <div style={{ marginBottom: '12px' }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} color="#8C6D58" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search menu items..."
              style={{
                width: '100%',
                padding: '10px 14px 10px 38px',
                borderRadius: '999px',
                border: '1px solid #EEDFCF',
                backgroundColor: '#FFFFFF',
                fontSize: '0.9rem',
                outline: 'none',
                boxSizing: 'border-box',
              }}
            />
          </div>
        </div>

        {/* Categories */}
        <div
          className="qr-cat-scroll"
          style={{
            display: 'flex',
            gap: '8px',
            overflowX: 'auto',
            paddingBottom: '6px',
            marginBottom: '10px',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
          }}
        >
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '7px 14px',
                  borderRadius: '999px',
                  border: active ? 'none' : '1px solid #EEDFCF',
                  backgroundColor: active ? '#934B2D' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#5C4738',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  whiteSpace: 'nowrap',
                  cursor: 'pointer',
                }}
              >
                {cat === 'ALL' ? 'All Menu' : cat}
              </button>
            );
          })}
        </div>

        {/* Menu 2-Column Grid matching Screenshot UI */}
        {filteredItems.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px 16px', color: '#8C6D58' }}>
            No menu items match your filter.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '10px' }}>
            {filteredItems.map((item) => {
              const qty = getItemQty(item.id);
              return (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    borderRadius: '14px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #EEDFCF',
                    boxShadow: '0 2px 8px rgba(51,34,24,0.04)',
                    overflow: 'hidden',
                  }}
                >
                  {/* Top Photo with Veg Badge (top-left) & Price Pill (top-right) */}
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '1.18 / 1', backgroundColor: '#FAF0E6', overflow: 'hidden' }}>
                    <CafeMenuItemThumb item={item} size="card" />

                    <span
                      style={{
                        position: 'absolute',
                        top: '7px',
                        left: '7px',
                        width: '16px',
                        height: '16px',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(255,255,255,0.94)',
                        border: `1.5px solid ${item.vegetarian !== false ? '#16A34A' : '#DC2626'}`,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <span style={{ width: '7px', height: '7px', borderRadius: '50%', backgroundColor: item.vegetarian !== false ? '#16A34A' : '#DC2626' }} />
                    </span>

                    <span
                      style={{
                        position: 'absolute',
                        top: '7px',
                        right: '7px',
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(20, 14, 10, 0.84)',
                        color: '#FFFFFF',
                        fontSize: '0.76rem',
                        fontWeight: 800,
                      }}
                    >
                      {currencySymbol}{Number(item.price || 0).toFixed(0)}
                    </span>
                  </div>

                  {/* Title */}
                  <div style={{ padding: '8px 9px 6px', flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        fontSize: '0.84rem',
                        color: '#2B1A10',
                        lineHeight: 1.25,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {item.itemName}
                    </div>
                  </div>

                  {/* Side-by-Side + Add / Stepper & Custom Buttons */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '0 8px 9px' }}>
                    {qty === 0 ? (
                      <button
                        type="button"
                        onClick={() => handleAddSimple(item)}
                        style={{
                          flex: 1,
                          padding: '6px 4px',
                          borderRadius: '8px',
                          border: 'none',
                          backgroundColor: '#A96B3F',
                          color: '#FFFFFF',
                          fontWeight: 800,
                          fontSize: '0.76rem',
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        + Add
                      </button>
                    ) : (
                      <div
                        style={{
                          flex: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          border: '1px solid #E5D4C3',
                          backgroundColor: '#FFFDF9',
                          borderRadius: '8px',
                          padding: '4px 5px',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleDecrementSimple(item)}
                          style={{ background: 'none', border: 'none', color: '#332218', cursor: 'pointer', display: 'flex', padding: '2px' }}
                        >
                          <Minus size={13} />
                        </button>
                        <span style={{ fontWeight: 800, fontSize: '0.78rem', color: '#332218' }}>{qty}</span>
                        <button
                          type="button"
                          onClick={() => handleAddSimple(item)}
                          style={{ background: 'none', border: 'none', color: '#332218', cursor: 'pointer', display: 'flex', padding: '2px' }}
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setCustomizingItem(item)}
                      style={{
                        flex: 1,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '4px',
                        padding: '6px 4px',
                        borderRadius: '8px',
                        border: '1px solid #E5D4C3',
                        backgroundColor: '#FAF0E6',
                        color: '#8B4513',
                        fontWeight: 700,
                        fontSize: '0.74rem',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <SlidersHorizontal size={11} />
                      <span>Custom</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Sticky Confirm Order Bottom Bar (Dark Espresso Card matching Screenshot) */}
      {totalItems > 0 && (
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 50,
            padding: '10px 14px',
            paddingBottom: 'calc(14px + env(safe-area-inset-bottom, 0px))',
            background: 'linear-gradient(to top, #FFFBF7 85%, rgba(255,251,247,0))',
          }}
        >
          <div
            style={{
              maxWidth: '720px',
              margin: '0 auto',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 14px 12px 18px',
              borderRadius: '18px',
              backgroundColor: '#2B1810',
              color: '#FFFFFF',
              boxShadow: '0 10px 28px rgba(24, 12, 6, 0.35)',
              gap: '12px',
            }}
          >
            <div style={{ textAlign: 'left', minWidth: 0 }}>
              <div style={{ fontSize: '0.76rem', color: '#D6C3B3', fontWeight: 500 }}>
                {totalItems} item{totalItems > 1 ? 's' : ''} selected
                {selectedTable?.tableNumber ? ` · Table ${selectedTable.tableNumber}` : ''}
              </div>
              <div style={{ fontWeight: 800, fontSize: '1.18rem', color: '#FFFFFF', marginTop: '2px' }}>
                {currencySymbol}{cartSubtotal.toFixed(2)}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!selectedTable && context?.tables && context.tables.length > 0) {
                  setError('Please select your table first.');
                  setIsTablePickerOpen(true);
                  return;
                }
                setIsReviewOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 16px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: '#B87344',
                color: '#FFFFFF',
                fontWeight: 800,
                fontSize: '0.88rem',
                whiteSpace: 'nowrap',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <span>Confirm Order</span>
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      {/* Table Picker Modal (opened from compact Table Icon in header) */}
      {isTablePickerOpen && context?.tables && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsTablePickerOpen(false);
          }}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              width: '100%',
              maxWidth: '400px',
              maxHeight: '78dvh',
              borderRadius: '18px',
              border: '1px solid #EEDFCF',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 50px rgba(15,23,42,0.22)',
            }}
          >
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #EEDFCF', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UtensilsCrossed size={17} color="#934B2D" />
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#332218' }}>Select Your Table</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTablePickerOpen(false)}
                style={{ background: '#FAF0E6', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#332218' }}
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="qr-hide-scroll"
              style={{
                padding: '14px',
                overflowY: 'auto',
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: '10px',
              }}
            >
              {context.tables.map((tbl) => {
                const isSelected = Number(selectedTableId) === Number(tbl.id);
                const rawStatus = (tbl.status || 'AVAILABLE').toUpperCase();
                const displayStatus = rawStatus === 'CLEANING' ? 'AVAILABLE' : rawStatus;
                const statusColors =
                  displayStatus === 'AVAILABLE'
                    ? { bg: '#ECFDF5', text: '#047857' }
                    : displayStatus === 'OCCUPIED'
                    ? { bg: '#FEF3C7', text: '#B45309' }
                    : displayStatus === 'BILLING'
                    ? { bg: '#FEE2E2', text: '#B91C1C' }
                    : { bg: '#EFF6FF', text: '#1D4ED8' };
                return (
                  <button
                    key={tbl.id}
                    type="button"
                    onClick={() => {
                      setSelectedTableId(tbl.id);
                      setError(null);
                      setIsTablePickerOpen(false);
                    }}
                    style={{
                      padding: '10px 6px',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #934B2D' : '1px solid #EEDFCF',
                      backgroundColor: isSelected ? '#FAF0E6' : '#FFFDF9',
                      color: '#332218',
                      cursor: 'pointer',
                      textAlign: 'center',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <div style={{ fontWeight: 800, fontSize: '0.92rem', color: isSelected ? '#934B2D' : '#332218' }}>
                      {tbl.tableNumber}
                    </div>
                    <div style={{ fontSize: '0.66rem', color: '#8C6D58' }}>
                      {tbl.seatingCapacity || 4} Seats
                    </div>
                    <span
                      style={{
                        fontSize: '0.62rem',
                        fontWeight: 800,
                        padding: '2px 7px',
                        borderRadius: '999px',
                        backgroundColor: statusColors.bg,
                        color: statusColors.text,
                        textTransform: 'uppercase',
                        letterSpacing: '0.02em',
                      }}
                    >
                      {displayStatus}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Review & Confirm Order Sheet (NO billing/payment controls!) */}
      {isReviewOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              width: '100%',
              maxWidth: '560px',
              maxHeight: '88vh',
              borderTopLeftRadius: '20px',
              borderTopRightRadius: '20px',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '16px 20px', borderBottom: '1px solid #EEDFCF', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#332218' }}>
                  Review Your Order
                </h2>
                <div style={{ fontSize: '0.78rem', color: '#8C6D58', fontWeight: 600 }}>
                  {context?.cafeName} · {selectedTable?.tableNumber ? `Table ${selectedTable.tableNumber}` : (qTable ? `Table ${qTable}` : 'Please select table')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReviewOpen(false)}
                style={{ background: '#FAF0E6', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#332218' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {cart.map((line) => (
                <div key={line.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', paddingBottom: '10px', borderBottom: '1px solid #F5EDE4' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#332218' }}>{line.item.itemName}</div>
                    {line.customizations && line.customizations.length > 0 && (
                      <div style={{ fontSize: '0.74rem', color: '#8C6D58' }}>
                        {line.customizations.map((c) => c.optionName).join(' · ')}
                      </div>
                    )}
                    {line.notes && <div style={{ fontSize: '0.72rem', color: '#B45309' }}>Note: {line.notes}</div>}
                    <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#5C4738', marginTop: '2px' }}>
                      {currencySymbol}{(line.unitPrice * line.quantity).toFixed(0)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', backgroundColor: '#FAF0E6', borderRadius: '8px', padding: '4px 8px', border: '1px solid #EEDFCF' }}>
                    <button type="button" onClick={() => updateCartLineQty(line.key, -1)} style={{ background: 'none', border: 'none', color: '#934B2D', cursor: 'pointer', display: 'flex' }}>
                      <Minus size={14} />
                    </button>
                    <span style={{ fontWeight: 800, fontSize: '0.85rem', minWidth: '18px', textAlign: 'center', color: '#332218' }}>{line.quantity}</span>
                    <button type="button" onClick={() => updateCartLineQty(line.key, 1)} style={{ background: 'none', border: 'none', color: '#934B2D', cursor: 'pointer', display: 'flex' }}>
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              ))}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '4px' }}>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Name (optional)"
                  style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #EEDFCF', fontSize: '0.84rem' }}
                />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone (optional)"
                  style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #EEDFCF', fontSize: '0.84rem' }}
                />
              </div>

              <input
                type="text"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                placeholder="Special cooking instructions (optional)"
                style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #EEDFCF', fontSize: '0.84rem' }}
              />
            </div>

            <div style={{ padding: '14px 20px', borderTop: '1px solid #EEDFCF', backgroundColor: '#FFFDF9' }}>
              {!selectedTable && context?.tables && context.tables.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsReviewOpen(false);
                    setIsTablePickerOpen(true);
                  }}
                  style={{
                    width: '100%',
                    padding: '13px 18px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: '#D97706',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '0.94rem',
                    cursor: 'pointer',
                  }}
                >
                  Select Your Table First
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting || cart.length === 0}
                  onClick={handleConfirmOrder}
                  style={{
                    width: '100%',
                    padding: '13px 18px',
                    borderRadius: '12px',
                    border: 'none',
                    backgroundColor: '#059669',
                    color: '#FFFFFF',
                    fontWeight: 800,
                    fontSize: '0.96rem',
                    cursor: submitting ? 'not-allowed' : 'pointer',
                  }}
                >
                  {submitting ? 'Confirming Order...' : `Confirm Order (${totalItems} item${totalItems > 1 ? 's' : ''})`}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {customizingItem && (
        <ItemCustomizationModal
          item={customizingItem}
          isOpen={true}
          onClose={() => setCustomizingItem(null)}
          onAddToCart={handleAddCustomized}
        />
      )}
    </div>
  );
};

export default CustomerQrOrderPage;
