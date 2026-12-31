import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  FileText,
  CreditCard,
  RotateCcw,
  Ban,
  Trash2,
  ArrowLeft,
  CheckCircle2,
  AlertTriangle,
  Coffee,
  Printer,
  Search,
  Lock,
} from 'lucide-react';
import { ALL_LEGAL_DOCS, LEGAL_META, LegalDocument } from './legalContent';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getTabItem } from '../utils/tabSession';

const NAV_LINKS = [
  { to: '/privacy-policy', label: 'Privacy Policy', icon: ShieldCheck },
  { to: '/terms-and-conditions', label: 'Terms & Conditions', icon: FileText },
  { to: '/subscription-policy', label: 'Subscription Policy', icon: CreditCard },
  { to: '/refund-policy', label: 'Refund Policy', icon: RotateCcw },
  { to: '/cancellation-policy', label: 'Cancellation Policy', icon: Ban },
  { to: '/account-deletion', label: 'Account Deletion', icon: Trash2 },
];

const LegalShell: React.FC<{
  activePath: string;
  children: React.ReactNode;
}> = ({ activePath, children }) => {
  const navigate = useNavigate();
  const isLoggedIn = Boolean(getTabItem('ajalkar_token'));

  return (
    <div style={{ minHeight: '100vh', background: '#FAF7F2', color: '#2C1810', fontFamily: 'Inter, system-ui, -apple-system, sans-serif' }}>
      {/* Top Sticky Bar */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: '#FFFFFF',
          borderBottom: '1px solid #EEDFCF',
          padding: '12px 20px',
          boxShadow: '0 2px 10px rgba(44, 24, 16, 0.04)',
        }}
      >
        <div style={{ maxWidth: '1120px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #C18553, #8C5B3D)',
                color: '#FFFFFF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Coffee size={19} />
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '0.96rem', color: '#2C1810' }}>Ajalkar Cafe POS</div>
              <div style={{ fontSize: '0.72rem', color: '#7B6252' }}>Legal, Privacy &amp; Compliance Center</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => window.print()}
              className="no-print"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #EEDFCF',
                background: '#FAF7F2',
                color: '#4A3427',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Printer size={14} /> Print
            </button>
            <button
              type="button"
              onClick={() => navigate(isLoggedIn ? '/cafe/dashboard' : '/login?industry=cafe')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                background: '#8C5B3D',
                color: '#FFFFFF',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <ArrowLeft size={14} /> {isLoggedIn ? 'Back to App' : 'Sign In'}
            </button>
          </div>
        </div>

        {/* Sub-navigation Pills */}
        <nav
          aria-label="Legal Documents Navigation"
          style={{
            maxWidth: '1120px',
            margin: '10px auto 0',
            display: 'flex',
            gap: '8px',
            flexWrap: 'wrap',
          }}
        >
          {NAV_LINKS.map((item) => {
            const Icon = item.icon;
            const active = activePath === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '0.78rem',
                  fontWeight: active ? 700 : 600,
                  textDecoration: 'none',
                  border: active ? '1px solid #8C5B3D' : '1px solid #EEDFCF',
                  background: active ? '#8C5B3D' : '#FFFFFF',
                  color: active ? '#FFFFFF' : '#5E4234',
                }}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </header>

      <main style={{ maxWidth: '1120px', margin: '0 auto', padding: '26px 20px 60px' }}>{children}</main>

      <footer
        style={{
          borderTop: '1px solid #EEDFCF',
          background: '#FFFFFF',
          padding: '20px',
          textAlign: 'center',
          fontSize: '0.78rem',
          color: '#7B6252',
        }}
      >
        <div>
          © {new Date().getFullYear()} {LEGAL_META.companyName} • Grievance Contact: {LEGAL_META.grievanceEmail} • Support: {LEGAL_META.supportEmail}
        </div>
      </footer>
    </div>
  );
};

