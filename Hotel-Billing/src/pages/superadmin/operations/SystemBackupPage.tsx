import React, { useState } from 'react';
import {
  FileSpreadsheet,
  FileText,
  Code2,
  Download,
} from 'lucide-react';
import { superAdminApi } from '../../../services/superAdminApi';
import { useToast } from '../../../context/ToastContext';
import { triggerDirectDownload } from '../../../utils/exportDownloadService';
import { saCardStyle } from '../components/SuperAdminUI';

export const SystemBackupPage: React.FC = () => {
  const { showToast } = useToast();
  const [downloading, setDownloading] = useState<'EXCEL' | 'PDF' | 'JSON' | null>(null);

  const handleDownloadFullBackup = async (format: 'EXCEL' | 'PDF' | 'JSON') => {
    setDownloading(format);
    try {
      const dateStamp = new Date().toISOString().slice(0, 10);
      const ext = format === 'EXCEL' ? 'xlsx' : format === 'PDF' ? 'pdf' : 'json';

      const res = await superAdminApi.get('/superadmin/backup/download', {
        params: { format },
        responseType: 'blob',
      });

      const rawContentType = res.headers?.['content-type'];
      const mimeType =
        typeof rawContentType === 'string' && rawContentType.trim()
          ? rawContentType
          : format === 'EXCEL'
            ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            : format === 'PDF'
              ? 'application/pdf'
              : 'application/json';

      const blob = new Blob([res.data], { type: mimeType });
      triggerDirectDownload(blob, `ajalkar-complete-backup-${dateStamp}.${ext}`);
      showToast('success', `${format} backup downloaded successfully`);
    } catch (err: any) {
      showToast('error', err?.response?.data?.message || err?.message || `${format} backup download failed`);
    } finally {
      setDownloading(null);
    }
  };

  const exportOptions = [
    {
      key: 'EXCEL' as const,
      title: 'Microsoft Excel (.xlsx)',
      subtitle: 'Complete multi-sheet export of all historical records',
      icon: FileSpreadsheet,
      iconColor: '#059669',
      iconBg: '#ECFDF5',
    },
    {
      key: 'PDF' as const,
      title: 'Detailed PDF Audit Report',
      subtitle: 'Full formatted PDF across all database modules from inception',
      icon: FileText,
      iconColor: '#DC2626',
      iconBg: '#FEF2F2',
    },
    {
      key: 'JSON' as const,
      title: 'Raw JSON Backup',
      subtitle: 'Complete structured JSON snapshot of all records',
      icon: Code2,
      iconColor: '#D97706',
      iconBg: '#FFFBEB',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '24px', fontWeight: 700, color: '#0F274D' }}>
            System &amp; Database Backup
          </h1>
          <div style={{ fontSize: '13.5px', color: '#64748B', marginTop: '3px' }}>
            Download complete historical database records directly to your computer in Excel, PDF, or JSON format.
          </div>
        </div>
      </div>

      {/* Direct File Download Card */}
      <div style={{ ...saCardStyle, padding: '20px' }}>
        <div style={{ marginBottom: '16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, color: '#0F274D' }}>
            <Download size={18} color="#14376E" /> Direct File Download
          </div>
        </div>

        <div className="sa-grid-3">
          {exportOptions.map((opt) => {
            const Icon = opt.icon;
            const busy = downloading === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={Boolean(downloading)}
                onClick={() => void handleDownloadFullBackup(opt.key)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '15px 16px',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  background: '#F8FAFC',
                  cursor: downloading ? 'not-allowed' : 'pointer',
                  textAlign: 'left',
                  opacity: downloading && !busy ? 0.65 : 1,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '10px',
                      background: opt.iconBg,
                      color: opt.iconColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={19} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#0F274D' }}>
                      {busy ? 'Downloading...' : opt.title}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#64748B', marginTop: '2px' }}>
                      {opt.subtitle}
                    </div>
                  </div>
                </div>
                <Download size={17} color="#64748B" style={{ flexShrink: 0 }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
