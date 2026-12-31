import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import apiClient from '../services/apiClient';
import { toast } from '../services/cafeToastService';
import { COLORS, RADIUS, SPACING } from '../theme/cafeTheme';

interface TwoFactorStatus {
  twoFactorEnabled: boolean;
  mandatory: boolean;
  method: string;
  hasValidEmail: boolean;
  email?: string | null;
  maskedEmail?: string | null;
}

export const TwoFactorMobileCard: React.FC = () => {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [setupEmail, setSetupEmail] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [maskedTarget, setMaskedTarget] = useState('');

  const [showDisable, setShowDisable] = useState(false);
  const [disablePassword, setDisablePassword] = useState('');

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res: any = await apiClient.get('/account/2fa/status');
      const d = res?.data?.data;
      if (d) {
        setStatus(d);
        if (d.email) setSetupEmail(d.email);
      }
    } catch {
      // ignore offline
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
      const payload =
        !status?.hasValidEmail && setupEmail.trim() ? { email: setupEmail.trim() } : {};
      const res: any = await apiClient.post('/account/2fa/send-setup-otp', payload);
      const masked = res?.data?.data?.maskedEmail || status?.maskedEmail || setupEmail.trim();
      setMaskedTarget(masked);
      setOtpSent(true);
      setOtpCode('');
      toast.saved(res?.data?.message || `Verification code sent to ${masked}`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to send verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyEnable = async () => {
    if (!/^\d{6}$/.test(otpCode.trim())) {
      toast.warning('Please enter the 6-digit verification code from your email.');
      return;
    }
    setBusy(true);
    try {
      const res: any = await apiClient.post('/account/2fa/enable', { otp: otpCode.trim() });
      toast.saved(res?.data?.message || '2-Step Verification enabled!');
      setOtpSent(false);
      setOtpCode('');
      await loadStatus();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Invalid verification code.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    if (!disablePassword.trim()) {
      toast.warning('Enter current password to disable 2-Step Verification.');
      return;
    }
    setBusy(true);
    try {
      const res: any = await apiClient.post('/account/2fa/disable', {
        password: disablePassword,
      });
      toast.saved(res?.data?.message || '2-Step Verification disabled.');
      setShowDisable(false);
      setDisablePassword('');
      await loadStatus();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Failed to disable 2FA.');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !status) {
    return (
      <View style={styles.card}>
        <Text style={styles.desc}>Loading 2-Step Verification status...</Text>
      </View>
    );
  }

  const enabled = Boolean(status?.twoFactorEnabled);
  const mandatory = Boolean(status?.mandatory);

  return (
    <View
      style={[
        styles.card,
        {
          borderColor: enabled ? '#86EFAC' : COLORS.border,
          backgroundColor: enabled ? '#F0FDF4' : COLORS.surface,
        },
      ]}
    >
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <View style={styles.titleRow}>
            <Feather name="shield" size={16} color={enabled ? COLORS.success : COLORS.primary} />
            <Text style={styles.title}>2-Step Verification (Email OTP)</Text>
          </View>
          <Text style={styles.desc}>
            {mandatory
              ? `Mandatory active: 6-digit OTP sent to ${status?.maskedEmail || 'registered email'} on login.`
              : enabled
              ? `Active: login OTPs sent to ${status?.maskedEmail || 'registered email'}.`
              : 'Optional security: receive a 6-digit OTP by email when logging in.'}
          </Text>
        </View>
        <View
          style={[
            styles.badge,
            { backgroundColor: enabled ? '#DCFCE7' : COLORS.subtle },
          ]}
        >
          <Text style={[styles.badgeText, { color: enabled ? '#166534' : COLORS.textSecondary }]}>
            {mandatory ? 'MANDATORY' : enabled ? 'ENABLED' : 'OFF'}
          </Text>
        </View>
      </View>

      {!mandatory && !enabled && !status?.hasValidEmail && !otpSent && (
        <View style={{ marginTop: 10 }}>
          <Text style={styles.label}>Email Address for 2FA Codes</Text>
          <TextInput
            value={setupEmail}
            onChangeText={setSetupEmail}
            placeholder="owner@cafe.com"
            placeholderTextColor={COLORS.textPlaceholder}
            autoCapitalize="none"
            keyboardType="email-address"
            style={styles.input}
          />
        </View>
      )}

      {!mandatory && !enabled && !otpSent && (
        <TouchableOpacity
          style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
          disabled={busy}
          onPress={handleSendSetupOtp}
        >
          {busy ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Enable 2-Step Verification</Text>
          )}
        </TouchableOpacity>
      )}

      {otpSent && !enabled && (
        <View style={styles.subBox}>
          <Text style={styles.label}>Enter 6-digit code sent to {maskedTarget}</Text>
          <TextInput
            value={otpCode}
            onChangeText={(t) => setOtpCode(t.replace(/\D/g, ''))}
            maxLength={6}
            keyboardType="number-pad"
            placeholder="000000"
            placeholderTextColor={COLORS.textPlaceholder}
            style={[styles.input, { letterSpacing: 4, fontWeight: '700' }]}
          />
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.primaryBtn, { flex: 1, marginTop: 0 }]} disabled={busy} onPress={handleVerifyEnable}>
              <Text style={styles.primaryBtnText}>Verify & Enable</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secBtn} disabled={busy} onPress={handleSendSetupOtp}>
              <Text style={styles.secBtnText}>Resend</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secBtn} onPress={() => { setOtpSent(false); setOtpCode(''); }}>
              <Text style={styles.secBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {!mandatory && enabled && !showDisable && (
        <TouchableOpacity style={[styles.secBtn, { marginTop: 10, alignSelf: 'flex-start' }]} onPress={() => setShowDisable(true)}>
          <Text style={styles.secBtnText}>Disable 2FA</Text>
        </TouchableOpacity>
      )}

      {showDisable && enabled && !mandatory && (
        <View style={styles.subBox}>
          <Text style={styles.label}>Current Password Required to Disable 2FA</Text>
          <TextInput
            value={disablePassword}
            onChangeText={setDisablePassword}
            secureTextEntry
            placeholder="Enter password"
            placeholderTextColor={COLORS.textPlaceholder}
            style={styles.input}
          />
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.dangerBtn, { flex: 1 }]} disabled={busy} onPress={handleDisable}>
              <Text style={styles.primaryBtnText}>Confirm Disable</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secBtn} onPress={() => { setShowDisable(false); setDisablePassword(''); }}>
              <Text style={styles.secBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    borderWidth: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  title: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  desc: {
    fontSize: 11.5,
    lineHeight: 16.5,
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    backgroundColor: '#FFFFFF',
  },
  subBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  btnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    marginTop: 10,
    backgroundColor: COLORS.primary,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  dangerBtn: {
    backgroundColor: COLORS.error,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: RADIUS.md,
    alignItems: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  secBtn: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.canvas,
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: RADIUS.md,
  },
  secBtnText: {
    color: COLORS.textPrimary,
    fontSize: 12,
    fontWeight: '700',
  },
});
