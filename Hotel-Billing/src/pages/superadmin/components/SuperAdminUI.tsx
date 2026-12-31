import React, { useEffect, useRef, useState } from 'react';
import { Download, FileSpreadsheet, FileText, X } from 'lucide-react';

const STATUS_COLORS: Record<string, { bg: string; text: string; border: string }> = {
  ACTIVE: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  TRIAL: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  SUCCESS: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  PAID: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  RESOLVED: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  SENT: { bg: '#ECFDF5', text: '#047857', border: '#A7F3D0' },
  READ: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  PENDING: { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  IN_PROGRESS: { bg: '#EFF6FF', text: '#1D4ED8', border: '#BFDBFE' },
  WAITING_FOR_CUSTOMER: { bg: '#FEF3C7', text: '#B45309', border: '#FDE68A' },
  SUSPENDED: { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' },
  FAILED: { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' },
  EXPIRED: { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' },
  CRITICAL: { bg: '#FEF2F2', text: '#B91C1C', border: '#FECACA' },
  HIGH: { bg: '#FFF7ED', text: '#C2410C', border: '#FED7AA' },
  INACTIVE: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  CANCELLED: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  ARCHIVED: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  CLOSED: { bg: '#F1F5F9', text: '#475569', border: '#CBD5E1' },
  REFUNDED: { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
  PARTIALLY_REFUNDED: { bg: '#F5F3FF', text: '#6D28D9', border: '#DDD6FE' },
};

export const SaStatusBadge: React.FC<{ status?: string | null }> = ({ status }) => {
  const key = (status || 'UNKNOWN').toUpperCase();
  const c = STATUS_COLORS[key] || { bg: '#F1F5F9', text: '#334155', border: '#CBD5E1' };
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 11px',
        borderRadius: '999px',
        fontSize: '12px',
        fontWeight: 700,
        letterSpacing: '0.025em',
        lineHeight: 1.25,
        background: c.bg,
        color: c.text,
        border: `1px solid ${c.border}`,
        whiteSpace: 'nowrap',
      }}
    >
      <span style={{ width: '6px', height: '6px', borderRadius: '999px', background: c.text, flexShrink: 0 }} />
      {key.replace(/_/g, ' ')}
    </span>
  );
};

export const SaPagination: React.FC<{
  page: number;
  totalPages: number;
  totalElements: number;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, totalElements, onPageChange }) => {
  if (totalElements === 0) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', padding: '14px 18px', borderTop: '1px solid #E2E8F0', fontSize: '14.5px', color: '#334155' }}>
      <span>
        Page <strong>{page + 1}</strong> of <strong>{Math.max(1, totalPages)}</strong> ({totalElements} records)
      </span>
      <div style={{ display: 'flex', gap: '8px' }}>
        <button
          type="button"
          disabled={page <= 0}
          onClick={() => onPageChange(page - 1)}
          style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#fff', fontSize: '14px', fontWeight: 600, color: '#1E293B', cursor: page <= 0 ? 'not-allowed' : 'pointer', opacity: page <= 0 ? 0.5 : 1 }}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page + 1 >= totalPages}
          onClick={() => onPageChange(page + 1)}
          style={{ padding: '8px 15px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#fff', fontSize: '14px', fontWeight: 600, color: '#1E293B', cursor: page + 1 >= totalPages ? 'not-allowed' : 'pointer', opacity: page + 1 >= totalPages ? 0.5 : 1 }}
        >
          Next
        </button>
      </div>
    </div>
  );
};

export const SaModal: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}> = ({ open, title, onClose, maxWidth = '640px', children }) => {
  if (!open) return null;
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.52)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 100 }}>
      <div style={{ width: '100%', maxWidth, maxHeight: '90vh', overflowY: 'auto', background: '#fff', borderRadius: '18px', border: '1px solid #E2E8F0', boxShadow: '0 24px 56px -8px rgba(15, 23, 42, 0.28)', fontSize: '15px', color: '#0F274D' }}>
        <div style={{ padding: '16px 22px', borderBottom: '1px solid #E7E0CE', display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'sticky', top: 0, background: '#FAF7EE', zIndex: 2 }}>
          <h3 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0F274D' }}>{title}</h3>
          <button type="button" onClick={onClose} style={{ background: '#FFFFFF', border: '1px solid #DCD4C0', borderRadius: '8px', cursor: 'pointer', color: '#475569', display: 'flex', alignItems: 'center', padding: '5px' }}>
            <X size={17} />
          </button>
        </div>
        <div style={{ padding: '20px 22px' }}>{children}</div>
      </div>
    </div>
  );
};

