import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Palette,
  Building2,
  Save,
  CheckCircle2,
  Image as ImageIcon,
  Upload,
  Check,
  User,
  Phone,
  Mail,
  MapPin,
  Sparkles,
  Trash2,
  RotateCcw,
  Store,
  Sun,
  Moon,
  Landmark,
  KeyRound,
  Download,
  FileSpreadsheet,
  FileText,
  Send,
  Award,
  Zap,
} from 'lucide-react';
import { useCafeLanguage } from '../cafe/useCafeLanguage';
import { BankDetailsSection } from '../cafe/settings/BankDetailsSection';
import { LegalPrivacyTab } from '../cafe/settings/LegalPrivacyTab';
import { PasswordModal } from '../cafe/settings/PasswordModal';
import { cafeService, DEFAULT_CAFE_SETTINGS } from '../services/cafeService';
import { api } from '../services/api';
import { useToast } from '../context/ToastContext';
import {
  compileCafeOperationsBackupData,
  exportCafeOperationsBackupCsv,
  exportCafeOperationsBackupPdf,
} from '../utils/cafeOperationsBackup';
import type { CafeSettingsConfig } from '../types';
import './ownerStyles.css';

export type ThemeMode = 'light' | 'dark';

interface BrandTheme {
  id: string;
  name: string;
  accentColor: string;
  bgDark: string;
  description: string;
}

const BRAND_THEME: BrandTheme = {
  id: 'amber_coffee',
  name: 'Specialty Coffee Amber',
  accentColor: '#C18553',
  bgDark: '#2D1B11',
  description: 'Warm roasted coffee & artisanal barista aesthetic',
};

