import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { CafeSettingsConfig, CafeTable as CafeTableEntity } from '../../types';
import { CafeTable as CafeDataTable, CafeBadge } from '../components';
import { Plus, Trash2, Download, Printer, Eye, X, ExternalLink } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTenant } from '../../hooks/useTenant';
import api from '../../services/api';
import {
  buildCommonMenuQrUrl,
  downloadTableQrPng,
  printTableQrCards,
  renderQrToSvgDataUrl,
  TableQrCardData,
} from '../../utils/qrCodeHelper';

interface TablesTabProps {
  form: CafeSettingsConfig;
  tables: CafeTableEntity[];
  onChange: (updates: Partial<CafeSettingsConfig>) => void;
  onAddTable: (number: string, capacity: number, section: string) => Promise<void>;
  onDeleteTable: (id: number, number: string) => Promise<void>;
  t: any;
}

export const TablesTab: React.FC<TablesTabProps> = ({
  form,
  tables,
  onChange,
  onAddTable,
  onDeleteTable,
  t,
}) => {
  const [newNumber, setNewNumber] = useState('');
  const [newCapacity, setNewCapacity] = useState(4);
  const [newSection, setNewSection] = useState('Main Hall');
  const [isCustomSection, setIsCustomSection] = useState(false);
  const [customSectionText, setCustomSectionText] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { user, business, selectedBranchId } = useAuth();
  const businessId = useTenant();
  const effectiveBranchId = selectedBranchId != null ? Number(selectedBranchId) : user?.branchId != null ? Number(user.branchId) : 1;

  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('ajalkar_qr_base_url') : null;
    if (saved) return saved;
    return typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173';
  });
  const [isQrPreviewOpen, setIsQrPreviewOpen] = useState(false);
  const [downloadingQr, setDownloadingQr] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const saved = localStorage.getItem('ajalkar_qr_base_url');
    if (saved) return;
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      api
        .get('/cafe/tables/qr-lan-host')
        .then((res) => {
          const lanIp = res.data?.lanIp;
          if (lanIp && lanIp !== 'localhost') {
            const port = window.location.port ? `:${window.location.port}` : '';
            setQrBaseUrl(`${window.location.protocol}//${lanIp}${port}`);
          }
        })
        .catch(() => {});
    }
  }, []);

  const handleQrBaseUrlChange = (val: string) => {
    setQrBaseUrl(val);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('ajalkar_qr_base_url', val);
    }
  };

  const cafeName = form.restaurantName || form.tradeName || business?.name || 'AJALKAR Cafe & Bistro';

  const commonQrCard = useMemo<TableQrCardData>(() => {
    return {
      isCommon: true,
      qrUrl: buildCommonMenuQrUrl(qrBaseUrl, businessId, effectiveBranchId),
      cafeName,
      logo: form.logo,
      branchName: user?.branchName,
    };
  }, [qrBaseUrl, businessId, effectiveBranchId, cafeName, form.logo, user?.branchName]);

  const commonQrThumb = useMemo(() => renderQrToSvgDataUrl(commonQrCard.qrUrl, 2), [commonQrCard.qrUrl]);

  const handleDownloadQr = async () => {
    setDownloadingQr(true);
    try {
      await downloadTableQrPng(commonQrCard);
    } finally {
      setDownloadingQr(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const finalNumber = newNumber.trim() || `${form.tablePrefix || 'T'}-${tables.length + 1}`;
    const finalSection = (isCustomSection ? customSectionText.trim() : newSection.trim()) || 'Main Hall';
    setIsSubmitting(true);
    try {
      await onAddTable(finalNumber, newCapacity, finalSection);
      setNewNumber('');
      setNewCapacity(form.defaultTableCapacity || 4);
      if (isCustomSection) {
        setIsCustomSection(false);
        setCustomSectionText('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
        <h3 className="settings-panel-title" style={{ margin: 0 }}>{t.tabTables || 'Floor, Zones & Table Layout'}</h3>

        {/* Single Common QR Widget in Top-Right Corner */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '10px',
            padding: '8px 12px',
            borderRadius: '12px',
            border: '1px solid var(--apple-border, #EEDFCF)',
            background: '#FFFDF9',
            boxShadow: '0 2px 8px rgba(51, 34, 24, 0.05)',
          }}
        >
          <button
            type="button"
            onClick={() => setIsQrPreviewOpen(true)}
            title="Preview Common Menu QR"
            style={{
              padding: '3px',
              borderRadius: '8px',
              border: '1px solid #E6D5C3',
              background: '#FFFFFF',
              cursor: 'pointer',
              display: 'inline-flex',
              flexShrink: 0,
            }}
          >
            <img src={commonQrThumb} alt="Common Cafe QR" style={{ width: '40px', height: '40px', display: 'block' }} />
          </button>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{ fontWeight: 800, fontSize: '0.8rem', color: '#332218', lineHeight: 1.2 }}>
              Common Table QR
            </span>
            <span style={{ fontSize: '0.68rem', color: '#8C6D58' }}>
              All Tables Menu Scan
            </span>
          </div>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: '4px' }}>
            <button
              type="button"
              onClick={() => setIsQrPreviewOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{ padding: '5px 8px', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              title="Preview & Configure URL"
            >
              <Eye size={13} />
            </button>
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={downloadingQr}
              className="btn btn-secondary btn-sm"
              style={{ padding: '5px 9px', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              title="Download Common QR PNG"
            >
              <Download size={13} />
              <span>Download</span>
            </button>
            <button
              type="button"
              onClick={() => printTableQrCards([commonQrCard])}
              className="btn btn-cafe btn-sm"
              style={{ padding: '5px 10px', fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: '4px', fontWeight: 700 }}
              title="Print Common QR"
            >
              <Printer size={13} />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>

      {/* Preferences Grid */}
      <div className="grid-2">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">{t.tablePrefixLabel || 'Table Identifier Prefix'}</label>
          <input
            type="text"
            className="input"
            value={form.tablePrefix || 'T'}
            onChange={(e) => onChange({ tablePrefix: e.target.value })}
            placeholder="e.g. T, Table"
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">{t.defaultCapacityLabel || 'Default Seating Capacity'}</label>
          <input
            type="number"
            min={1}
            max={20}
            className="input"
            value={form.defaultTableCapacity || 4}
            onChange={(e) => onChange({ defaultTableCapacity: Number(e.target.value) })}
          />
        </div>
      </div>

      {/* Quick Add Table Form */}
      <div
        style={{
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid var(--apple-border, #EEDFCF)',
          background: '#FFFFFF',
        }}
      >
        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#1E293B', marginBottom: '12px' }}>
          Add New Table to Floor
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            display: 'flex',
            gap: '12px',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: 1, minWidth: '130px' }}>
            <label className="form-label" style={{ fontSize: '0.74rem' }}>Table Number / Label</label>
            <input
              type="text"
              className="input"
              value={newNumber}
              onChange={(e) => setNewNumber(e.target.value)}
              placeholder={`e.g. ${form.tablePrefix || 'T'}-${tables.length + 1}`}
            />
          </div>

          <div style={{ width: '100px' }}>
            <label className="form-label" style={{ fontSize: '0.74rem' }}>Capacity</label>
            <input
              type="number"
              min={1}
              max={30}
              className="input"
              value={newCapacity}
              onChange={(e) => setNewCapacity(Number(e.target.value))}
            />
          </div>

          <div style={{ width: isCustomSection ? '210px' : '170px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label className="form-label" style={{ fontSize: '0.74rem' }}>Dining Section / Zone</label>
              {isCustomSection && (
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomSection(false);
                    setNewSection('Main Hall');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--cafe-primary, #934B2D)',
                    fontSize: '0.7rem',
                    cursor: 'pointer',
                    textDecoration: 'underline',
                    padding: 0,
                  }}
                >
                  Standard List
                </button>
              )}
            </div>
            {!isCustomSection ? (
              <select
                className="select"
                value={newSection}
                onChange={(e) => {
                  if (e.target.value === '__CUSTOM__') {
                    setIsCustomSection(true);
                    setCustomSectionText('');
                  } else {
                    setNewSection(e.target.value);
                  }
                }}
              >
                <option value="Main Hall">Main Hall</option>
                <option value="AC Section">AC Section</option>
                <option value="Terrace">Terrace / Balcony</option>
                <option value="Rooftop">Rooftop Lounge</option>
                <option value="Garden">Garden Area</option>
                <option value="Private Dining">Private Dining Room</option>
                <option value="__CUSTOM__">+ Custom Section...</option>
              </select>
            ) : (
              <input
                type="text"
                className="input"
                value={customSectionText}
                onChange={(e) => setCustomSectionText(e.target.value)}
                placeholder="e.g. 1st Floor, Balcony"
                autoFocus
              />
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="btn btn-cafe btn-sm"
            style={{ fontWeight: 700, height: '38px', padding: '0 16px' }}
          >
            <Plus size={15} />
            <span>Add Table</span>
          </button>
        </form>
      </div>

      {/* Existing Tables List Table */}
      <CafeDataTable<CafeTableEntity>
        data={tables}
        keyExtractor={(tbl) => tbl.id}
        minWidth="500px"
        pagination={{
          pageSize: 15,
          pageSizeOptions: [10, 20, 50],
        }}
        emptyMessage="No tables configured yet. Add your first table above."
        columns={[
          {
            key: 'tableNumber',
            header: 'Table No',
            render: (tbl) => <span style={{ fontWeight: 700 }}>{tbl.tableNumber}</span>,
          },
          {
            key: 'seatingCapacity',
            header: 'Seats',
            render: (tbl) => <span>{tbl.seatingCapacity} seats</span>,
          },
          {
            key: 'section',
            header: 'Dining Section / Zone',
            render: (tbl) => <span style={{ color: '#64748B' }}>{tbl.section || 'Main Hall'}</span>,
          },
          {
            key: 'status',
            header: 'Status',
            align: 'center',
            render: (tbl) => {
              const isAvail = tbl.status === 'AVAILABLE';
              return (
                <CafeBadge variant={isAvail ? 'success' : 'warning'} size="sm">
                  {tbl.status || 'AVAILABLE'}
                </CafeBadge>
              );
            },
          },
          {
            key: 'action',
            header: 'Action',
            align: 'right',
            render: (tbl) => {
              const isBusy = tbl.status === 'OCCUPIED' || tbl.status === 'BILLING';
              return (
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onDeleteTable(tbl.id, tbl.tableNumber)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: isBusy ? '#CBD5E1' : '#EF4444',
                    cursor: isBusy ? 'not-allowed' : 'pointer',
                    padding: '4px',
                  }}
                  title={isBusy ? 'Cannot delete occupied table' : 'Delete Table'}
                >
                  <Trash2 size={14} />
                </button>
              );
            },
          },
        ]}
      />

      {/* Common Menu QR Preview & URL Settings Modal (portaled to body for true viewport centering) */}
      {isQrPreviewOpen && typeof document !== 'undefined' && createPortal(
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsQrPreviewOpen(false);
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px',
          }}
        >
          <div
            style={{
              background: '#FFFFFF',
              borderRadius: '18px',
              maxWidth: '410px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              padding: '22px',
              textAlign: 'center',
              position: 'relative',
              border: '1px solid #EEDFCF',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.25)',
            }}
          >
            <button
              type="button"
              onClick={() => setIsQrPreviewOpen(false)}
              style={{ position: 'absolute', right: '14px', top: '14px', background: '#FAF0E6', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer' }}
            >
              <X size={16} color="#332218" />
            </button>

            {commonQrCard.logo && (
              <img src={commonQrCard.logo} alt={commonQrCard.cafeName} style={{ width: '56px', height: '56px', borderRadius: '12px', objectFit: 'cover', margin: '0 auto 8px', border: '1px solid #EEDFCF', display: 'block' }} />
            )}
            <div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#332218' }}>{commonQrCard.cafeName}</div>
            <div style={{ fontSize: '0.76rem', color: '#8C6D58', marginBottom: '14px' }}>
              Common Table QR · Customers choose their table &amp; order
            </div>
            <img
              src={renderQrToSvgDataUrl(commonQrCard.qrUrl, 3)}
              alt="Common Cafe Menu QR"
              style={{ width: '200px', height: '200px', margin: '0 auto 12px', display: 'block', border: '1px solid #EEDFCF', borderRadius: '12px' }}
            />

            <div style={{ textAlign: 'left', marginBottom: '12px' }}>
              <label className="form-label" style={{ fontSize: '0.7rem', marginBottom: '4px', display: 'block' }}>
                QR Menu Base URL (use LAN IP or domain for mobile scanning)
              </label>
              <input
                type="text"
                className="input"
                value={qrBaseUrl}
                onChange={(e) => handleQrBaseUrlChange(e.target.value)}
                placeholder="http://192.168.1.79:5173"
                style={{ fontSize: '0.78rem', padding: '7px 10px' }}
              />
            </div>

            <div style={{ fontSize: '0.68rem', color: '#64748B', wordBreak: 'break-all', marginBottom: '14px' }}>
              {commonQrCard.qrUrl}
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <a
                href={commonQrCard.qrUrl}
                target="_blank"
                rel="noreferrer"
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', textDecoration: 'none' }}
              >
                <ExternalLink size={13} />
                <span>Open</span>
              </a>
              <button
                type="button"
                onClick={handleDownloadQr}
                disabled={downloadingQr}
                className="btn btn-secondary btn-sm"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <Download size={13} />
                <span>Download</span>
              </button>
              <button
                type="button"
                onClick={() => printTableQrCards([commonQrCard])}
                className="btn btn-cafe btn-sm"
                style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
              >
                <Printer size={13} />
                <span>Print</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