export const saInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '10px 13px',
  borderRadius: '10px',
  border: '1px solid #DCD4C0',
  fontSize: '14.5px',
  lineHeight: 1.4,
  minHeight: '40px',
  boxSizing: 'border-box',
  background: '#FFFFFF',
  color: '#0F274D',
  boxShadow: '0 1px 2px rgba(15, 39, 77, 0.03)',
};

export const saCardStyle: React.CSSProperties = {
  background: '#FFFFFF',
  borderRadius: '16px',
  border: '1px solid #EAE2D0',
  boxShadow: '0 4px 16px -2px rgba(15, 39, 77, 0.05), 0 1px 3px rgba(15, 39, 77, 0.04)',
  transition: 'box-shadow 0.2s ease, transform 0.2s ease, border-color 0.2s ease',
};

export const saPrimaryBtn: React.CSSProperties = {
  padding: '10px 18px',
  borderRadius: '10px',
  border: 'none',
  background: 'linear-gradient(135deg, #123368, #1C488D)',
  color: '#FFFFFF',
  fontSize: '14px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '7px',
  whiteSpace: 'nowrap',
  boxShadow: '0 2px 8px rgba(18, 51, 104, 0.28)',
};

export const saSecondaryBtn: React.CSSProperties = {
  padding: '9px 15px',
  borderRadius: '10px',
  border: '1px solid #DCD4C0',
  background: '#FFFFFF',
  color: '#0F274D',
  fontSize: '14px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
  boxShadow: '0 1px 2px rgba(15, 39, 77, 0.04)',
};

