import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CafeHeader } from '../components/CafeHeader';
import { useAuth } from '../context/AuthContext';
import { MobileSupportTicket, supportService } from '../services/cafeApi';
import { COLORS, FONT_SIZES, RADIUS, SHADOWS, SPACING } from '../theme/cafeTheme';

type TicketPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';

const PRIORITIES: TicketPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'URGENT'];

const PRIORITY_BADGE: Record<string, { bg: string; text: string; border: string }> = {
  URGENT: { bg: '#F3EAE0', text: '#332218', border: '#C18553' },
  HIGH: { bg: '#FAF0E4', text: '#8C5B3D', border: '#DEC3AA' },
  MEDIUM: { bg: '#FAF5EF', text: '#7B6252', border: '#EEDFCF' },
  LOW: { bg: '#FAF5EF', text: '#7B6252', border: '#EEDFCF' },
};

const STATUS_BADGE: Record<string, { bg: string; text: string; border: string }> = {
  OPEN: { bg: '#FAF0E4', text: '#8C5B3D', border: '#DEC3AA' },
  IN_PROGRESS: { bg: '#F3EAE0', text: '#332218', border: '#C18553' },
  WAITING_FOR_CUSTOMER: { bg: '#FAF0E4', text: '#8C5B3D', border: '#DEC3AA' },
  RESOLVED: { bg: '#F3EAE0', text: '#332218', border: '#C18553' },
  CLOSED: { bg: '#FAF5EF', text: '#7B6252', border: '#EEDFCF' },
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

export const SupportScreen: React.FC = () => {
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const activeBranchId = user?.branchId;

  const [tickets, setTickets] = useState<MobileSupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [newModalOpen, setNewModalOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [selectedTicket, setSelectedTicket] = useState<MobileSupportTicket | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  const cafeName = useMemo(() => {
    return tickets.find((t) => t.businessName)?.businessName || 'Your Cafe';
  }, [tickets]);

  const loadTickets = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const list = await supportService.listTickets();
      setTickets(list);
      setSelectedTicket((prev) =>
        prev ? list.find((item) => item.id === prev.id) || prev : null
      );
    } catch (err: any) {
      Alert.alert('Support', err?.message || 'Failed to load support tickets');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadTickets(false);
  }, [loadTickets]);

  const stats = useMemo(() => {
    const total = tickets.length;
    const resolved = tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length;
    const active = total - resolved;
    return { total, active, resolved };
  }, [tickets]);

  const handleCreateTicket = async () => {
    if (!subject.trim() || !description.trim()) {
      Alert.alert('Required', 'Please enter both subject and issue description.');
      return;
    }
    setSubmitting(true);
    try {
      const created = await supportService.createTicket({
        branchId: activeBranchId || undefined,
        subject: subject.trim(),
        description: description.trim(),
        priority,
      });
      setSubject('');
      setDescription('');
      setPriority('MEDIUM');
      setNewModalOpen(false);
      Alert.alert('Submitted', `Ticket ${created?.ticketNumber || ''} created.`);
      await loadTickets(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to create support complaint');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const updated = await supportService.replyTicket(selectedTicket.id, replyText.trim());
      if (updated) setSelectedTicket(updated);
      setReplyText('');
      await loadTickets(true);
    } catch (err: any) {
      Alert.alert('Error', err?.message || 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const visibleReplies = (ticket: MobileSupportTicket) =>
    (ticket.replies || []).filter((r) => !r.isInternalNote);

  return (
    <View style={styles.container}>
      <CafeHeader
        title="Support & Complaints"
        subtitle={`Central Super Admin • ${cafeName}`}
        showMenu={true}
        rightAction={
          <TouchableOpacity
            onPress={() => loadTickets(true)}
            style={styles.headerRefreshBtn}
            activeOpacity={0.75}
          >
            <Feather name="refresh-cw" size={16} color={COLORS.primary} />
          </TouchableOpacity>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadTickets(true)} />
        }
      >
        {/* 3 Summary KPI Cards */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>TOTAL TICKETS</Text>
              <View style={styles.kpiIconBox}>
                <Feather name="message-square" size={14} color={COLORS.primary} />
              </View>
            </View>
            <Text style={styles.kpiValue}>{stats.total}</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>ACTIVE / IN PROGRESS</Text>
              <View style={styles.kpiIconBox}>
                <Feather name="clock" size={14} color={COLORS.primary} />
              </View>
            </View>
            <Text style={styles.kpiValue}>{stats.active}</Text>
          </View>

          <View style={styles.kpiCard}>
            <View style={styles.kpiTop}>
              <Text style={styles.kpiLabel}>RESOLVED</Text>
              <View style={styles.kpiIconBox}>
                <Feather name="check-circle" size={14} color={COLORS.primary} />
              </View>
            </View>
            <Text style={styles.kpiValue}>{stats.resolved}</Text>
          </View>
        </View>

        {/* Individual Complaint Cards */}
        <Text style={styles.sectionTitle}>Support &amp; Complaint History</Text>

        {loading ? (
          <View style={styles.emptyCard}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.mutedText}>Loading support tickets...</Text>
          </View>
        ) : tickets.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="life-buoy" size={32} color={COLORS.border} />
            <Text style={styles.emptyTitle}>No support tickets or complaints yet</Text>
            <Text style={styles.mutedText}>
              Tap + to submit a new support complaint.
            </Text>
          </View>
        ) : (
          tickets.map((ticket) => {
            const pri = PRIORITY_BADGE[ticket.priority] || PRIORITY_BADGE.MEDIUM;
            const st = STATUS_BADGE[ticket.status] || STATUS_BADGE.OPEN;
            const replyCount = visibleReplies(ticket).length;
            return (
              <View key={ticket.id} style={styles.ticketCard}>
                <View style={styles.ticketTopRow}>
                  <TouchableOpacity onPress={() => setSelectedTicket(ticket)}>
                    <View style={styles.ticketNumberPill}>
                      <Text style={styles.ticketNumber}>{ticket.ticketNumber}</Text>
                    </View>
                  </TouchableOpacity>
                  <View style={styles.badgeRow}>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: pri.bg, borderColor: pri.border },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: pri.text }]}>
                        {ticket.priority}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: st.bg, borderColor: st.border },
                      ]}
                    >
                      <Text style={[styles.badgeText, { color: st.text }]}>
                        {ticket.status}
                      </Text>
                    </View>
                  </View>
                </View>

                <Text style={styles.ticketSubject}>{ticket.subject}</Text>
                <Text style={styles.ticketDesc} numberOfLines={2}>
                  {ticket.description}
                </Text>

                <View style={styles.ticketFooter}>
                  <Text style={styles.replyCountText}>
                    {replyCount} {replyCount === 1 ? 'message' : 'messages'}
                  </Text>
                  <TouchableOpacity
                    style={styles.viewReplyBtn}
                    onPress={() => setSelectedTicket(ticket)}
                    activeOpacity={0.8}
                  >
                    <Feather name="message-square" size={13} color="#FFFFFF" />
                    <Text style={styles.viewReplyBtnText}>View &amp; Reply</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Floating Add New Support Complaint Button (matching Add Menu FAB) */}
      <TouchableOpacity
        style={[styles.fabBtn, { bottom: Math.max(insets.bottom, SPACING.md) + 20 }]}
        onPress={() => setNewModalOpen(true)}
        activeOpacity={0.85}
      >
        <Feather name="plus" size={24} color={COLORS.textOnPrimary} />
      </TouchableOpacity>

      {/* New Support Complaint Modal */}
      <Modal
        visible={newModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setNewModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Support Complaint</Text>
              <TouchableOpacity onPress={() => setNewModalOpen(false)}>
                <Feather name="x" size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Subject *</Text>
            <TextInput
              style={styles.input}
              value={subject}
              onChangeText={setSubject}
              placeholder="e.g., Thermal printer not printing KOT"
              placeholderTextColor="#94A3B8"
            />

            <Text style={styles.fieldLabel}>Priority</Text>
            <View style={styles.priorityRow}>
              {PRIORITIES.map((p) => {
                const active = priority === p;
                return (
                  <TouchableOpacity
                    key={p}
                    style={[styles.priorityChip, active && styles.priorityChipActive]}
                    onPress={() => setPriority(p)}
                  >
                    <Text
                      style={[
                        styles.priorityChipText,
                        active && styles.priorityChipTextActive,
                      ]}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Issue Description *</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              placeholder="Describe the issue or complaint clearly..."
              placeholderTextColor="#94A3B8"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setNewModalOpen(false)}
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.submitBtn, submitting && { opacity: 0.65 }]}
                onPress={handleCreateTicket}
                disabled={submitting}
              >
                <Text style={styles.submitBtnText}>
                  {submitting ? 'Submitting...' : 'Submit Complaint'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* View & Reply Modal */}
      <Modal
        visible={Boolean(selectedTicket)}
        transparent
        animationType="slide"
        onRequestClose={() => {
          setSelectedTicket(null);
          setReplyText('');
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} numberOfLines={1}>
                {selectedTicket
                  ? `${selectedTicket.ticketNumber} — ${selectedTicket.subject}`
                  : 'Ticket'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setSelectedTicket(null);
                  setReplyText('');
                }}
              >
                <Feather name="x" size={20} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {selectedTicket && (
              <>
                <View style={styles.badgeRow}>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: (PRIORITY_BADGE[selectedTicket.priority] || PRIORITY_BADGE.MEDIUM).bg,
                        borderColor: (PRIORITY_BADGE[selectedTicket.priority] || PRIORITY_BADGE.MEDIUM).border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: (PRIORITY_BADGE[selectedTicket.priority] || PRIORITY_BADGE.MEDIUM).text },
                      ]}
                    >
                      Priority: {selectedTicket.priority}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: (STATUS_BADGE[selectedTicket.status] || STATUS_BADGE.OPEN).bg,
                        borderColor: (STATUS_BADGE[selectedTicket.status] || STATUS_BADGE.OPEN).border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: (STATUS_BADGE[selectedTicket.status] || STATUS_BADGE.OPEN).text },
                      ]}
                    >
                      Status: {selectedTicket.status}
                    </Text>
                  </View>
                </View>

                <ScrollView style={styles.threadScroll} contentContainerStyle={{ gap: 10 }}>
                  <View style={styles.originalBox}>
                    <Text style={styles.originalLabel}>
                      ORIGINAL COMPLAINT • {formatDateTime(selectedTicket.createdAt)}
                    </Text>
                    <Text style={styles.originalText}>{selectedTicket.description}</Text>
                  </View>

                  {visibleReplies(selectedTicket).length === 0 ? (
                    <Text style={styles.noRepliesText}>
                      No replies yet. Add a follow-up message below.
                    </Text>
                  ) : (
                    visibleReplies(selectedTicket).map((r) => (
                      <View key={r.id} style={styles.replyBubble}>
                        <View style={styles.replyBubbleTop}>
                          <Text style={styles.replyAuthor}>{r.authorName || 'Support Team'}</Text>
                          <Text style={styles.replyTime}>{formatDateTime(r.createdAt)}</Text>
                        </View>
                        <Text style={styles.replyMsg}>{r.message}</Text>
                      </View>
                    ))
                  )}
                </ScrollView>

                <View style={styles.replyComposer}>
                  <TextInput
                    style={styles.replyInput}
                    value={replyText}
                    onChangeText={setReplyText}
                    placeholder="Write a reply..."
                    placeholderTextColor="#94A3B8"
                  />
                  <TouchableOpacity
                    style={[
                      styles.sendBtn,
                      (sendingReply || !replyText.trim()) && { opacity: 0.55 },
                    ]}
                    onPress={handleSendReply}
                    disabled={sendingReply || !replyText.trim()}
                  >
                    <Feather name="send" size={14} color="#FFFFFF" />
                    <Text style={styles.sendBtnText}>Send</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.canvas,
  },
  headerRefreshBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 96,
    gap: 12,
  },
  kpiRow: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
    ...SHADOWS.card,
  },
  kpiTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 4,
  },
  kpiLabel: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  kpiIconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    backgroundColor: '#FAF0E4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiValue: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 8,
  },
  sectionTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
    ...SHADOWS.card,
  },
  emptyTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  mutedText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  ticketCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 8,
    ...SHADOWS.card,
  },
  ticketTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  ticketNumberPill: {
    backgroundColor: '#FAF0E4',
    borderWidth: 1,
    borderColor: '#EEDFCF',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  ticketNumber: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primary,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  ticketSubject: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  ticketDesc: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    lineHeight: 18,
  },
  ticketFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#F3EAE0',
  },
  replyCountText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  viewReplyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
  },
  viewReplyBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  fabBtn: {
    position: 'absolute',
    right: 20,
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    ...SHADOWS.card,
    elevation: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: RADIUS.lg,
    padding: 18,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    marginBottom: 4,
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginTop: 4,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
  },
  textArea: {
    minHeight: 96,
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 8,
  },
  priorityChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  priorityChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: '#FAF0E4',
  },
  priorityChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  priorityChipTextActive: {
    color: COLORS.primary,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 8,
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  submitBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  submitBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  threadScroll: {
    maxHeight: 280,
    marginVertical: 4,
  },
  originalBox: {
    backgroundColor: '#FAF5EF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 12,
    gap: 4,
  },
  originalLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  originalText: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
  noRepliesText: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
    paddingVertical: 10,
  },
  replyBubble: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  replyBubbleTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  replyAuthor: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  replyTime: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  replyMsg: {
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  replyComposer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    marginTop: 4,
  },
  replyInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.textPrimary,
  },
  sendBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
  },
  sendBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default SupportScreen;
