import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, Lock, Mail, KeyRound, Eye, EyeOff, ArrowRight } from 'lucide-react';
import { useSuperAdminAuth } from '../../../context/SuperAdminAuthContext';
import { useToast } from '../../../context/ToastContext';
import { superAdminApi } from '../../../services/superAdminApi';
import '../superadmin.css';

export const SuperAdminLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { login, isLoading } = useSuperAdminAuth();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [requires2fa, setRequires2fa] = useState(false);
  const [masked2faEmail, setMasked2faEmail] = useState('');
  const [resending2fa, setResending2fa] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Forgot password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fpStep, setFpStep] = useState<1 | 2>(1);
  const [fpEmail, setFpEmail] = useState('');
  const [fpOtp, setFpOtp] = useState('');
  const [fpNewPwd, setFpNewPwd] = useState('');
  const [fpBusy, setFpBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      showToast('error', 'Email/username and password are required.');
      return;
    }
    try {
      const res = await login(email.trim(), password, requires2fa ? totpCode.trim() : undefined);
      if (res.requiresTwoFactor) {
        setRequires2fa(true);
        setMasked2faEmail(res.maskedEmail || 'your registered email');
        showToast('info', `Verification code sent to ${res.maskedEmail || 'your registered email'}.`);
        return;
      }
      showToast('success', 'Signed in to Platform Super Admin!');
      const redirect = searchParams.get('redirect');
      navigate(redirect && redirect.startsWith('/superadmin') ? redirect : '/superadmin/dashboard', { replace: true });
    } catch (err: any) {
      showToast('error', err?.message || 'Authentication failed');
    }
  };

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpBusy(true);
    try {
      await superAdminApi.post('/superadmin/auth/forgot-password/send-otp', { email: fpEmail.trim() });
      setFpStep(2);
      showToast('success', 'OTP dispatched to your registered email.');
    } catch (err: any) {
      showToast('error', err?.message || 'Could not send OTP.');
    } finally {
      setFpBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFpBusy(true);
    try {
      await superAdminApi.post('/superadmin/auth/forgot-password/reset', {
        email: fpEmail.trim(),
        otp: fpOtp.trim(),
        newPassword: fpNewPwd,
      });
      showToast('success', 'Password updated. You can now sign in.');
      setTimeout(() => {
        setForgotOpen(false);
        setFpStep(1);
        setFpOtp('');
        setFpNewPwd('');
      }, 1500);
    } catch (err: any) {
      showToast('error', err?.message || 'Password reset failed.');
    } finally {
      setFpBusy(false);
    }
  };

  return (
    <div className="sa-login-shell" style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #0F274D 0%, #1E293B 55%, #0F274D 100%)',
      padding: '24px',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '450px',
        background: '#FFFFFF',
        borderRadius: '18px',
        boxShadow: '0 25px 60px rgba(0, 0, 0, 0.35)',
        padding: '36px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '24px' }}>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #14376E, #1C488D)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
          }}>
            <ShieldCheck size={25} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 700, color: '#0F274D' }}>
              Platform Super Admin
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: '14px', color: '#475569' }}>
              Centralized SaaS Governance & Billing Control
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
              Platform Email or Username
            </label>
            <div style={{ position: 'relative' }}>
              <Mail size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                type="text"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@company.com"
                autoComplete="username"
                disabled={requires2fa}
                style={{
                  width: '100%',
                  padding: '10px 12px 10px 38px',
                  borderRadius: '10px',
                  border: '1px solid #CBD5E1',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
              Password
            </label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                autoComplete="current-password"
                disabled={requires2fa}
                style={{
                  width: '100%',
                  padding: '10px 38px 10px 38px',
                  borderRadius: '10px',
                  border: '1px solid #CBD5E1',
                  fontSize: '14px',
                  boxSizing: 'border-box',
                }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#475569',
                }}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          {requires2fa && (
            <div style={{
              marginBottom: '16px',
              padding: '14px',
              borderRadius: '12px',
              background: '#EFF6FF',
              border: '1px solid #BFDBFE',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, color: '#0F274D' }}>
                  Email Verification Code (6 digits)
                </label>
                <button
                  type="button"
                  disabled={resending2fa}
                  onClick={async () => {
                    setResending2fa(true);
                    try {
                      const res = await login(email.trim(), password, undefined);
                      if (res.maskedEmail) setMasked2faEmail(res.maskedEmail);
                      showToast('success', `New verification code sent to ${res.maskedEmail || masked2faEmail}.`);
                    } catch (err: any) {
                      showToast('error', err?.message || 'Could not resend OTP.');
                    } finally {
                      setResending2fa(false);
                    }
                  }}
                  style={{ background: 'none', border: 'none', color: '#14376E', fontSize: '12px', fontWeight: 700, cursor: 'pointer', textDecoration: 'underline' }}
                >
                  {resending2fa ? 'Sending...' : 'Resend Code'}
                </button>
              </div>
              <div style={{ fontSize: '12px', color: '#334155', marginBottom: '8px' }}>
                Mandatory 2-Step Verification active. Enter the OTP sent to <strong>{masked2faEmail || 'your email'}</strong>.
              </div>
              <div style={{ position: 'relative' }}>
                <KeyRound size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748B' }} />
                <input
                  type="text"
                  maxLength={6}
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '10px 12px 10px 38px',
                    borderRadius: '10px',
                    border: '1px solid #14376E',
                    fontSize: '15px',
                    letterSpacing: '0.2em',
                    boxSizing: 'border-box',
                    background: '#FFFFFF',
                  }}
                />
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
            <span style={{ fontSize: '13.5px', color: '#475569' }}>
              Restricted to Platform Admins
            </span>
            <button
              type="button"
              onClick={() => setForgotOpen(true)}
              style={{
                background: 'none',
                border: 'none',
                color: '#14376E',
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Forgot password?
            </button>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #14376E, #1C488D)',
              color: '#FFFFFF',
              fontSize: '14px',
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
            }}
          >
            <span>{isLoading ? 'Verifying...' : requires2fa ? 'Verify 2FA & Sign In' : 'Sign In to Super Admin'}</span>
            <ArrowRight size={16} />
          </button>
        </form>
      </div>

      {forgotOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(15, 23, 42, 0.65)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '16px',
          zIndex: 1000,
        }}>
          <div style={{
            width: '100%',
            maxWidth: '400px',
            background: '#fff',
            borderRadius: '14px',
            padding: '24px',
          }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '17px', color: '#0F274D' }}>Reset Platform Password</h3>
            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#475569' }}>
              {fpStep === 1 ? 'Enter your registered platform email to receive an OTP.' : 'Enter the OTP and choose a new password.'}
            </p>
            {fpStep === 1 ? (
              <form onSubmit={handleSendOtp}>
                <input
                  type="email"
                  required
                  value={fpEmail}
                  onChange={(e) => setFpEmail(e.target.value)}
                  placeholder="Registered email"
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', marginBottom: '14px', boxSizing: 'border-box' }}
                />
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setForgotOpen(false)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#fff', cursor: 'pointer' }}>Cancel</button>
                  <button type="submit" disabled={fpBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#14376E', color: '#fff', cursor: 'pointer' }}>
                    {fpBusy ? 'Sending...' : 'Send OTP'}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleResetPassword}>
                <input
                  type="text"
                  required
                  value={fpOtp}
                  onChange={(e) => setFpOtp(e.target.value)}
                  placeholder="Enter OTP"
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', marginBottom: '10px', boxSizing: 'border-box' }}
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={fpNewPwd}
                  onChange={(e) => setFpNewPwd(e.target.value)}
                  placeholder="New password (min 6 chars)"
                  style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #CBD5E1', marginBottom: '14px', boxSizing: 'border-box' }}
                />
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                  <button type="button" onClick={() => setForgotOpen(false)} style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #CBD5E1', background: '#fff', cursor: 'pointer' }}>Cancel</button>
                  <button type="submit" disabled={fpBusy} style={{ padding: '8px 16px', borderRadius: '8px', border: 'none', background: '#14376E', color: '#fff', cursor: 'pointer' }}>
                    {fpBusy ? 'Resetting...' : 'Reset Password'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