export const SaConfirmModal: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({ open, title, message, confirmLabel = 'Confirm', danger = false, busy = false, onConfirm, onCancel }) => {
  if (!open) return null;
  return (
    <SaModal open={open} title={title} onClose={onCancel} maxWidth="430px">
      <p style={{ margin: '0 0 20px', fontSize: '14.5px', lineHeight: 1.55, color: '#334155' }}>
        {message}
      </p>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
        <button type="button" onClick={onCancel} disabled={busy} style={saSecondaryBtn}>
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={busy}
          style={{
            ...saPrimaryBtn,
            background: danger ? '#DC2626' : 'linear-gradient(135deg, #123368, #1C488D)',
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? 'Processing...' : confirmLabel}
        </button>
      </div>
    </SaModal>
  );
};

export interface SaInfoField {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  spanFull?: boolean;
}

export const SaInfoBanner: React.FC<{
  eyebrow?: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  right?: React.ReactNode;
}> = ({ eyebrow, title, subtitle, right }) => (
  <div
    style={{
      padding: '14px 16px',
      borderRadius: '12px',
      background: 'linear-gradient(135deg, #FAF7EE 0%, #EBF1FA 100%)',
      border: '1px solid #D3DFF2',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '12px',
      flexWrap: 'wrap',
    }}
  >
    <div style={{ minWidth: 0 }}>
      {eyebrow && (
        <div style={{ fontSize: '11px', fontWeight: 700, color: '#14376E', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '3px' }}>
          {eyebrow}
        </div>
      )}
      <div style={{ fontSize: '20px', fontWeight: 800, color: '#0F274D', lineHeight: 1.2 }}>{title}</div>
      {subtitle && (
        <div style={{ fontSize: '12.5px', color: '#475569', marginTop: '4px', fontWeight: 500 }}>{subtitle}</div>
      )}
    </div>
    {right && <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px' }}>{right}</div>}
  </div>
);

export const SaInfoGrid: React.FC<{
  fields: SaInfoField[];
  columns?: number;
}> = ({ fields, columns = 2 }) => (
  <div
    style={{
      display: 'grid',
      gridTemplateColumns: `repeat(auto-fit, minmax(${columns >= 3 ? '150px' : '195px'}, 1fr))`,
      gap: '10px',
    }}
  >
    {fields.map((f, idx) => (
      <div
        key={`${f.label}-${idx}`}
        style={{
          padding: '10px 12px',
          borderRadius: '10px',
          background: '#FAF7EE',
          border: '1px solid #E7E0CE',
          gridColumn: f.spanFull ? '1 / -1' : undefined,
          minWidth: 0,
        }}
      >
        <div style={{ fontSize: '11px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '3px' }}>
          {f.label}
        </div>
        <div
          style={{
            fontSize: '13.5px',
            fontWeight: 600,
            color: '#0F274D',
            fontFamily: f.mono ? 'ui-monospace, SFMono-Regular, Menlo, monospace' : undefined,
            wordBreak: 'break-word',
            lineHeight: 1.35,
          }}
        >
          {f.value ?? '—'}
        </div>
      </div>
    ))}
  </div>
);

export const SaBreakdownList: React.FC<{
  title?: string;
  rows: { label: string; value: React.ReactNode; highlight?: boolean; muted?: boolean }[];
}> = ({ title, rows }) => (
  <div style={{ borderRadius: '12px', border: '1px solid #E7E0CE', overflow: 'hidden', background: '#FFFFFF' }}>
    {title && (
      <div style={{ padding: '9px 14px', background: '#FAF7EE', borderBottom: '1px solid #E7E0CE', fontSize: '11.5px', fontWeight: 700, color: '#3E4C63', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {title}
      </div>
    )}
    <div style={{ padding: '4px 14px' }}>
      {rows.map((row, idx) => (
        <div
          key={`${row.label}-${idx}`}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            padding: row.highlight ? '10px 0' : '8px 0',
            borderTop: idx > 0 ? (row.highlight ? '1.5px solid #CBD5E1' : '1px dashed #E2E8F0') : undefined,
            fontSize: row.highlight ? '14.5px' : '13.5px',
            fontWeight: row.highlight ? 800 : 500,
            color: row.highlight ? '#0F274D' : row.muted ? '#64748B' : '#334155',
          }}
        >
          <span>{row.label}</span>
          <span style={{ fontWeight: row.highlight ? 800 : 600, color: row.highlight ? '#0F274D' : '#1E293B', whiteSpace: 'nowrap' }}>
            {row.value}
          </span>
        </div>
      ))}
    </div>
  </div>
);

export const SaSegmentedTabs: React.FC<{
  items: { key: string; label: string; icon?: React.ReactNode }[];
  activeKey: string;
  onChange: (key: string) => void;
}> = ({ items, activeKey, onChange }) => (
  <div
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: '4px',
      padding: '4px',
      borderRadius: '12px',
      background: '#EFEAD8',
      border: '1px solid #DFD7C4',
      flexWrap: 'wrap',
    }}
  >
    {items.map((item) => {
      const active = item.key === activeKey;
      return (
        <button
          key={item.key}
          type="button"
          onClick={() => onChange(item.key)}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '8px 15px',
            borderRadius: '9px',
            border: 'none',
            background: active ? 'linear-gradient(135deg, #123368, #1C488D)' : 'transparent',
            color: active ? '#FFFFFF' : '#0F274D',
            fontSize: '13.5px',
            fontWeight: active ? 700 : 600,
            cursor: 'pointer',
            boxShadow: active ? '0 2px 6px rgba(18, 51, 104, 0.24)' : 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {item.icon}
          <span>{item.label}</span>
        </button>
      );
    })}
  </div>
);

export const SaDownloadMenu: React.FC<{
  onDownloadCsv: () => void | Promise<void>;
  onDownloadPdf: () => void | Promise<void>;
  title?: string;
  csvSubtitle?: string;
  pdfSubtitle?: string;
}> = ({
  onDownloadCsv,
  onDownloadPdf,
  title = 'Download Report',
  csvSubtitle = 'Spreadsheet (.csv)',
  pdfSubtitle = 'Formatted report (.pdf)',
}) => {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div ref={wrapRef} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        style={{
          ...saSecondaryBtn,
          height: '40px',
          width: '40px',
          padding: 0,
          justifyContent: 'center',
          borderColor: open ? '#14376E' : '#CBD5E1',
          background: open ? '#EFF6FF' : '#FFFFFF',
          color: open ? '#14376E' : '#0F274D',
        }}
      >
        <Download size={16} />
      </button>

      {open && (
        <div
          role="menu"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            right: 0,
            minWidth: '205px',
            background: '#FFFFFF',
            border: '1px solid #CBD5E1',
            borderRadius: '12px',
            boxShadow: '0 14px 32px rgba(15, 23, 42, 0.14)',
            padding: '6px',
            zIndex: 100,
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void onDownloadCsv();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              width: '100%',
              padding: '9px 10px',
              border: 'none',
              borderRadius: '8px',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              color: '#0F274D',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F1F5F9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <FileSpreadsheet size={16} color="#16A34A" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 700, lineHeight: 1.2 }}>Download CSV</div>
              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>{csvSubtitle}</div>
            </div>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              void onDownloadPdf();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              width: '100%',
              padding: '9px 10px',
              border: 'none',
              borderRadius: '8px',
              background: 'transparent',
              cursor: 'pointer',
              textAlign: 'left',
              color: '#0F274D',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#F1F5F9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <FileText size={16} color="#DC2626" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontSize: '13.5px', fontWeight: 700, lineHeight: 1.2 }}>Download PDF</div>
              <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>{pdfSubtitle}</div>
            </div>
          </button>
        </div>
      )}
    </div>
  );
};