export const OwnerSettingsModule: React.FC = () => {
  const navigate = useNavigate();
  const { business, user, selectedBranchId } = useAuth();
  const { showToast } = useToast();
  const { tr } = useCafeLanguage();
  const [activeSection, setActiveSection] = useState<'general' | 'bank' | 'plans'>('general');
  const [bankSettingsForm, setBankSettingsForm] = useState<CafeSettingsConfig>(DEFAULT_CAFE_SETTINGS);
  const [isSavingBank, setIsSavingBank] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [exportingBackupFormat, setExportingBackupFormat] = useState<'pdf' | 'csv' | null>(null);
  const [backupEmailSending, setBackupEmailSending] = useState(false);

  const handlePasswordSubmit = async (_currentPass: string, newPass: string) => {
    localStorage.setItem('cafe_terminal_pin', newPass);
    showToast('success', 'Terminal security password updated successfully!');
  };

  const handleExportBackup = async (format: 'pdf' | 'csv') => {
    if (exportingBackupFormat) return;
    setExportingBackupFormat(format);
    try {
      showToast('info', `Compiling all cafe operations data for ${format.toUpperCase()} backup...`);
      const backupData = await compileCafeOperationsBackupData({
        formSettings: bankSettingsForm,
        user: user ?? undefined,
        business: business ?? undefined,
        branchId: selectedBranchId ?? user?.branchId ?? undefined,
      });
      if (format === 'pdf') exportCafeOperationsBackupPdf(backupData);
      else exportCafeOperationsBackupCsv(backupData);
      showToast('success', `${format.toUpperCase()} backup downloaded successfully!`);
    } catch (err: any) {
      showToast('error', err?.message || `Failed to export ${format.toUpperCase()} backup`);
    } finally {
      setExportingBackupFormat(null);
    }
  };

  const handleTriggerDailyBackupEmail = async () => {
    if (backupEmailSending) return;
    setBackupEmailSending(true);
    showToast('info', 'Compiling daily reports and dispatching backup emails with PDF & Excel attachments...');
    try {
      const res = await api.post('/cafe/reports/daily-backup/trigger');
      const data = res.data?.data;
      const successCount = data?.sentCount ?? 1;
      showToast('success', `Daily Backup & Report successfully sent to ${successCount} user(s) with PDF and Excel attachments!`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to dispatch backup emails.');
    } finally {
      setBackupEmailSending(false);
    }
  };

  const deriveCity = () => {
    if (business?.city) return business.city;
    if (business?.address && business.address.includes(',')) {
      return business.address.split(',').pop()?.trim() || '';
    }
    return '';
  };

  // Profile Details State
  const [profile, setProfile] = useState(() => ({
    brandName: business?.name || 'Cafe & Roastery',
    ownerName: business?.ownerName || user?.fullName || 'Business Owner',
    phone: business?.phone || user?.phone || '',
    email: business?.contactEmail || user?.email || '',
    address: business?.address || '',
    city: deriveCity(),
    logo: '',
  }));

  // Fixed Brand Theme & Mode State
  const selectedThemeId = BRAND_THEME.id;
  const customAccent = BRAND_THEME.accentColor;
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [saved, setSaved] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  // Initial reference to detect unsaved changes or reset
  const [initialState, setInitialState] = useState<{
    profile: typeof profile;
    themeMode: ThemeMode;
  } | null>(null);

  // Helper to resolve and apply theme mode attribute
  const applyThemeMode = (mode: ThemeMode) => {
    document.documentElement.setAttribute('data-theme', mode);
  };

  // Load existing settings on mount
  useEffect(() => {
    try {
      let loadedProfile = {
        brandName: business?.name || 'Cafe & Roastery',
        ownerName: business?.ownerName || user?.fullName || 'Business Owner',
        phone: business?.phone || user?.phone || '',
        email: business?.contactEmail || user?.email || '',
        address: business?.address || '',
        city: deriveCity(),
        logo: '',
      };

      const rawProfile = localStorage.getItem('ajalkar_owner_profile');
      if (rawProfile) {
        const parsed = JSON.parse(rawProfile);
        const sameBusiness = Boolean(parsed.businessId) && (!business?.id || Number(parsed.businessId) === Number(business.id));
        if (sameBusiness) {
          loadedProfile = {
            ...loadedProfile,
            ...parsed,
            brandName: (parsed.brandName && parsed.brandName !== 'Cafe & Roastery') ? parsed.brandName : loadedProfile.brandName,
            ownerName: (parsed.ownerName && parsed.ownerName !== 'Business Owner') ? parsed.ownerName : loadedProfile.ownerName,
            phone: parsed.phone || loadedProfile.phone,
            email: parsed.email || loadedProfile.email,
            address: (parsed.address && parsed.address !== 'Primary Location') ? parsed.address : loadedProfile.address,
            city: parsed.city || loadedProfile.city,
          };
        }
      } else if (business?.name) {
        loadedProfile.brandName = business.name;
      }
      setProfile(loadedProfile);

      let loadedThemeMode: ThemeMode = 'light';

      const rawTheme = localStorage.getItem('ajalkar_owner_theme');
      if (rawTheme) {
        const parsedTheme = JSON.parse(rawTheme);
        if (parsedTheme.themeMode === 'dark') loadedThemeMode = 'dark';
      }

      setThemeMode(loadedThemeMode);

      document.documentElement.style.setProperty('--owner-theme-accent', BRAND_THEME.accentColor);
      applyThemeMode(loadedThemeMode);

      setInitialState({
        profile: loadedProfile,
        themeMode: loadedThemeMode,
      });
    } catch (e) {
      console.error('Failed to load owner settings from storage', e);
    }
  }, [business, user]);

  useEffect(() => {
    let mounted = true;
    cafeService
      .getSettings()
      .then((cfg) => {
        if (mounted && cfg) {
          setBankSettingsForm(cfg);
          if (cfg.logo) {
            setProfile((prev) => ({ ...prev, logo: cfg.logo || '' }));
            setInitialState((prev) => (prev ? { ...prev, profile: { ...prev.profile, logo: cfg.logo || '' } } : prev));
          }
        }
      })
      .catch(() => {});

    const handleSettingsUpdated = (e: any) => {
      if (mounted && e?.detail) {
        setBankSettingsForm(e.detail);
        if (e.detail.logo !== undefined) {
          setProfile((prev) => ({ ...prev, logo: e.detail.logo || '' }));
        }
      }
    };
    window.addEventListener('cafe_settings_updated', handleSettingsUpdated);
    return () => {
      mounted = false;
      window.removeEventListener('cafe_settings_updated', handleSettingsUpdated);
    };
  }, []);

  const handleSaveBankSettings = async (customForm?: CafeSettingsConfig) => {
    const targetForm = customForm || bankSettingsForm;
    setIsSavingBank(true);
    try {
      const bankPatch: Partial<CafeSettingsConfig> = {
        bankName: targetForm.bankName || '',
        accountHolderName: targetForm.accountHolderName || '',
        accountNumber: targetForm.accountNumber || '',
        ifscCode: targetForm.ifscCode || '',
        upiId: targetForm.upiId || '',
        bankPhoneNumber: targetForm.bankPhoneNumber || '',
      };
      const updated = await cafeService.saveSettings(targetForm, bankPatch);
      setBankSettingsForm(updated);
      window.dispatchEvent(new CustomEvent('cafe_settings_updated', { detail: updated }));
    } finally {
      setIsSavingBank(false);
    }
  };

  // Handle Logo Image Upload
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        alert('File size exceeds 2MB limit. Please upload a smaller image.');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const base64 = reader.result as string;
        setProfile((prev) => ({ ...prev, logo: base64 }));
        setIsDirty(true);
      };
      reader.readAsDataURL(file);
    }
  };

  // Instant Live Theme Mode (Light / Dark) Selection
  const handleSelectThemeMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    applyThemeMode(mode);
    window.dispatchEvent(new Event('owner_theme_updated'));
    setIsDirty(true);
  };

  // Reset to saved state
  const handleReset = () => {
    if (initialState) {
      setProfile(initialState.profile);
      setThemeMode(initialState.themeMode);
      applyThemeMode(initialState.themeMode);
      document.documentElement.style.setProperty('--owner-theme-accent', BRAND_THEME.accentColor);
      window.dispatchEvent(new Event('owner_theme_updated'));
      setIsDirty(false);
    }
  };

  // Save Settings permanently
  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    try {
      localStorage.setItem('ajalkar_owner_profile', JSON.stringify({ ...profile, businessId: business?.id }));
      localStorage.setItem(
        'ajalkar_owner_theme',
        JSON.stringify({
          themeId: BRAND_THEME.id,
          accentColor: BRAND_THEME.accentColor,
          themeMode: themeMode,
        })
      );

      if (bankSettingsForm) {
        try {
          const updated = await cafeService.saveSettings(
            { ...bankSettingsForm, logo: profile.logo },
            { logo: profile.logo }
          );
          setBankSettingsForm(updated);
          window.dispatchEvent(new CustomEvent('cafe_settings_updated', { detail: updated }));
        } catch (syncErr) {
          console.warn('Could not sync logo to cafe settings:', syncErr);
        }
      }

      document.documentElement.style.setProperty('--owner-theme-accent', BRAND_THEME.accentColor);
      applyThemeMode(themeMode);
      window.dispatchEvent(new Event('owner_profile_updated'));
      window.dispatchEvent(new Event('owner_theme_updated'));

      setInitialState({
        profile: { ...profile },
        themeMode: themeMode,
      });
      setIsDirty(false);
      showToast('success', tr('Settings Saved Successfully!'));
    } catch (err) {
      console.error('Failed to save settings', err);
      showToast('error', 'Failed to save settings locally');
    }
  };

  return (
    <div className="owner-container">
      {/* Executive Header */}
      <div className="owner-header">
        <div className="owner-title-group">
          <div
            className="owner-icon-badge"
            style={{
              backgroundColor: `${customAccent}15`,
              borderColor: `${customAccent}40`,
              color: customAccent,
            }}
          >
            <Palette size={22} />
          </div>
          <div>
            <h1>{tr('Appearance & Theme')}</h1>
          </div>
        </div>

        {activeSection === 'general' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {isDirty && (
              <button
                type="button"
                onClick={handleReset}
                className="btn-owner-secondary"
                title="Discard unsaved changes"
              >
                <RotateCcw size={15} />
                <span>{tr('Reset')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleSubmit()}
              className="btn-owner-primary"
              style={{
                background: `linear-gradient(135deg, ${customAccent} 0%, #18181B 100%)`,
                boxShadow: `0 3px 10px ${customAccent}40`,
              }}
            >
              <Save size={16} />
              <span>{tr('Save Changes')}</span>
            </button>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>

      {/* Main 2-Column Balanced Grid */}
      <div className="owner-settings-grid">
        {/* ================= COLUMN 1: CAFE PROFILE DETAILS ================= */}
        <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-header-left">
              <div
                className="settings-card-header-icon"
                style={{
                  backgroundColor: `${customAccent}15`,
                  color: customAccent,
                }}
              >
                <Building2 size={20} />
              </div>
              <div>
                <h3 className="settings-card-title">{tr('Cafe Profile Details')}</h3>
              </div>
            </div>
          </div>

          <div className="settings-card-body">
            <form onSubmit={handleSubmit}>
              {/* Brand Logo Upload Box */}
              <div className="settings-logo-upload-box">
                <div className="settings-logo-preview-frame">
                  {profile.logo ? (
                    <img
                      src={profile.logo}
                      alt="Brand Logo"
                      className="settings-logo-preview-img"
                    />
                  ) : (
                    <ImageIcon size={30} color="#94A3B8" />
                  )}
                </div>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <label
                      className="btn-owner-secondary"
                      style={{
                        margin: 0,
                        cursor: 'pointer',
                        padding: '8px 14px',
                        fontSize: '0.82rem',
                      }}
                    >
                      <Upload size={14} />
                      <span>{profile.logo ? 'Change Logo' : 'Upload Brand Logo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        style={{ display: 'none' }}
                      />
                    </label>

                    {profile.logo && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfile((prev) => ({ ...prev, logo: '' }));
                          setIsDirty(true);
                        }}
                        className="btn-owner-secondary"
                        style={{
                          fontSize: '0.80rem',
                          padding: '7px 12px',
                          color: '#DC2626',
                          borderColor: '#FECACA',
                        }}
                        title="Remove uploaded logo"
                      >
                        <Trash2 size={14} />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>

                  <div style={{ fontSize: '0.74rem', color: 'var(--owner-text-secondary)' }}>
                    Recommended: 256x256 PNG or SVG. Used in top header, invoice headers, and reports.
                  </div>
                </div>
              </div>

              {/* Business Name */}
              <div className="settings-field-group">
                <label className="settings-label">
                  <span>Business / Cafe Name</span>
                  <span style={{ color: '#EF4444', fontSize: '0.74rem' }}>*Required</span>
                </label>
                <div className="settings-input-wrapper">
                  <span className="settings-input-icon">
                    <Store size={16} />
                  </span>
                  <input
                    type="text"
                    className="settings-input"
                    value={profile.brandName}
                    onChange={(e) => {
                      setProfile({ ...profile, brandName: e.target.value });
                      setIsDirty(true);
                    }}
                    placeholder="e.g. AJALKAR Cafe & Bistro"
                    required
                  />
                </div>
              </div>

              {/* Username / Admin Name */}
              <div className="settings-field-group">
                <label className="settings-label">
                  <span>Username / Admin Name</span>
                  <span style={{ color: '#EF4444', fontSize: '0.74rem' }}>*Required</span>
                </label>
                <div className="settings-input-wrapper">
                  <span className="settings-input-icon">
                    <User size={16} />
                  </span>
                  <input
                    type="text"
                    className="settings-input"
                    value={profile.ownerName}
                    onChange={(e) => {
                      setProfile({ ...profile, ownerName: e.target.value });
                      setIsDirty(true);
                    }}
                    placeholder="e.g. Om Bharat More"
                    required
                  />
                </div>
              </div>

              {/* 2-Column Row: Phone & Email */}
              <div className="settings-form-row">
                <div className="settings-field-group" style={{ margin: 0 }}>
                  <label className="settings-label">Contact Phone Number</label>
                  <div className="settings-input-wrapper">
                    <span className="settings-input-icon">
                      <Phone size={15} />
                    </span>
                    <input
                      type="text"
                      className="settings-input"
                      value={profile.phone}
                      onChange={(e) => {
                        setProfile({ ...profile, phone: e.target.value });
                        setIsDirty(true);
                      }}
                      placeholder="e.g. 9876543210"
                    />
                  </div>
                </div>

                <div className="settings-field-group" style={{ margin: 0 }}>
                  <label className="settings-label">Email Address</label>
                  <div className="settings-input-wrapper">
                    <span className="settings-input-icon">
                      <Mail size={15} />
                    </span>
                    <input
                      type="email"
                      className="settings-input"
                      value={profile.email}
                      onChange={(e) => {
                        setProfile({ ...profile, email: e.target.value });
                        setIsDirty(true);
                      }}
                      placeholder="e.g. cafe@ajalkar.com"
                    />
                  </div>
                </div>
              </div>

              {/* 2-Column Row: Address & City */}
              <div className="settings-form-row" style={{ marginTop: '16px' }}>
                <div className="settings-field-group" style={{ margin: 0 }}>
                  <label className="settings-label">Business Address</label>
                  <div className="settings-input-wrapper">
                    <span className="settings-input-icon">
                      <MapPin size={15} />
                    </span>
                    <input
                      type="text"
                      className="settings-input"
                      value={profile.address}
                      onChange={(e) => {
                        setProfile({ ...profile, address: e.target.value });
                        setIsDirty(true);
                      }}
                      placeholder="Shop #, Street / Area, Landmark"
                    />
                  </div>
                </div>

                <div className="settings-field-group" style={{ margin: 0 }}>
                  <label className="settings-label">City</label>
                  <input
                    type="text"
                    className="settings-input settings-input-plain"
                    value={profile.city}
                    onChange={(e) => {
                      setProfile({ ...profile, city: e.target.value });
                      setIsDirty(true);
                    }}
                    placeholder="Pune"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>

        {/* ================= COLUMN 2: THEME & APPEARANCE + UPGRADE PLAN ================= */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div className="settings-card">
          <div className="settings-card-header">
            <div className="settings-card-header-left">
              <div
                className="settings-card-header-icon"
                style={{
                  backgroundColor: `${customAccent}15`,
                  color: customAccent,
                }}
              >
                <Sparkles size={20} />
              </div>
              <div>
                <h3 className="settings-card-title">Theme &amp; Appearance</h3>
              </div>
            </div>
          </div>

          <div className="settings-card-body">
            {/* 1. APPEARANCE MODE (LIGHT / DARK) */}
            <div style={{ marginBottom: '22px' }}>
              <label
                className="settings-label"
                style={{ marginBottom: '10px', fontSize: '0.84rem' }}
              >
                <span>Display Appearance Mode</span>
                <span style={{ fontSize: '0.72rem', color: customAccent, fontWeight: 700 }}>
                  {themeMode === 'dark' ? 'Dark Mode' : 'Light Mode'}
                </span>
              </label>

              <div className="theme-mode-grid">
                {/* Light Option */}
                <div
                  className={`theme-mode-card ${themeMode === 'light' ? 'active' : ''}`}
                  onClick={() => handleSelectThemeMode('light')}
                  style={{
                    borderColor: themeMode === 'light' ? customAccent : undefined,
                  }}
                >
                  {themeMode === 'light' && (
                    <div className="theme-mode-check-badge" style={{ backgroundColor: customAccent }}>
                      <Check size={11} strokeWidth={3} />
                    </div>
                  )}
                  <div
                    className="theme-mode-icon-box"
                    style={{
                      background: themeMode === 'light' ? `${customAccent}15` : 'var(--owner-bg-subtle)',
                      color: themeMode === 'light' ? customAccent : '#EAB308',
                    }}
                  >
                    <Sun size={18} />
                  </div>
                  <div className="theme-mode-name">Light</div>
                  <div className="theme-mode-caption">Daylight clear</div>
                </div>

                {/* Dark Option */}
                <div
                  className={`theme-mode-card ${themeMode === 'dark' ? 'active' : ''}`}
                  onClick={() => handleSelectThemeMode('dark')}
                  style={{
                    borderColor: themeMode === 'dark' ? customAccent : undefined,
                  }}
                >
                  {themeMode === 'dark' && (
                    <div className="theme-mode-check-badge" style={{ backgroundColor: customAccent }}>
                      <Check size={11} strokeWidth={3} />
                    </div>
                  )}
                  <div
                    className="theme-mode-icon-box"
                    style={{
                      background: themeMode === 'dark' ? `${customAccent}15` : 'var(--owner-bg-subtle)',
                      color: themeMode === 'dark' ? customAccent : '#818CF8',
                    }}
                  >
                    <Moon size={18} />
                  </div>
                  <div className="theme-mode-name">Dark</div>
                  <div className="theme-mode-caption">Obsidian night</div>
                </div>
              </div>
            </div>
          </div>
          </div>

          {/* Upgrade Plan & Subscription Card */}
          <div
            className="settings-card"
            style={{
              padding: '20px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '16px',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flex: 1, minWidth: '220px' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '10px',
                  backgroundColor: '#FEF3C7',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Award size={20} color="#B45309" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#332218' }}>
                  {tr('Upgrade Plan & Subscription')}
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.84rem', color: '#7B6252' }}>
                  {tr('Manage plan tiers, billing duration, and multi-branch licensing')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/owner/plans')}
              className="btn btn-primary"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                fontWeight: 700,
                borderRadius: '10px',
              }}
            >
              <Zap size={15} />
              <span>{tr('Upgrade Plan')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Terminal Manager PIN & Password + Auto Backup & Operations Export */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '20px' }}>
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid var(--owner-border, #EEDFCF)',
            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
            padding: '20px',
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            textAlign: 'left',
          }}
        >
          <div style={{ textAlign: 'left' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.94rem', color: 'var(--owner-text-primary, #1E293B)' }}>
              <KeyRound size={18} color="#C18553" />
              <span>Terminal Manager PIN &amp; Password</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--owner-text-secondary, #64748B)', marginTop: '3px' }}>
              Protects critical actions like deleting active orders, applying custom bill discounts, and voiding receipts.
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsPasswordModalOpen(true)}
            className="btn btn-secondary btn-sm"
            style={{ fontWeight: 700 }}
          >
            Change Password
          </button>
        </div>

        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid var(--owner-border, #EEDFCF)',
            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
            padding: '20px',
            display: 'flex',
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            textAlign: 'left',
          }}
        >
          <div style={{ textAlign: 'left' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 700, fontSize: '0.94rem', color: 'var(--owner-text-primary, #1E293B)' }}>
              <Download size={18} color="#059669" />
              <span>Auto Backup &amp; Operations Export</span>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--owner-text-secondary, #64748B)', marginTop: '3px' }}>
              Download a complete operations backup in PDF or CSV format (invoices, orders, payments, expenses, tables, menu, and GST reports).
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => handleExportBackup('csv')}
              disabled={exportingBackupFormat !== null}
              className="btn btn-secondary btn-sm"
              style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <FileSpreadsheet size={14} />
              <span>{exportingBackupFormat === 'csv' ? 'Exporting...' : 'Export CSV'}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportBackup('pdf')}
              disabled={exportingBackupFormat !== null}
              className="btn btn-primary btn-sm"
              style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <FileText size={14} />
              <span>{exportingBackupFormat === 'pdf' ? 'Generating...' : 'Export PDF'}</span>
            </button>
            <button
              type="button"
              onClick={handleTriggerDailyBackupEmail}
              disabled={backupEmailSending}
              className="btn btn-sm"
              style={{
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: '#F0FDF4',
                color: '#15803D',
                border: '1px solid #BBF7D0',
              }}
              title="Email PDF & XLSX backup to registered users"
            >
              <Send size={14} color="#16A34A" />
              <span>{backupEmailSending ? 'Dispatching Emails...' : 'Send Daily Backup Email Now'}</span>
            </button>
          </div>
        </div>
      </div>

        <BankDetailsSection
          form={bankSettingsForm}
          onChange={(patch) => setBankSettingsForm((prev) => ({ ...prev, ...patch }))}
          onSave={handleSaveBankSettings}
          isSaving={isSavingBank}
          canManage={true}
          isMultiUserNonAdmin={false}
          compactTop={true}
        />

        {/* Legal, Privacy & Account Deletion Section */}
        <div
          style={{
            background: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid var(--owner-border, #EEDFCF)',
            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.02)',
            padding: '20px',
            marginTop: '16px',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--owner-text-primary, #1E293B)', marginBottom: '4px' }}>
            Legal, Privacy &amp; Account Deletion
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--owner-text-secondary, #64748B)', marginBottom: '14px' }}>
            Access Privacy Policy, Terms &amp; Conditions, Subscription &amp; Refund Policies, or permanently delete/anonymize your account.
          </div>
          <LegalPrivacyTab compact={true} />
        </div>
      </div>

      <PasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        onSubmit={handlePasswordSubmit}
      />
    </div>
  );
};
