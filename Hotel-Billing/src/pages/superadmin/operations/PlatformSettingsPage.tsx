import React, { useEffect, useState } from 'react';
import { Save, ShieldAlert, LayoutGrid } from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { useToast } from '../../../context/ToastContext';
import { saCardStyle, saInputStyle, saPrimaryBtn, saSecondaryBtn } from '../components/SuperAdminUI';
import { TwoFactorSettingsCard } from '../../../components/TwoFactorSettingsCard';

const SECTION_LABELS: Record<string, string> = {
  GENERAL: 'Platform Identity & General',
  SUBSCRIPTION: 'Subscription & Trial Policy',
  GST: 'GST & Tax Settings',
  NOTIFICATION: 'Notification Channels',
  SECURITY: 'Security & Lockout Policy',
  MAINTENANCE: 'Platform Maintenance Mode',
};

const SHORT_TABS: Record<string, string> = {
  GENERAL: 'General',
  SUBSCRIPTION: 'Subscription',
  GST: 'GST & Tax',
  NOTIFICATION: 'Notifications',
  SECURITY: 'Security',
  MAINTENANCE: 'Maintenance',
};

const SECTION_ORDER = ['GENERAL', 'SUBSCRIPTION', 'GST', 'NOTIFICATION', 'SECURITY', 'MAINTENANCE'];

export const PlatformSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const [settings, setSettings] = useState<any[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<string>('GENERAL');
  const [saving, setSaving] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await superAdminApi.get('/superadmin/settings');
      const list = res.data?.data || [];
      setSettings(list);
      const map: Record<string, string> = {};
      list.forEach((s: any) => {
        map[s.settingKey] = s.settingValue || '';
      });
      setValues(map);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to load settings');
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveSection = async (sectionKey?: string) => {
    setSaving(true);
    try {
      const targetItems = (sectionKey
        ? settings.filter((s) => s.section === sectionKey && s.section !== 'BACKUP')
        : settings.filter((s) => SECTION_ORDER.includes(s.section) && s.section !== 'PAYMENT' && s.section !== 'BACKUP')
      ).filter((s) => s.settingKey !== 'security.require_2fa_superadmin');
      const entries = targetItems.map((s) => ({
        settingKey: s.settingKey,
        settingValue: values[s.settingKey] ?? '',
      }));
      const res = await superAdminApi.put('/superadmin/settings', { settings: entries });
      const list = res.data?.data || [];
      setSettings(list);
      const map: Record<string, string> = {};
      list.forEach((s: any) => {
        map[s.settingKey] = s.settingValue || '';
      });
      setValues(map);
      showToast('success', sectionKey ? `Saved ${SECTION_LABELS[sectionKey] || sectionKey}` : 'Saved all platform settings');
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || 'Failed to save settings (SUPER_ADMIN required)');
    } finally {
      setSaving(false);
    }
  };

  const visibleSections = activeTab === 'ALL' ? SECTION_ORDER : [activeTab];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D' }}>
            Platform Settings
          </h1>
        </div>
        {activeTab === 'ALL' && (
          <button type="button" disabled={saving} style={saPrimaryBtn} onClick={() => handleSaveSection()}>
            <Save size={15} /> Save All Sections
          </button>
        )}
      </div>

      {/* Settings Navigation Bar */}
      <div
        style={{
          ...saCardStyle,
          padding: '12px 14px',
          display: 'flex',
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          {SECTION_ORDER.map((sec) => {
            const isActive = activeTab === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => setActiveTab(sec)}
                style={{
                  ...(isActive ? saPrimaryBtn : saSecondaryBtn),
                  padding: '8px 14px',
                  fontSize: '13.5px',
                  whiteSpace: 'nowrap',
                }}
              >
                {sec === 'MAINTENANCE' && <ShieldAlert size={14} color={isActive ? '#FFFFFF' : '#D97706'} />}
                <span>{SHORT_TABS[sec] || sec}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setActiveTab('ALL')}
          style={{
            ...(activeTab === 'ALL' ? saPrimaryBtn : saSecondaryBtn),
            padding: '8px 14px',
            fontSize: '13.5px',
            whiteSpace: 'nowrap',
          }}
        >
          <LayoutGrid size={14} /> All Sections
        </button>
      </div>

      {/* Grid of Selected or All Sections */}
      <div
        className={activeTab === 'ALL' ? 'sa-grid-2' : undefined}
        style={{
          display: activeTab === 'ALL' ? undefined : 'grid',
          gridTemplateColumns: activeTab === 'ALL' ? undefined : '1fr',
          gap: '16px',
          alignItems: 'start',
        }}
      >
        {visibleSections.map((sec) => {
          const items = settings.filter((s) => s.section === sec && s.settingKey !== 'security.require_2fa_superadmin');
          if (items.length === 0) return null;
          return (
            <div key={sec} style={{ ...saCardStyle, padding: '20px 22px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #E2E8F0', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {sec === 'MAINTENANCE' && <ShieldAlert size={17} color="#D97706" />}
                  <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0F274D' }}>
                    {SECTION_LABELS[sec] || sec}
                  </h2>
                </div>
                <button type="button" disabled={saving} style={saPrimaryBtn} onClick={() => handleSaveSection(sec)}>
                  <Save size={15} /> Save Section
                </button>
              </div>

              <div
                className={sec === 'SECURITY' ? undefined : 'sa-grid-2'}
                style={
                  sec === 'SECURITY'
                    ? {
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                        gap: '16px',
                        alignItems: 'start',
                      }
                    : { alignItems: 'start' }
                }
              >
                {items.map((item) => {
                  return (
                    <div key={item.settingKey} style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <label style={{ display: 'block', fontSize: '13px', fontWeight: 600, color: '#334155' }}>
                        {item.settingKey}
                        {item.isSecret && (
                          <span style={{ marginLeft: '6px', fontSize: '12px', fontWeight: 600, color: '#14376E' }}>
                            {item.hasSecretValue ? '(Encrypted • Enter new value to rotate)' : '(Not set)'}
                          </span>
                        )}
                      </label>
                      <input
                        type={item.isSecret ? 'password' : 'text'}
                        style={saInputStyle}
                        value={values[item.settingKey] ?? ''}
                        onChange={(e) => setValues({ ...values, [item.settingKey]: e.target.value })}
                      />
                      {item.description && (
                        <div style={{ fontSize: '12.5px', color: '#64748B', lineHeight: 1.4 }}>{item.description}</div>
                      )}
                    </div>
                  );
                })}
              </div>
              {sec === 'SECURITY' && (
                <div style={{ marginTop: '18px' }}>
                  <TwoFactorSettingsCard apiClient={superAdminApi} compact />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