export interface NotificationModuleTarget {
  route: string;
  moduleLabel: string;
  actionLabel: string;
  state?: Record<string, any>;
}

export const isSuperAdminNotifRead = (n: any): boolean =>
  Boolean(n?.readAtUtc || String(n?.deliveryStatus || '').toUpperCase() === 'READ' || n?.read || n?.isRead);

export const resolveSuperAdminNotificationTarget = (n: any): NotificationModuleTarget => {
  const code = String(n?.eventCode || '').toUpperCase();
  const title = String(n?.title || '');
  const message = String(n?.message || '');
  const combined = `${code} ${title} ${message}`.toUpperCase();

  const ticketMatch = `${title} ${message}`.match(/TKT-\d+/i);
  const payRefMatch = `${title} ${message}`.match(/(?:UPI|PAY)-[A-Z0-9-]+/i);

  if (code.includes('SUPPORT') || code.includes('TICKET') || combined.includes('TKT-') || combined.includes('COMPLAINT')) {
    return {
      route: '/superadmin/support',
      moduleLabel: 'Support & Complaints',
      actionLabel: 'Resolve in Support',
      state: {
        focusTicketNumber: ticketMatch?.[0] || undefined,
        businessId: n?.businessId || undefined,
      },
    };
  }

  if (
    (code.includes('PAYMENT') || combined.includes('UPI-') || combined.includes('PAY-')) &&
    (code.includes('PENDING') || combined.includes('OFFLINE') || combined.includes('PROOF') || combined.includes('VERIF') || combined.includes('APPROV') || combined.includes('SUBMITTED'))
  ) {
    return {
      route: '/superadmin/subscriptions',
      moduleLabel: 'Subscription Management',
      actionLabel: 'Verify & Approve',
      state: {
        businessId: n?.businessId || undefined,
        businessName:
          n?.customerName && n.customerName !== 'Platform Broadcast' && n.customerName !== '—'
            ? n.customerName
            : n?.businessName && n.businessName !== '—'
            ? n.businessName
            : undefined,
        focusPending: true,
      },
    };
  }

  if (code.includes('PAYMENT') || code.includes('REFUND') || code.includes('INVOICE') || combined.includes('UPI-') || combined.includes('PAY-')) {
    return {
      route: '/superadmin/payments',
      moduleLabel: 'Payment & Finance',
      actionLabel: 'View Payment History',
      state: {
        focusPaymentRef: payRefMatch?.[0] || undefined,
        businessId: n?.businessId || undefined,
      },
    };
  }

  if (code.includes('SUBSCRIPTION') || code.includes('TRIAL') || code.includes('EXPIR') || code.includes('PLAN')) {
    return {
      route: '/superadmin/subscriptions',
      moduleLabel: 'Subscription Management',
      actionLabel: 'Open Subscription',
      state: {
        businessId: n?.businessId || undefined,
        businessName:
          n?.customerName && n.customerName !== 'Platform Broadcast' && n.customerName !== '—'
            ? n.customerName
            : n?.businessName && n.businessName !== '—'
            ? n.businessName
            : undefined,
      },
    };
  }

  if (code.includes('BUSINESS') || code.includes('BRANCH')) {
    return {
      route: n?.businessId ? `/superadmin/businesses/${n.businessId}` : '/superadmin/businesses',
      moduleLabel: 'Business Management',
      actionLabel: 'Open Business',
    };
  }

  return {
    route: '/superadmin/settings',
    moduleLabel: 'Platform Settings',
    actionLabel: 'Open Settings',
  };
};
