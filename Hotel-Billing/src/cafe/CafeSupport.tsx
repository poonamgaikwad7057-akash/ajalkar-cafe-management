import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Modal } from '../common/Modal';
import { CafePageHeader, CafeStatCard, CafeStatGrid, CafeTable } from './components';
import './Payments.css';

export interface SupportTicketReply {
  id: number;
  authorUserId?: number;
  authorName?: string;
  isInternalNote?: boolean;
  message: string;
  createdAt?: string;
}

export interface SupportTicketSummary {
  id: number;
  ticketNumber: string;
  businessId?: number;
  businessName?: string;
  branchId?: number;
  branchName?: string;
  subject: string;
  description: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT' | string;
  status: 'OPEN' | 'IN_PROGRESS' | 'WAITING_FOR_CUSTOMER' | 'RESOLVED' | 'CLOSED' | string;
  createdAt?: string;
  updatedAt?: string;
  replies?: SupportTicketReply[];
}

const PRIORITY_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  URGENT: { bg: '#F3EAE0', color: '#332218', border: '#C18553' },
  HIGH: { bg: '#FAF0E4', color: '#8C5B3D', border: '#DEC3AA' },
  MEDIUM: { bg: '#FAF5EF', color: '#7B6252', border: '#EEDFCF' },
  LOW: { bg: '#FAF5EF', color: '#7B6252', border: '#EEDFCF' },
};

const STATUS_STYLES: Record<string, { bg: string; color: string; border: string }> = {
  OPEN: { bg: '#FAF0E4', color: '#8C5B3D', border: '#DEC3AA' },
  IN_PROGRESS: { bg: '#F3EAE0', color: '#332218', border: '#C18553' },
  WAITING_FOR_CUSTOMER: { bg: '#FAF0E4', color: '#8C5B3D', border: '#DEC3AA' },
  RESOLVED: { bg: '#F3EAE0', color: '#332218', border: '#C18553' },
  CLOSED: { bg: '#FAF5EF', color: '#7B6252', border: '#EEDFCF' },
};

