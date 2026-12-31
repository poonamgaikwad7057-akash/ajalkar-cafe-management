import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  FileText,
  CreditCard,
  RotateCcw,
  Ban,
  Trash2,
  ExternalLink,
  AlertTriangle,
  Lock,
} from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { TwoFactorSettingsCard } from '../../components/TwoFactorSettingsCard';

interface LegalPrivacyTabProps {
  compact?: boolean;
}

export const LegalPrivacyTab: React.FC<LegalPrivacyTabProps> = ({ compact = false }) => {
  const { user, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [deleteBusiness, setDeleteBusiness] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const roles = Array.isArray(user?.roles) ? user.roles.map((r) => String(r).toUpperCase()) : [];
  const canDeleteBusiness = roles.some((r) =>
    ['ADMIN', 'ROLE_ADMIN', 'OWNER', 'ROLE_OWNER', 'ADMIN_OWNER', 'SINGLE_USER', 'CAFE_ADMIN'].includes(r)
  );

  const policyLinks = [
    {
      title: 'Privacy Policy',
      desc: 'How registration, staff, customer QR/POS orders, GST invoices, device permissions, Razorpay & SQL Server data are handled.',
      to: '/privacy-policy',
      icon: ShieldCheck,
      color: '#0F766E',
      bg: '#F0FDFA',
    },
    {
      title: 'Terms & Conditions',
      desc: 'Service terms, tenant isolation, multi-branch duties, billing disclaimers, liability limits, and Indian governing law.',
      to: '/terms-and-conditions',
      icon: FileText,
      color: '#1D4ED8',
      bg: '#EFF6FF',
    },
    {
      title: 'Subscription Policy',
      desc: '28-Day Free Trial, plan validity, 18% GST tax invoices, manual renewal, early upgrade extension, and expiry rules.',
      to: '/subscription-policy',
      icon: CreditCard,
      color: '#8C5B3D',
      bg: '#FAF2EC',
    },
    {
      title: 'Refund & Cancellation Policy',
      desc: 'Razorpay refund eligibility, 5–7 business day reversal timelines, cancellation terms, and Apple/Google store rules.',
      to: '/refund-policy',
      icon: RotateCcw,
      color: '#B45309',
      bg: '#FFFBEB',
    },
  ];

  const handleConfirmAccountDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      showToast('error', 'Please enter your current password to confirm account deletion.');
      return;
    }
    if (!confirmChecked) {
      showToast('error', 'Please check the confirmation box acknowledging permanent anonymization.');
      return;
    }

    setDeleting(true);
    try {
      const res = await api.post('/account/delete', {
        password,
        reason,
        deleteBusiness: canDeleteBusiness && deleteBusiness,
        source: 'WEB_SETTINGS',
      });
      const refCode = res.data?.data?.referenceCode;
      showToast('success', `Account deleted/anonymized successfully (Ref: ${refCode || 'CONFIRMED'}).`);
      setShowDeleteModal(false);
      logout();
      navigate('/account-deletion', { replace: true });
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to delete account.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '16px' : '22px' }}>
      {!compact && (
        <div>
          <h3 className="settings-panel-title">Legal, Privacy &amp; Compliance</h3>
          <p style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '4px' }}>
            Review official Ajalkar policies aligned with India DPDP Act 2023, Google Play Data Safety, and Apple App Store Guidelines, or manage account deletion.
          </p>
        </div>
      )}

      {/* 2-Step Verification (Email OTP) Control */}
      <TwoFactorSettingsCard compact={compact} />

      {/* Policy Links Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '12px' }}>
        {policyLinks.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '10px',
                padding: '15px 16px',
                borderRadius: '12px',
                border: '1px solid #EEDFCF',
                background: '#FFFFFF',
                textDecoration: 'none',
                color: '#1E293B',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
                  <div style={{ width: '34px', height: '34px', borderRadius: '9px', background: item.bg, color: item.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={17} />
                  </div>
                  <span style={{ fontWeight: 700, fontSize: '0.92rem', color: '#2C1810' }}>{item.title}</span>
                </div>
                <ExternalLink size={14} color="#7B6252" />
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748B', lineHeight: 1.45 }}>{item.desc}</div>
            </Link>
          );
        })}
      </div>

      {/* Cancellation Quick Link & Account Deletion Card */}
      <div
        style={{
          padding: '18px 20px',
          borderRadius: '12px',
          border: '1.5px solid #FECACA',
          background: '#FEF2F2',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px',
        }}
      >
        <div style={{ flex: '1 1 320px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800, fontSize: '0.96rem', color: '#991B1B' }}>
            <Trash2 size={18} color="#DC2626" />
            <span>Account Deletion &amp; Data Anonymization</span>
          </div>
          <div style={{ fontSize: '0.79rem', color: '#7F1D1D', marginTop: '4px', lineHeight: 1.5 }}>
            Permanently anonymize your personal login profile (name, email, phone, credentials, active sessions) while preserving legally mandated GST/tax bills. Also available publicly at{' '}
            <Link to="/account-deletion" target="_blank" style={{ color: '#991B1B', fontWeight: 700, textDecoration: 'underline' }}>
              /account-deletion
            </Link>{' '}
            and review{' '}
            <Link to="/cancellation-policy" target="_blank" style={{ color: '#991B1B', fontWeight: 700, textDecoration: 'underline' }}>
              Cancellation Policy <Ban size={11} style={{ display: 'inline' }} />
            </Link>.
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowDeleteModal(true)}
          className="btn btn-sm"
          style={{ background: '#DC2626', color: '#FFFFFF', fontWeight: 800, padding: '10px 16px', borderRadius: '8px', border: 'none', cursor: 'pointer' }}
        >
          Delete My Account
        </button>
      </div>

      {/* Password-Verified Account Deletion Modal */}
      {showDeleteModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(4px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={() => !deleting && setShowDeleteModal(false)}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '16px',
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              border: '1px solid #FECACA',
              boxShadow: '0 20px 35px rgba(0,0,0,0.2)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
              <AlertTriangle size={22} color="#DC2626" />
              <h4 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#991B1B' }}>
                Confirm Account Deletion
              </h4>
            </div>
            <p style={{ fontSize: '0.84rem', color: '#475569', lineHeight: 1.5, marginBottom: '14px' }}>
              This will immediately deactivate and anonymize your account (<strong>{user?.username}</strong>) and revoke active sessions. Statutory GST bills and invoices remain retained as required by Indian tax law.
            </p>

            <form onSubmit={handleConfirmAccountDeletion} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                  Current Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <Lock size={14} color="#64748B" style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)' }} />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password to verify identity"
                    className="input"
                    style={{ paddingLeft: '32px' }}
                  />
                </div>
              </div>

              {canDeleteBusiness && (
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: '#334155', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={deleteBusiness}
                    onChange={(e) => setDeleteBusiness(e.target.checked)}
                    style={{ marginTop: '2px' }}
                  />
                  <span>
                    Also anonymize entire Cafe Business profile, branches, bank/UPI details, brand logo, menu photos, and cancel active subscription.
                  </span>
                </label>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>
                  Reason (Optional)
                </label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional reason for leaving..."
                  className="input"
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.8rem', color: '#991B1B', background: '#FEF2F2', padding: '10px', borderRadius: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>
                  I understand this action cannot be undone and immediately logs me out.
                </span>
              </label>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end', marginTop: '6px' }}>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setShowDeleteModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={deleting}
                  className="btn btn-sm"
                  style={{ background: '#DC2626', color: '#FFFFFF', fontWeight: 800, border: 'none' }}
                >
                  {deleting ? 'Deleting...' : 'Permanently Delete'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