export const LegalDocumentPage: React.FC<{ docKey: keyof typeof ALL_LEGAL_DOCS }> = ({ docKey }) => {
  const doc: LegalDocument = ALL_LEGAL_DOCS[docKey];

  return (
    <LegalShell activePath={`/${doc.slug}`}>
      <div
        style={{
          background: '#FFFFFF',
          borderRadius: '18px',
          border: '1px solid #EEDFCF',
          padding: '28px',
          boxShadow: '0 6px 24px rgba(44, 24, 16, 0.05)',
        }}
      >
        <div
          style={{
            display: 'inline-block',
            padding: '4px 12px',
            borderRadius: '999px',
            background: '#FEF3C7',
            color: '#92400E',
            fontSize: '0.74rem',
            fontWeight: 700,
            marginBottom: '12px',
          }}
        >
          {doc.badge}
        </div>
        <h1 style={{ margin: '0 0 8px', fontSize: 'clamp(1.6rem, 3vw, 2.1rem)', fontWeight: 800, color: '#2C1810' }}>
          {doc.title}
        </h1>
        <p style={{ margin: '0 0 22px', fontSize: '0.95rem', color: '#5E4234', lineHeight: 1.65 }}>
          {doc.subtitle}
        </p>

        {/* Quick Table of Contents */}
        <div
          style={{
            background: '#FAF7F2',
            border: '1px solid #EEDFCF',
            borderRadius: '12px',
            padding: '14px 16px',
            marginBottom: '26px',
          }}
        >
          <div style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', color: '#8C5B3D', marginBottom: '8px' }}>
            Contents
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
            {doc.sections.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                style={{ fontSize: '0.82rem', color: '#4A3427', textDecoration: 'underline', fontWeight: 600 }}
              >
                {s.title}
              </a>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          {doc.sections.map((sec) => (
            <section key={sec.id} id={sec.id} style={{ scrollMarginTop: '115px', paddingBottom: '16px', borderBottom: '1px solid #F4ECE3' }}>
              <h2 style={{ margin: '0 0 8px', fontSize: '1.12rem', fontWeight: 800, color: '#2C1810' }}>
                {sec.title}
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} style={{ margin: '0 0 10px', fontSize: '0.92rem', color: '#3F2D24', lineHeight: 1.7 }}>
                  {p}
                </p>
              ))}
              {sec.bullets && sec.bullets.length > 0 && (
                <ul style={{ margin: '6px 0 0', paddingLeft: '20px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {sec.bullets.map((b, bIdx) => (
                    <li key={bIdx} style={{ fontSize: '0.9rem', color: '#3F2D24', lineHeight: 1.6 }}>
                      {b}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      </div>
    </LegalShell>
  );
};

export const AccountDeletionPage: React.FC = () => {
  const { user, logout } = useAuth();
  const isLoggedIn = Boolean(user && getTabItem('ajalkar_token'));

  const [mode, setMode] = useState<'SELF_SERVICE' | 'EXTERNAL_REQUEST'>(
    isLoggedIn ? 'SELF_SERVICE' : 'EXTERNAL_REQUEST'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [reason, setReason] = useState('');
  const [deleteBusiness, setDeleteBusiness] = useState(false);
  const [confirmUnderstand, setConfirmUnderstand] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<any>(null);

  const [lookupRef, setLookupRef] = useState('');
  const [lookupResult, setLookupResult] = useState<any>(null);
  const [lookupError, setLookupError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!confirmUnderstand) {
      setErrorMsg('Please confirm that you understand personal data deletion/anonymization and statutory GST invoice preservation.');
      return;
    }

    setSubmitting(true);
    try {
      if (isLoggedIn) {
        const res = await api.post('/account/delete', {
          password,
          reason,
          deleteBusiness,
          source: 'WEB_ACCOUNT_DELETION_PAGE',
        });
        setResult(res.data?.data || res.data);
        logout();
      } else if (mode === 'SELF_SERVICE') {
        const res = await api.post(
          '/public/account-deletion-request',
          {
            identifier: identifier.trim(),
            password,
            reason,
            deleteBusiness,
            source: 'PUBLIC_WEB_SELF_SERVICE',
          },
          { headers: { Authorization: '' } }
        );
        setResult(res.data?.data || res.data);
      } else {
        const res = await api.post(
          '/public/account-deletion-request',
          {
            identifier: identifier.trim(),
            reason,
            deleteBusiness,
            source: 'PUBLIC_WEB_REQUEST',
          },
          { headers: { Authorization: '' } }
        );
        setResult(res.data?.data || res.data);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Unable to process deletion request.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    setLookupResult(null);
    if (!lookupRef.trim()) return;
    try {
      const res = await api.get(`/public/account-deletion-status/${encodeURIComponent(lookupRef.trim())}`, {
        headers: { Authorization: '' },
      });
      setLookupResult(res.data?.data);
    } catch (err: any) {
      setLookupError(err?.response?.data?.message || 'Reference code not found.');
    }
  };

  return (
    <LegalShell activePath="/account-deletion">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '20px', alignItems: 'start' }}>
        {/* Left: Policy Explanation */}
        <div style={{ background: '#FFFFFF', borderRadius: '18px', border: '1px solid #EEDFCF', padding: '24px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', background: '#FEE2E2', color: '#991B1B', fontSize: '0.75rem', fontWeight: 700, marginBottom: '12px' }}>
            <Trash2 size={13} /> Google Play &amp; Apple App Store Compliant
          </div>
          <h1 style={{ margin: '0 0 10px', fontSize: '1.6rem', fontWeight: 800, color: '#2C1810' }}>
            Account &amp; Data Deletion Request
          </h1>
          <p style={{ margin: '0 0 16px', fontSize: '0.9rem', color: '#5E4234', lineHeight: 1.65 }}>
            Users of <strong>{LEGAL_META.appName}</strong> can permanently delete/anonymize their personal account data either directly with password verification or by submitting an external deletion request without signing in.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', fontSize: '0.86rem', color: '#3F2D24' }}>
            <div style={{ background: '#FAF7F2', border: '1px solid #EEDFCF', borderRadius: '10px', padding: '12px' }}>
              <strong style={{ color: '#2C1810' }}>Data Deleted / Anonymized Immediately:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.6 }}>
                <li>Personal name, email address, phone number, and login username.</li>
                <li>Active JWT &amp; refresh sessions (revoked immediately), passwords, and 2FA secrets.</li>
                <li>When Business Owner chooses full workspace deletion: business owner contact info, bank/UPI details, brand logo, uploaded menu photos, and active subscription status.</li>
              </ul>
            </div>

            <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: '10px', padding: '12px' }}>
              <strong style={{ color: '#92400E' }}>Data Retained Strictly for Statutory Law:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: '18px', lineHeight: 1.6 }}>
                <li>Issued GST bills, cafe payment totals, SaaS tax invoices, refund records, and immutable security audit logs are preserved for 6–8 years as mandated under India’s CGST Act (Section 36) &amp; Income Tax Act.</li>
              </ul>
            </div>
          </div>

          {/* Reference Lookup */}
          <form onSubmit={handleLookup} style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid #EEDFCF' }}>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#4A3427', marginBottom: '6px' }}>
              Check Existing Deletion Request Status
            </label>
            <div style={{ display: 'flex', gap: '8px' }}>
              <input
                type="text"
                placeholder="e.g. DEL-20261226-ABC123"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', border: '1px solid #D6C3B0', fontSize: '0.86rem' }}
              />
              <button
                type="submit"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '9px 14px', borderRadius: '8px', border: 'none', background: '#2C1810', color: '#FFFFFF', fontWeight: 700, fontSize: '0.82rem', cursor: 'pointer' }}
              >
                <Search size={14} /> Check
              </button>
            </div>
            {lookupError && <div style={{ color: '#DC2626', fontSize: '0.8rem', marginTop: '6px' }}>{lookupError}</div>}
            {lookupResult && (
              <div style={{ marginTop: '8px', padding: '10px', borderRadius: '8px', background: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: '0.82rem', color: '#065F46' }}>
                <strong>{lookupResult.referenceCode}</strong> — Status: <strong>{lookupResult.status}</strong> ({lookupResult.deletionScope})
              </div>
            )}
          </form>
        </div>

        {/* Right: Deletion Form */}
        <div style={{ background: '#FFFFFF', borderRadius: '18px', border: '1px solid #EEDFCF', padding: '24px' }}>
          {result ? (
            <div style={{ textAlign: 'center', padding: '18px 8px' }}>
              <CheckCircle2 size={46} color="#059669" style={{ margin: '0 auto 12px' }} />
              <h2 style={{ margin: '0 0 8px', fontSize: '1.25rem', fontWeight: 800, color: '#065F46' }}>
                {result.status === 'COMPLETED' ? 'Account Deleted & Anonymized' : 'Deletion Request Submitted'}
              </h2>
              <p style={{ fontSize: '0.9rem', color: '#3F2D24', lineHeight: 1.6 }}>
                {result.message}
              </p>
              <div style={{ marginTop: '14px', padding: '12px', borderRadius: '10px', background: '#FAF7F2', border: '1px solid #EEDFCF', fontSize: '0.85rem' }}>
                Reference Code: <strong style={{ fontFamily: 'monospace' }}>{result.referenceCode}</strong>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <h2 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#2C1810' }}>
                {isLoggedIn ? `Delete Signed-In Account (${user?.username})` : 'Submit Account Deletion'}
              </h2>

              {!isLoggedIn && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setMode('EXTERNAL_REQUEST')}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: mode === 'EXTERNAL_REQUEST' ? '1.5px solid #8C5B3D' : '1px solid #EEDFCF',
                      background: mode === 'EXTERNAL_REQUEST' ? '#FAF2EC' : '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    External Request (No Password)
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode('SELF_SERVICE')}
                    style={{
                      flex: 1,
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: mode === 'SELF_SERVICE' ? '1.5px solid #8C5B3D' : '1px solid #EEDFCF',
                      background: mode === 'SELF_SERVICE' ? '#FAF2EC' : '#FFFFFF',
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                    }}
                  >
                    Instant Deletion (Verify Password)
                  </button>
                </div>
              )}

              {!isLoggedIn && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
                    Registered Email, Username, or Mobile Number *
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. owner@cafe.com or username"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D6C3B0', boxSizing: 'border-box' }}
                  />
                </div>
              )}

              {(isLoggedIn || mode === 'SELF_SERVICE') && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
                    Account Password (Required for Instant Verification) *
                  </label>
                  <div style={{ position: 'relative' }}>
                    <Lock size={15} color="#7B6252" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your current password"
                      style={{ width: '100%', padding: '10px 12px 10px 36px', borderRadius: '8px', border: '1px solid #D6C3B0', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              )}

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.84rem', color: '#3F2D24', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={deleteBusiness}
                  onChange={(e) => setDeleteBusiness(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <span>
                  Also anonymize associated Cafe Business profile, branches, bank/UPI details, brand logo, and cancel active subscription (Business Owner / Single User accounts only).
                </span>
              </label>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, marginBottom: '5px' }}>
                  Reason (Optional)
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Optional reason for closing account..."
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #D6C3B0', boxSizing: 'border-box' }}
                />
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '0.84rem', color: '#991B1B', background: '#FEF2F2', border: '1px solid #FECACA', padding: '10px', borderRadius: '8px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={confirmUnderstand}
                  onChange={(e) => setConfirmUnderstand(e.target.checked)}
                  style={{ marginTop: '3px' }}
                />
                <span>
                  I understand this action cannot be undone, active sessions will end, and statutory GST/tax invoices remain retained under Indian law.
                </span>
              </label>

              {errorMsg && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#B91C1C', fontSize: '0.84rem', fontWeight: 600 }}>
                  <AlertTriangle size={15} /> {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                style={{
                  padding: '12px 16px',
                  borderRadius: '10px',
                  border: 'none',
                  background: '#DC2626',
                  color: '#FFFFFF',
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  cursor: submitting ? 'wait' : 'pointer',
                }}
              >
                {submitting ? 'Processing Deletion...' : (isLoggedIn || mode === 'SELF_SERVICE') ? 'Permanently Delete My Account' : 'Submit Deletion Request'}
              </button>
            </form>
          )}
        </div>
      </div>
    </LegalShell>
  );
};
