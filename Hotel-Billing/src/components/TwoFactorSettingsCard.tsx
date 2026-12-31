import React, { useEffect, useState } from 'react';
import { Mail, ShieldCheck, Lock, RefreshCw, CheckCircle2, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

interface TwoFactorStatus {
  twoFactorEnabled: boolean;
  mandatory: boolean;
  method: string;
  hasValidEmail: boolean;
  email?: string | null;
  maskedEmail?: string | null;
}

interface TwoFactorSettingsCardProps {
  apiClient?: any;
  compact?: boolean;
}

export const TwoFactorSettingsCard: React.FC<TwoFactorSettingsCardProps> = ({
  apiClient = api,
  compact = false,
}) => {
  const { showToast } = useToast();
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Enable setup flow
  const [setupEmail, setSetupEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');

  // Disable modal/inline flow
  const [showDisableConfirm, setShowDisableConfirm] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/account/2fa/status');
      const d = res.data?.data;
      if (d) {
        setStatus(d);
        if (d.email) setSetupEmail(d.email);
      }
    } catch {
      // keep safe fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleSendSetupOtp = async () => {
    setBusy(true);
    try {
      const payload = !status?.hasValidEmail && setupEmail.trim() ? { email: setupEmail.trim() } : {};
      const res = await apiClient.post('/account/2fa/send-setup-otp', payload);
      const masked = res.data?.data?.maskedEmail || status?.maskedEmail || setupEmail.trim();
      setMaskedTarget(masked);
      setOtpSent(true);
      setOtpCode('');
      showToast('success', res.data?.message || `Verification code sent to ${masked}`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyAndEnable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      showToast('error', 'Please enter the 6-digit verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.post('/account/2fa/enable', { otp: otpCode.trim() });
      showToast('success', res.data?.message || '2-Step Verification enabled!');
      setOtpSent(false);
      setOtpCode('');
      await loadStatus();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Invalid or expired verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disablePassword.trim()) {
      showToast('error', 'Please enter your current password to disable 2-Step Verification.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiClient.post('/account/2fa/disable', { password: disablePassword });
      showToast('success', res.data?.message || '2-Step Verification disabled.');
      setShowDisableConfirm(false);
      setDisablePassword('');
      await loadStatus();
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Could not disable 2-Step Verification.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !status) {
    return (
      <div style={{ padding: '16px', borderRadius: '12px', border: '1px solid #EEDFCF', background: '#FFFDF9', fontSize: '0.84rem', color: '#7B6252' }}>
        Loading 2-Step Verification status...
      </div>
    );
  }

  const enabled = Boolean(status?.twoFactorEnabled);
  const mandatory = Boolean(status?.mandatory);

  return (
    <div
      style={{
        padding: compact ? '16px' : '18px 20px',
        borderRadius: '12px',
        border: enabled ? '1.5px solid #BBF7D0' : '1.5px solid #EEDFCF',
        background: enabled ? '#F0FDF4' : '#FFFBF7',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
        <div style={{ flex: '1 1 280px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <ShieldCheck size={18} color={enabled ? '#15803D' : '#8F431A'} />
            <span style={{ fontWeight: 800, fontSize: '0.96rem', color: '#2C1810' }}>
              2-Step Verification (Email OTP)
            </span>
            <span
              style={{
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '2px 9px',
                borderRadius: '999px',
                background: enabled ? '#DCFCE7' : '#F1F5F9',
                color: enabled ? '#166534' : '#475569',
                border: enabled ? '1px solid #86EFAC' : '1px solid #CBD5E1',
              }}
            >
              {mandatory ? 'MANDATORY • ACTIVE' : enabled ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>
          <p style={{ margin: '5px 0 0', fontSize: '0.8rem', color: '#5E4234', lineHeight: 1.5 }}>
            {mandatory
              ? `Every Super Admin sign-in requires a 6-digit verification code sent to ${status?.maskedEmail || 'your registered email'}.`
              : enabled
              ? `Login protection active: a 6-digit verification code is emailed to ${status?.maskedEmail || 'your registered email'} on each sign-in.`
              : 'Add extra account security by requiring a 6-digit Email OTP after entering your password.'}
          </p>
        </div>

        {!mandatory && !enabled && !otpSent && (
          <button
            type="button"
            disabled={busy}
            onClick={handleSendSetupOtp}
            className="btn btn-primary btn-sm"
            style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Mail size={14} />
            <span>{busy ? 'Sending Code...' : 'Enable 2-Step Verification'}</span>
          </button>
        )}

        {!mandatory && enabled && !showDisableConfirm && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setShowDisableConfirm(true)}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 700 }}
          >
            Disable 2FA
          </button>
        )}
      </div>

      {/* Missing email input prompt before sending setup OTP */}
      {!mandatory && !enabled && !status?.hasValidEmail && !otpSent && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxWidth: '380px' }}>
          <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#5E4234' }}>
            Enter Email Address to Receive Login OTPs
          </label>
          <input
            type="email"
            className="form-control"
            value={setupEmail}
            onChange={(e) => setSetupEmail(e.target.value)}
            placeholder="owner@yourcafe.com"
          />
        </div>
      )}

      {/* Verify 6-digit Email OTP before enabling */}
      {otpSent && !enabled && (
        <form
          onSubmit={handleVerifyAndEnable}
          style={{
            background: '#FFFFFF',
            border: '1px solid #EEDFCF',
            borderRadius: '10px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ fontSize: '0.8rem', color: '#4A3427', fontWeight: 600 }}>
            Enter the 6-digit verification code sent to <strong>{maskedTarget}</strong>:
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              type="text"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
              placeholder="6-digit OTP"
              className="form-control"
              style={{ width: '160px', letterSpacing: '0.2em', fontWeight: 700 }}
            />
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm" style={{ fontWeight: 700 }}>
              <CheckCircle2 size={14} /> Verify &amp; Enable
            </button>
            <button type="button" disabled={busy} onClick={handleSendSetupOtp} className="btn btn-secondary btn-sm">
              <RefreshCw size={13} /> Resend
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setOtpSent(false); setOtpCode(''); }}
              style={{ background: 'none', border: 'none', color: '#7B6252', fontSize: '0.8rem', cursor: 'pointer' }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Confirm Password before disabling */}
      {showDisableConfirm && enabled && !mandatory && (
        <form
          onSubmit={handleDisable}
          style={{
            background: '#FFFFFF',
            border: '1px solid #FED7AA',
            borderRadius: '10px',
            padding: '14px',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#9A3412', fontWeight: 700 }}>
            <ShieldAlert size={15} />
            <span>Confirm current password to disable 2-Step Verification:</span>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: '300px' }}>
              <Lock size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#7B6252' }} />
              <input
                type="password"
                value={disablePassword}
                onChange={(e) => setDisablePassword(e.target.value)}
                placeholder="Enter current password"
                className="form-control"
                style={{ paddingLeft: '32px' }}
              />
            </div>
            <button type="submit" disabled={busy} className="btn btn-sm" style={{ background: '#DC2626', color: '#FFFFFF', fontWeight: 700, border: 'none', borderRadius: '8px', padding: '8px 14px' }}>
              {busy ? 'Disabling...' : 'Confirm Disable'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => { setShowDisableConfirm(false); setDisablePassword(''); }}
              className="btn btn-secondary btn-sm"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