const formatDateTime = (iso?: string) => {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const CafeSupport: React.FC = () => {
  const { user, selectedBranchId } = useAuth();
  const activeBranchId = selectedBranchId ?? user?.branchId;
  const { showToast } = useToast();

  const [tickets, setTickets] = useState<SupportTicketSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [isNewModalOpen, setIsNewModalOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT'>('MEDIUM');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<SupportTicketSummary | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const cafeName = useMemo(() => {
    return (
      user?.businessName ||
      tickets.find((t) => t.businessName)?.businessName ||
      'Your Cafe'
    );
  }, [user?.businessName, tickets]);

  const loadTickets = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await api.get('/owner/support/tickets');
        const list: SupportTicketSummary[] = Array.isArray(res.data?.data) ? res.data.data : [];
        setTickets(list);
        setSelectedTicket((prev) =>
          prev ? list.find((item) => item.id === prev.id) || prev : null
        );
      } catch (err: any) {
        showToast('error', err?.message || 'Failed to load support tickets');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const stats = useMemo(() => {
    const total = tickets.length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length;
    const active = total - resolved;
    return { total, active, resolved };
  }, [tickets]);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim()) {
      showToast('error', 'Please enter both subject and issue description');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.post('/owner/support/tickets', {
        branchId: activeBranchId || undefined,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      const created = res.data?.data;
      showToast('success', `Ticket ${created?.ticketNumber || ''} submitted!`);
      setSubject('');
      setDescription('');
      setPriority('MEDIUM');
      setIsNewModalOpen(false);
      await loadTickets(true);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to create support complaint');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await api.post(`/owner/support/tickets/${selectedTicket.id}/reply`, {
        message: replyText.trim(),
      });
      const updated = res.data?.data;
      if (updated) setSelectedTicket(updated);
      setReplyText('');
      showToast('success', 'Reply sent');
      await loadTickets(true);
    } catch (err: any) {
      showToast('error', err?.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const visibleReplies = (ticket: SupportTicketSummary) =>
    (ticket.replies || []).filter((r) => !r.isInternalNote);

  return (
    <div style={{ width: '100%', maxWidth: '100%', boxSizing: 'border-box' }}>
      {/* Boxed Header matching other Cafe components */}
      <CafePageHeader
        style={{ marginBottom: 22 }}
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
            <span
              style={{
                width: 34,
                height: 34,
                borderRadius: 10,
                background: '#FAF0E4',
                border: '1px solid #EEDFCF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#C18553',
                flexShrink: 0,
              }}
            >
              <LifeBuoy size={19} />
            </span>
            <span>Support &amp; Complaints</span>
          </span>
        }
        actions={
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              onClick={() => loadTickets(true)}
              disabled={refreshing}
              title="Refresh"
              aria-label="Refresh"
              className="cafe-btn cafe-btn--outline"
              style={{ width: 38, height: 38, padding: 0, justifyContent: 'center' }}
            >
              <RefreshCw size={15} className={refreshing ? 'spin' : ''} />
            </button>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(true)}
              className="cafe-btn cafe-btn--primary"
              style={{ fontSize: 13, fontWeight: 700 }}
            >
              <Plus size={15} />
              New Support Complaint
            </button>
          </div>
        }
      />

      {/* 3 Summary KPI Cards (matching Cafe Reports) */}
      <CafeStatGrid minWidth="220px" style={{ marginBottom: '20px' }}>
        <CafeStatCard
          label="Total Tickets"
          value={stats.total}
          variant="blue"
          icon={<MessageSquare size={20} />}
        />
        <CafeStatCard
          label="Active / In Progress"
          value={stats.active}
          variant="amber"
          icon={<Clock size={20} />}
        />
        <CafeStatCard
          label="Resolved"
          value={stats.resolved}
          variant="green"
          icon={<CheckCircle2 size={20} />}
        />
      </CafeStatGrid>

      {/* Support Ticket History Table (matching Payments list UI) */}
      <div className="payments-table-card animate-fade-slide-up">
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--apple-border, #EEDFCF)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 750, color: 'var(--apple-text-primary, #332218)' }}>
            Your Cafe Support &amp; Complaint History
          </h2>
        </div>

        <CafeTable<SupportTicketSummary>
          data={tickets}
          loading={loading}
          minWidth="860px"
          emptyState={{
            icon: <LifeBuoy size={24} />,
            title: 'No support tickets or complaints yet',
            description: 'Click "+ New Support Complaint" to submit a request to Central Super Admin.',
          }}
          columns={[
            {
              id: 'ticketNumber',
              header: 'TICKET #',
              width: '150px',
              sortable: true,
              sortKey: 'ticketNumber',
              render: (ticket) => (
                <button
                  type="button"
                  onClick={() => setSelectedTicket(ticket)}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
                >
                  <span className="cafe-table-ref-code">{ticket.ticketNumber}</span>
                </button>
              ),
            },
            {
              id: 'subject',
              header: 'SUBJECT & ISSUE',
              render: (ticket) => (
                <div style={{ maxWidth: 420 }}>
                  <div style={{ fontSize: '0.90rem', fontWeight: 700, color: 'var(--apple-text-primary, #332218)' }}>
                    {ticket.subject}
                  </div>
                  <div
                    style={{
                      fontSize: '0.78rem',
                      color: 'var(--apple-text-secondary, #7B6252)',
                      marginTop: 2,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {ticket.description}
                  </div>
                </div>
              ),
            },
            {
              id: 'priority',
              header: 'PRIORITY',
              width: '130px',
              render: (ticket) => {
                const priStyle = PRIORITY_STYLES[ticket.priority] || PRIORITY_STYLES.MEDIUM;
                return (
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: priStyle.bg,
                      color: priStyle.color,
                      border: `1px solid ${priStyle.border}`,
                    }}
                  >
                    {ticket.priority}
                  </span>
                );
              },
            },
            {
              id: 'status',
              header: 'STATUS',
              width: '190px',
              render: (ticket) => {
                const stStyle = STATUS_STYLES[ticket.status] || STATUS_STYLES.OPEN;
                return (
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background: stStyle.bg,
                      color: stStyle.color,
                      border: `1px solid ${stStyle.border}`,
                    }}
                  >
                    {ticket.status}
                  </span>
                );
              },
            },
            {
              id: 'replies',
              header: 'REPLIES',
              width: '120px',
              render: (ticket) => {
                const replyCount = visibleReplies(ticket).length;
                return (
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--apple-text-secondary, #7B6252)', whiteSpace: 'nowrap' }}>
                    {replyCount} {replyCount === 1 ? 'message' : 'messages'}
                  </span>
                );
              },
            },
            {
              id: 'action',
              header: 'ACTION',
              width: '140px',
              align: 'right',
              render: (ticket) => (
                <button
                  type="button"
                  onClick={() => setSelectedTicket(ticket)}
                  className="cafe-btn cafe-btn--primary"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '6px 12px',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                  }}
                >
                  <MessageSquare size={13} />
                  View &amp; Reply
                </button>
              ),
            },
          ]}
        />
      </div>

      {/* New Support Complaint Modal */}
      <Modal
        isOpen={isNewModalOpen}
        onClose={() => setIsNewModalOpen(false)}
        title="New Support Complaint"
        maxWidth="540px"
      >
        <form onSubmit={handleCreateTicket} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#332218', marginBottom: 6 }}>
              Subject *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Thermal printer not printing KOT"
              className="input"
              style={{ width: '100%', boxSizing: 'border-box' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#332218', marginBottom: 6 }}>
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as any)}
              className="input"
              style={{ width: '100%', background: '#FFFFFF', boxSizing: 'border-box' }}
            >
              <option value="LOW">LOW</option>
              <option value="MEDIUM">MEDIUM</option>
              <option value="HIGH">HIGH</option>
              <option value="URGENT">URGENT</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: 12.5, fontWeight: 700, color: '#332218', marginBottom: 6 }}>
              Issue Description *
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue or complaint clearly..."
              className="input"
              style={{ width: '100%', resize: 'vertical', boxSizing: 'border-box' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
            <button
              type="button"
              onClick={() => setIsNewModalOpen(false)}
              className="cafe-btn cafe-btn--outline"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="cafe-btn cafe-btn--primary"
              style={{ cursor: submitting ? 'not-allowed' : 'pointer' }}
            >
              {submitting ? 'Submitting...' : 'Submit Complaint'}
            </button>
          </div>
        </form>
      </Modal>

      {/* View & Reply Modal */}
      <Modal
        isOpen={Boolean(selectedTicket)}
        onClose={() => {
          setSelectedTicket(null);
          setReplyText('');
        }}
        title={selectedTicket ? `${selectedTicket.ticketNumber} — ${selectedTicket.subject}` : 'Ticket Details'}
        maxWidth="640px"
      >
        {selectedTicket && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  background: (PRIORITY_STYLES[selectedTicket.priority] || PRIORITY_STYLES.MEDIUM).bg,
                  color: (PRIORITY_STYLES[selectedTicket.priority] || PRIORITY_STYLES.MEDIUM).color,
                }}
              >
                Priority: {selectedTicket.priority}
              </span>
              <span
                style={{
                  padding: '4px 10px',
                  borderRadius: 999,
                  fontSize: 11,
                  fontWeight: 700,
                  background: (STATUS_STYLES[selectedTicket.status] || STATUS_STYLES.OPEN).bg,
                  color: (STATUS_STYLES[selectedTicket.status] || STATUS_STYLES.OPEN).color,
                }}
              >
                Status: {selectedTicket.status}
              </span>
              {selectedTicket.branchName && (
                <span style={{ fontSize: 12, color: '#64748B' }}>
                  Branch: {selectedTicket.branchName}
                </span>
              )}
            </div>

            <div
              style={{
                background: '#FAF5EF',
                border: '1px solid #EEDFCF',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#7B6252', marginBottom: 4 }}>
                ORIGINAL COMPLAINT • {formatDateTime(selectedTicket.createdAt)}
              </div>
              <div style={{ fontSize: 13.5, color: '#332218', whiteSpace: 'pre-wrap' }}>
                {selectedTicket.description}
              </div>
            </div>

            {/* Thread Replies */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 260, overflowY: 'auto' }}>
              {visibleReplies(selectedTicket).length === 0 ? (
                <div style={{ fontSize: 13, color: '#7B6252', textAlign: 'center', padding: '12px 0' }}>
                  No replies yet. Add a follow-up message below.
                </div>
              ) : (
                visibleReplies(selectedTicket).map((reply) => (
                  <div
                    key={reply.id}
                    style={{
                      background: '#FFFFFF',
                      border: '1px solid #EEDFCF',
                      borderRadius: 12,
                      padding: '10px 14px',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 11.5,
                        color: '#7B6252',
                        marginBottom: 4,
                      }}
                    >
                      <strong style={{ color: '#332218' }}>{reply.authorName || 'Support Team'}</strong>
                      <span>{formatDateTime(reply.createdAt)}</span>
                    </div>
                    <div style={{ fontSize: 13.5, color: '#332218', whiteSpace: 'pre-wrap' }}>
                      {reply.message}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Reply Form */}
            <form onSubmit={handleSendReply} style={{ display: 'flex', gap: 10, marginTop: 4 }}>
              <input
                type="text"
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Write a reply to Central Super Admin..."
                className="input"
                style={{ flex: 1 }}
              />
              <button
                type="submit"
                disabled={sendingReply || !replyText.trim()}
                className="cafe-btn cafe-btn--primary"
                style={{
                  cursor: sendingReply || !replyText.trim() ? 'not-allowed' : 'pointer',
                  opacity: sendingReply || !replyText.trim() ? 0.6 : 1,
                }}
              >
                <Send size={14} />
                {sendingReply ? 'Sending...' : 'Send'}
              </button>
            </form>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default CafeSupport;
