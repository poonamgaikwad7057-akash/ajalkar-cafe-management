package com.ajalkar.cafe.platform.service;

import com.ajalkar.cafe.entity.CafeBranch;
import com.ajalkar.cafe.entity.CafeBusiness;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.platform.entity.AuditLog;
import com.ajalkar.cafe.platform.entity.PlatformInvoice;
import com.ajalkar.cafe.platform.entity.PlatformNotification;
import com.ajalkar.cafe.platform.entity.PlatformPayment;
import com.ajalkar.cafe.platform.entity.PlatformSetting;
import com.ajalkar.cafe.platform.entity.Refund;
import com.ajalkar.cafe.platform.entity.Subscription;
import com.ajalkar.cafe.platform.entity.SubscriptionPlan;
import com.ajalkar.cafe.platform.entity.SupportTicket;
import com.ajalkar.cafe.platform.repository.AuditLogRepository;
import com.ajalkar.cafe.platform.repository.PlatformInvoiceRepository;
import com.ajalkar.cafe.platform.repository.PlatformNotificationRepository;
import com.ajalkar.cafe.platform.repository.PlatformPaymentRepository;
import com.ajalkar.cafe.platform.repository.PlatformSettingRepository;
import com.ajalkar.cafe.platform.repository.RefundRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionPlanRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionRepository;
import com.ajalkar.cafe.platform.repository.SupportTicketRepository;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.ajalkar.cafe.security.SecurityUtils;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Slf4j
public class SuperAdminMonthlyBackupService {

    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter DISPLAY_FMT = DateTimeFormatter.ofPattern("dd-MMM-yyyy HH:mm");

    private final CafeBusinessRepository businessRepository;
    private final CafeBranchRepository branchRepository;
    private final CafeUserRepository userRepository;
    private final SubscriptionRepository subscriptionRepository;
    private final SubscriptionPlanRepository planRepository;
    private final PlatformPaymentRepository paymentRepository;
    private final PlatformInvoiceRepository invoiceRepository;
    private final RefundRepository refundRepository;
    private final SupportTicketRepository supportTicketRepository;
    private final PlatformSettingRepository settingRepository;
    private final PlatformNotificationRepository notificationRepository;
    private final AuditLogRepository auditLogRepository;
    private final AuditLogService auditLogService;
    private final ObjectProvider<JavaMailSender> mailSenderProvider;
    private final ObjectMapper objectMapper;

    @Value("${spring.mail.username:noreply@ajalkar.com}")
    private String defaultMailUsername;

    /**
     * Legacy scheduled entrypoint kept disabled so backups are NEVER sent automatically monthly.
     * Backup emails are now sent only when a backup is downloaded/requested.
     */
    public void scheduledMonthlyBackupJob() {
        log.info("ℹ️ [SUPER ADMIN BACKUP] Automatic monthly schedule is disabled; backups are emailed on download.");
    }

    private static boolean isValidEmail(String email) {
        return email != null && !email.isBlank() && email.contains("@");
    }

    private static boolean isPlaceholderEmail(String email) {
        if (!isValidEmail(email)) return true;
        String lower = email.trim().toLowerCase();
        return lower.equals("superadmin@ajalkar.com")
                || lower.equals("support@ajalkar.com")
                || lower.equals("admin@ajalkar.com")
                || lower.equals("cafe@ajalkar.com");
    }

    private String resolveRegisteredEmail() {
        String platformEmail = getSetting("platform.email", "").trim();
        String userEmail = "";
        try {
            var principal = SecurityUtils.getCurrentUser();
            if (principal != null && principal.getId() != null) {
                userEmail = userRepository.findById(principal.getId())
                        .map(CafeUser::getEmail)
                        .filter(SuperAdminMonthlyBackupService::isValidEmail)
                        .map(String::trim)
                        .orElse("");
            }
        } catch (Exception ignored) {}

        // 1. Prefer configured non-placeholder platform.email (e.g., set in General Settings)
        if (!isPlaceholderEmail(platformEmail)) {
            return platformEmail;
        }
        // 2. Otherwise prefer non-placeholder registered email of the logged-in user
        if (!isPlaceholderEmail(userEmail)) {
            return userEmail;
        }
        // 3. Fallback to whichever valid email exists
        if (isValidEmail(platformEmail)) {
            return platformEmail;
        }
        return userEmail;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getBackupScheduleStatus() {
        String recipientEmail = resolveRegisteredEmail();
        String retentionDays = getSetting("backup.retention_days", "30");

        Optional<AuditLog> lastSuccess = auditLogRepository
                .findTopByModuleAndActionOrderByCreatedAtUtcDesc("BACKUP", "MONTHLY_BACKUP_EMAIL_SENT");
        Optional<AuditLog> lastFailure = auditLogRepository
                .findTopByModuleAndActionOrderByCreatedAtUtcDesc("BACKUP", "MONTHLY_BACKUP_EMAIL_FAILED");

        long businessCount = businessRepository.count();
        long branchCount = branchRepository.count();
        long userCount = userRepository.count();
        long subscriptionCount = subscriptionRepository.count();
        long planCount = planRepository.count();
        long paymentCount = paymentRepository.count();
        long invoiceCount = invoiceRepository.count();
        long refundCount = refundRepository.count();
        long ticketCount = supportTicketRepository.count();
        long auditCount = auditLogRepository.count();

        Map<String, Object> counts = new LinkedHashMap<>();
        counts.put("businesses", businessCount);
        counts.put("branches", branchCount);
        counts.put("users", userCount);
        counts.put("subscriptions", subscriptionCount);
        counts.put("plans", planCount);
        counts.put("payments", paymentCount);
        counts.put("invoices", invoiceCount);
        counts.put("refunds", refundCount);
        counts.put("supportTickets", ticketCount);
        counts.put("auditLogs", auditCount);

        Map<String, Object> status = new LinkedHashMap<>();
        status.put("recipientEmail", recipientEmail);
        status.put("mode", "ON_DOWNLOAD");
        status.put("autoMonthlyEnabled", false);
        status.put("scheduleLabel", "On Backup Download (Monthly auto-schedule disabled)");
        status.put("retentionDays", retentionDays);
        status.put("nextScheduledDate", null);
        status.put("lastSentAtUtc", lastSuccess.map(a -> a.getCreatedAtUtc().toString()).orElse(null));
        status.put("lastSentDetails", lastSuccess.map(AuditLog::getNewValueJson).orElse(null));
        status.put("lastFailureAtUtc", lastFailure.map(a -> a.getCreatedAtUtc().toString()).orElse(null));
        status.put("counts", counts);
        return status;
    }

    @Transactional
    public Map<String, Object> updateRetentionDays(String retentionDaysRaw) {
        int days;
        try {
            days = Integer.parseInt(retentionDaysRaw != null ? retentionDaysRaw.trim() : "");
        } catch (NumberFormatException ex) {
            throw new IllegalArgumentException("Retention days must be a valid whole number between 1 and 3650.");
        }
        if (days < 1 || days > 3650) {
            throw new IllegalArgumentException("Retention days must be between 1 and 3650.");
        }
        var actor = SecurityUtils.getCurrentUser();
        Long actorId = actor != null ? actor.getId() : null;
        PlatformSetting setting = settingRepository.findBySettingKey("backup.retention_days")
                .orElseGet(() -> PlatformSetting.builder()
                        .section("BACKUP")
                        .settingKey("backup.retention_days")
                        .isEncrypted(false)
                        .isSecret(false)
                        .description("Backup retention days")
                        .build());
        String oldVal = setting.getSettingValue();
        setting.setSettingValue(String.valueOf(days));
        setting.setUpdatedBy(actorId);
        settingRepository.save(setting);
        auditLogService.record("BACKUP", "BACKUP_RETENTION_UPDATED", "PLATFORM_BACKUP", "backup.retention_days",
                null, null, oldVal, String.valueOf(days), "Updated retentionDays=" + days, "SUCCESS");
        return getBackupScheduleStatus();
    }

    public record GeneratedBackupFile(byte[] bytes, String filename, String contentType) {}

    @Transactional(readOnly = true)
    public GeneratedBackupFile generateFullBackupFile(String formatRaw) {
        String format = formatRaw != null ? formatRaw.trim().toUpperCase() : "EXCEL";
        String companyName = getSetting("platform.company_name", "Ajalkar InfoTech SaaS Platform");
        LocalDate todayIst = LocalDate.now(IST);
        String dateStamp = todayIst.format(DATE_FMT);

        FullBackupDataset ds = loadFullHistoricalDataset();
        return switch (format) {
            case "PDF" -> new GeneratedBackupFile(
                    buildPdfBackup(todayIst, companyName, ds),
                    "ajalkar-complete-backup-" + dateStamp + ".pdf",
                    "application/pdf"
            );
            case "JSON" -> new GeneratedBackupFile(
                    buildJsonBackup(todayIst, companyName, ds),
                    "ajalkar-complete-backup-" + dateStamp + ".json",
                    "application/json"
            );
            default -> new GeneratedBackupFile(
                    buildExcelBackup(todayIst, companyName, ds),
                    "ajalkar-complete-backup-" + dateStamp + ".xlsx",
                    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            );
        };
    }

    private FullBackupDataset loadFullHistoricalDataset() {
        List<CafeBusiness> businesses = businessRepository.findAll();
        List<CafeBranch> branches = branchRepository.findAll();
        List<CafeUser> users = userRepository.findAll();
        List<Subscription> subscriptions = subscriptionRepository.findAll();
        List<SubscriptionPlan> plans = planRepository.findAll();
        List<PlatformPayment> payments = paymentRepository.findAll();
        List<PlatformInvoice> invoices = invoiceRepository.findAll();
        List<Refund> refunds = refundRepository.findAll();
        List<SupportTicket> supportTickets = supportTicketRepository.findAll();
        List<AuditLog> auditLogs = auditLogRepository.findAll();

        Map<Long, String> bizNames = businesses.stream()
                .collect(Collectors.toMap(CafeBusiness::getId, b -> str(b.getBusinessName()), (a, b) -> a));
        Map<Long, String> planNames = plans.stream()
                .collect(Collectors.toMap(SubscriptionPlan::getId, p -> str(p.getName()), (a, b) -> a));

        return new FullBackupDataset(
                businesses, branches, users, subscriptions, plans, payments,
                invoices, refunds, supportTickets, auditLogs, bizNames, planNames
        );
    }

    private record FullBackupDataset(
            List<CafeBusiness> businesses,
            List<CafeBranch> branches,
            List<CafeUser> users,
            List<Subscription> subscriptions,
            List<SubscriptionPlan> plans,
            List<PlatformPayment> payments,
            List<PlatformInvoice> invoices,
            List<Refund> refunds,
            List<SupportTicket> supportTickets,
            List<AuditLog> auditLogs,
            Map<Long, String> bizNames,
            Map<Long, String> planNames
    ) {}

    @Transactional
    public Map<String, Object> executeAndEmailBackup(boolean isManual) {
        return executeAndEmailBackup(isManual, null);
    }

    @Transactional
    public Map<String, Object> executeAndEmailBackup(boolean isManual, String downloadedFormat) {
        String recipientEmail = resolveRegisteredEmail();
        if (recipientEmail.isBlank() || !recipientEmail.contains("@")) {
            String msg = "Registered email is not configured or invalid. Please update your registered account email or platform.email in Settings.";
            auditLogService.record("BACKUP", "MONTHLY_BACKUP_EMAIL_FAILED", "PLATFORM_BACKUP", "ON_DOWNLOAD",
                    null, null, null, null, msg, "FAILURE");
            throw new IllegalStateException(msg);
        }

        String companyName = getSetting("platform.company_name", "Ajalkar InfoTech SaaS Platform");
        String senderEmail = getSetting("email.sender_email", defaultMailUsername);
        LocalDate todayIst = LocalDate.now(IST);
        String dateStamp = todayIst.format(DATE_FMT);

        FullBackupDataset ds = loadFullHistoricalDataset();

        byte[] excelBytes = buildExcelBackup(todayIst, companyName, ds);
        byte[] pdfBytes = buildPdfBackup(todayIst, companyName, ds);
        byte[] jsonBytes = buildJsonBackup(todayIst, companyName, ds);

        BigDecimal settledRevenue = ds.payments().stream()
                .filter(p -> "SUCCESS".equalsIgnoreCase(p.getStatus()) || "PAID".equalsIgnoreCase(p.getStatus()))
                .map(p -> p.getTotalAmount() != null ? p.getTotalAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        JavaMailSender mailSender = mailSenderProvider.getIfAvailable();
        if (mailSender == null) {
            String err = "JavaMailSender SMTP is not configured on the backend server.";
            auditLogService.record("BACKUP", "MONTHLY_BACKUP_EMAIL_FAILED", "PLATFORM_BACKUP", dateStamp,
                    null, null, null, null, err, "FAILURE");
            throw new IllegalStateException(err);
        }

        String cleanFormat = (downloadedFormat != null && !downloadedFormat.isBlank()) ? downloadedFormat.trim().toUpperCase() : null;
        String subject = (cleanFormat != null
                ? "Backup Downloaded (" + cleanFormat + ") - "
                : (isManual ? "Complete " : "On-Demand "))
                + "Super Admin System Backup [" + dateStamp + "] - " + companyName;

        try {
            MimeMessage mime = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mime, true, "UTF-8");
            helper.setFrom(senderEmail.isBlank() ? "noreply@ajalkar.com" : senderEmail, companyName + " Backup");
            helper.setTo(recipientEmail);
            helper.setSubject(subject);
            helper.setText(buildEmailHtml(todayIst, companyName, cleanFormat, recipientEmail, ds, settledRevenue), true);

            helper.addAttachment("ajalkar-complete-backup-" + dateStamp + ".xlsx", new ByteArrayResource(excelBytes));
            helper.addAttachment("ajalkar-complete-backup-" + dateStamp + ".pdf", new ByteArrayResource(pdfBytes));
            helper.addAttachment("ajalkar-complete-backup-" + dateStamp + ".json", new ByteArrayResource(jsonBytes));

            mailSender.send(mime);

            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("recipientEmail", recipientEmail);
            summary.put("date", dateStamp);
            summary.put("manual", isManual);
            summary.put("businesses", ds.businesses().size());
            summary.put("branches", ds.branches().size());
            summary.put("users", ds.users().size());
            summary.put("subscriptions", ds.subscriptions().size());
            summary.put("plans", ds.plans().size());
            summary.put("payments", ds.payments().size());
            summary.put("invoices", ds.invoices().size());
            summary.put("refunds", ds.refunds().size());
            summary.put("supportTickets", ds.supportTickets().size());
            summary.put("auditLogs", ds.auditLogs().size());

            auditLogService.record("BACKUP", "MONTHLY_BACKUP_EMAIL_SENT", "PLATFORM_BACKUP", dateStamp,
                    null, null, null, null, summary, "SUCCESS");

            notificationRepository.save(PlatformNotification.builder()
                    .eventCode("SYSTEM_BACKUP_EMAILED")
                    .channel("EMAIL")
                    .recipientAddress(recipientEmail)
                    .title(subject)
                    .message("Complete historical backup (Excel, PDF, JSON) dispatched to registered email " + recipientEmail)
                    .deliveryStatus("SENT")
                    .sentAtUtc(LocalDateTime.now(ZoneOffset.UTC))
                    .build());

            return summary;
        } catch (Exception ex) {
            String errMsg = ex.getMessage() != null ? ex.getMessage() : "Email dispatch failed";
            auditLogService.record("BACKUP", "MONTHLY_BACKUP_EMAIL_FAILED", "PLATFORM_BACKUP", dateStamp,
                    null, null, null, null, Map.of("recipientEmail", recipientEmail, "error", errMsg), "FAILURE");
            notificationRepository.save(PlatformNotification.builder()
                    .eventCode("SYSTEM_BACKUP_EMAILED")
                    .channel("EMAIL")
                    .recipientAddress(recipientEmail)
                    .title(subject)
                    .message("Failed to dispatch System Backup: " + errMsg)
                    .deliveryStatus("FAILED")
                    .errorMessage(errMsg.length() > 450 ? errMsg.substring(0, 450) : errMsg)
                    .build());
            throw new IllegalStateException("Failed to send System Backup email to " + recipientEmail + ": " + errMsg, ex);
        }
    }

    private byte[] buildExcelBackup(LocalDate todayIst, String companyName, FullBackupDataset ds) {
        List<CafeBusiness> businesses = ds.businesses();
        List<CafeBranch> branches = ds.branches();
        List<CafeUser> users = ds.users();
        List<Subscription> subscriptions = ds.subscriptions();
        List<SubscriptionPlan> plans = ds.plans();
        List<PlatformPayment> payments = ds.payments();
        List<PlatformInvoice> invoices = ds.invoices();
        List<Refund> refunds = ds.refunds();
        List<SupportTicket> tickets = ds.supportTickets();
        List<AuditLog> auditLogs = ds.auditLogs();
        Map<Long, String> bizNames = ds.bizNames();
        Map<Long, String> planNames = ds.planNames();

        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle headerStyle = wb.createCellStyle();
            org.apache.poi.ss.usermodel.Font headerFont = wb.createFont();
            headerFont.setBold(true);
            headerFont.setColor(IndexedColors.WHITE.getIndex());
            headerStyle.setFont(headerFont);
            headerStyle.setFillForegroundColor(IndexedColors.DARK_BLUE.getIndex());
            headerStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);

            // 1. Summary Sheet
            Sheet summarySheet = wb.createSheet("Summary");
            writeRow(summarySheet, 0, headerStyle, "Metric", "Value");
            writeRow(summarySheet, 1, null, "Platform Company", companyName);
            writeRow(summarySheet, 2, null, "Backup Scope", "Complete Historical Data (From Inception to " + todayIst.format(DATE_FMT) + " IST)");
            writeRow(summarySheet, 3, null, "Total Businesses", String.valueOf(businesses.size()));
            writeRow(summarySheet, 4, null, "Total Branches", String.valueOf(branches.size()));
            writeRow(summarySheet, 5, null, "Total Users", String.valueOf(users.size()));
            writeRow(summarySheet, 6, null, "Total Subscriptions & Trials", String.valueOf(subscriptions.size()));
            writeRow(summarySheet, 7, null, "Total Plans", String.valueOf(plans.size()));
            writeRow(summarySheet, 8, null, "Total Payments", String.valueOf(payments.size()));
            writeRow(summarySheet, 9, null, "Total Invoices", String.valueOf(invoices.size()));
            writeRow(summarySheet, 10, null, "Total Refunds", String.valueOf(refunds.size()));
            writeRow(summarySheet, 11, null, "Total Support Tickets", String.valueOf(tickets.size()));
            writeRow(summarySheet, 12, null, "Total Audit Logs", String.valueOf(auditLogs.size()));

            // 2. Businesses Sheet
            Sheet bizSheet = wb.createSheet("Businesses");
            writeRow(bizSheet, 0, headerStyle, "ID", "Business Name", "Type", "Owner", "Email", "Mobile", "City", "State", "GSTIN", "Status");
            for (int i = 0; i < businesses.size(); i++) {
                CafeBusiness b = businesses.get(i);
                writeRow(bizSheet, i + 1, null,
                        str(b.getId()), str(b.getBusinessName()), str(b.getBusinessType()), str(b.getOwnerName()),
                        str(b.getEmail()), str(b.getMobile()), str(b.getCity()), str(b.getState()), str(b.getGstin()), str(b.getStatus()));
            }

            // 3. Branches Sheet
            Sheet branchSheet = wb.createSheet("Branches");
            writeRow(branchSheet, 0, headerStyle, "ID", "Business", "Branch Code", "Branch Name", "Manager", "Email", "Phone", "City", "State", "Status");
            for (int i = 0; i < branches.size(); i++) {
                CafeBranch br = branches.get(i);
                writeRow(branchSheet, i + 1, null,
                        str(br.getId()), bizNames.getOrDefault(br.getBusinessId(), "#" + br.getBusinessId()),
                        str(br.getBranchCode()), str(br.getBranchName()), str(br.getManagerName()),
                        str(br.getEmail()), str(br.getPhone()), str(br.getCity()), str(br.getState()), str(br.getStatus()));
            }

            // 4. Users Sheet
            Sheet userSheet = wb.createSheet("Users");
            writeRow(userSheet, 0, headerStyle, "ID", "Username", "Full Name", "Email", "Phone", "Role", "Scope", "Business", "Branch ID", "Active", "Last Login");
            for (int i = 0; i < users.size(); i++) {
                CafeUser u = users.get(i);
                writeRow(userSheet, i + 1, null,
                        str(u.getId()), str(u.getUsername()), str(u.getFullName()), str(u.getEmail()), str(u.getPhone()),
                        str(u.getRole()), str(u.getUserScope()),
                        u.getBusinessId() != null ? bizNames.getOrDefault(u.getBusinessId(), "#" + u.getBusinessId()) : "Platform",
                        str(u.getBranchId()), Boolean.TRUE.equals(u.getActive()) ? "ACTIVE" : "INACTIVE",
                        u.getLastLoginAt() != null ? u.getLastLoginAt().format(DISPLAY_FMT) : "Never");
            }

            // 5. Subscriptions & Trials Sheet
            Sheet subSheet = wb.createSheet("Subscriptions");
            writeRow(subSheet, 0, headerStyle, "ID", "Business", "Branch ID", "Plan", "Plan Type", "Status", "Starts At (UTC)", "Expires At (UTC)");
            for (int i = 0; i < subscriptions.size(); i++) {
                Subscription s = subscriptions.get(i);
                writeRow(subSheet, i + 1, null,
                        str(s.getId()),
                        bizNames.getOrDefault(s.getBusinessId(), "#" + s.getBusinessId()),
                        str(s.getBranchId()),
                        planNames.getOrDefault(s.getPlanId(), "#" + s.getPlanId()),
                        str(s.getPlanType()), str(s.getStatus()),
                        s.getStartsAtUtc() != null ? s.getStartsAtUtc().toString() : "-",
                        s.getExpiresAtUtc() != null ? s.getExpiresAtUtc().toString() : "Lifetime");
            }

            // 6. Plans Sheet
            Sheet planSheet = wb.createSheet("Plans");
            writeRow(planSheet, 0, headerStyle, "ID", "Code", "Name", "Type", "Base Price", "GST %", "Final Price", "User Limit", "Status");
            for (int i = 0; i < plans.size(); i++) {
                SubscriptionPlan p = plans.get(i);
                writeRow(planSheet, i + 1, null,
                        str(p.getId()), str(p.getCode()), str(p.getName()), str(p.getPlanType()),
                        str(p.getBasePrice()), str(p.getGstRate()), str(p.getFinalPrice()), str(p.getUserLimit()), str(p.getStatus()));
            }

            // 7. Payments Sheet
            Sheet paySheet = wb.createSheet("Payments");
            writeRow(paySheet, 0, headerStyle, "ID", "Payment Ref", "Business", "Plan", "Gateway", "Taxable", "Total Amount", "Refunded", "Status", "Paid At (UTC)");
            for (int i = 0; i < payments.size(); i++) {
                PlatformPayment p = payments.get(i);
                writeRow(paySheet, i + 1, null,
                        str(p.getId()), str(p.getPaymentRef()),
                        bizNames.getOrDefault(p.getBusinessId(), "#" + p.getBusinessId()),
                        planNames.getOrDefault(p.getPlanId(), "#" + p.getPlanId()),
                        str(p.getGateway()), str(p.getTaxableAmount()), str(p.getTotalAmount()),
                        str(p.getRefundedAmount()), str(p.getStatus()),
                        p.getPaidAtUtc() != null ? p.getPaidAtUtc().toString() : "-");
            }

            // 8. Invoices Sheet
            Sheet invSheet = wb.createSheet("Invoices");
            writeRow(invSheet, 0, headerStyle, "ID", "Invoice No", "Business", "Branch", "Plan", "Taxable", "GST %", "Final Amount", "Status", "Issued At (UTC)");
            for (int i = 0; i < invoices.size(); i++) {
                PlatformInvoice inv = invoices.get(i);
                writeRow(invSheet, i + 1, null,
                        str(inv.getId()), str(inv.getInvoiceNumber()), str(inv.getBusinessName()),
                        str(inv.getBranchName()), str(inv.getPlanName()), str(inv.getTaxableAmount()),
                        str(inv.getGstRate()), str(inv.getFinalAmount()), str(inv.getPaymentStatus()),
                        inv.getIssuedAtUtc() != null ? inv.getIssuedAtUtc().toString() : "-");
            }

            // 9. Refunds Sheet
            Sheet refSheet = wb.createSheet("Refunds");
            writeRow(refSheet, 0, headerStyle, "ID", "Refund Ref", "Payment ID", "Business", "Amount", "Reason", "Status", "Created At (UTC)");
            for (int i = 0; i < refunds.size(); i++) {
                Refund r = refunds.get(i);
                writeRow(refSheet, i + 1, null,
                        str(r.getId()), str(r.getRefundRef()), str(r.getPaymentId()),
                        bizNames.getOrDefault(r.getBusinessId(), "#" + r.getBusinessId()),
                        str(r.getAmount()), str(r.getReason()), str(r.getStatus()),
                        r.getCreatedAt() != null ? r.getCreatedAt().toString() : "-");
            }

            // 10. Support Tickets Sheet
            Sheet ticketSheet = wb.createSheet("Support Tickets");
            writeRow(ticketSheet, 0, headerStyle, "ID", "Ticket No", "Business", "Subject", "Priority", "Status", "Created At (UTC)");
            for (int i = 0; i < tickets.size(); i++) {
                SupportTicket t = tickets.get(i);
                writeRow(ticketSheet, i + 1, null,
                        str(t.getId()), str(t.getTicketNumber()),
                        bizNames.getOrDefault(t.getBusinessId(), "#" + t.getBusinessId()),
                        str(t.getSubject()), str(t.getPriority()), str(t.getStatus()),
                        t.getCreatedAt() != null ? t.getCreatedAt().toString() : "-");
            }

            // 11. Audit Logs Sheet
            Sheet auditSheet = wb.createSheet("Audit Logs");
            writeRow(auditSheet, 0, headerStyle, "ID", "Username", "Role", "Module", "Action", "Entity", "Result", "Timestamp (UTC)");
            for (int i = 0; i < auditLogs.size(); i++) {
                AuditLog a = auditLogs.get(i);
                writeRow(auditSheet, i + 1, null,
                        str(a.getId()), str(a.getUsername()), str(a.getRole()), str(a.getModule()),
                        str(a.getAction()), str(a.getEntityType()) + ":" + str(a.getEntityId()),
                        str(a.getResult()), a.getCreatedAtUtc() != null ? a.getCreatedAtUtc().toString() : "-");
            }

            wb.write(out);
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to build Super Admin Excel backup: " + ex.getMessage(), ex);
        }
    }

    private byte[] buildPdfBackup(LocalDate todayIst, String companyName, FullBackupDataset ds) {
        List<CafeBusiness> businesses = ds.businesses();
        List<CafeBranch> branches = ds.branches();
        List<CafeUser> users = ds.users();
        List<Subscription> subscriptions = ds.subscriptions();
        List<SubscriptionPlan> plans = ds.plans();
        List<PlatformPayment> payments = ds.payments();
        List<PlatformInvoice> invoices = ds.invoices();
        List<Refund> refunds = ds.refunds();
        List<SupportTicket> tickets = ds.supportTickets();
        List<AuditLog> auditLogs = ds.auditLogs();
        Map<Long, String> bizNames = ds.bizNames();
        Map<Long, String> planNames = ds.planNames();

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4.rotate(), 24, 24, 26, 26);
            PdfWriter.getInstance(doc, out);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 16, new Color(15, 39, 77));
            Font subFont = FontFactory.getFont(FontFactory.HELVETICA, 9.5f, new Color(71, 85, 105));
            Font secFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 11, new Color(20, 55, 110));
            Font thFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 8, Color.WHITE);
            Font tdFont = FontFactory.getFont(FontFactory.HELVETICA, 7.5f, new Color(15, 23, 42));

            Paragraph title = new Paragraph(companyName + " — Complete System Backup (All Historical Data)", titleFont);
            title.setAlignment(Element.ALIGN_LEFT);
            doc.add(title);

            Paragraph meta = new Paragraph(
                    "As of (IST): " + todayIst.format(DATE_FMT)
                            + " | Businesses: " + businesses.size()
                            + " | Branches: " + branches.size()
                            + " | Users: " + users.size()
                            + " | Subscriptions: " + subscriptions.size()
                            + " | Plans: " + plans.size()
                            + " | Payments: " + payments.size()
                            + " | Invoices: " + invoices.size()
                            + " | Refunds: " + refunds.size()
                            + " | Tickets: " + tickets.size()
                            + " | Audit Logs: " + auditLogs.size(),
                    subFont
            );
            meta.setSpacingAfter(12);
            doc.add(meta);

            // Section 1: Businesses
            addPdfSectionTitle(doc, "1. Registered Businesses (" + businesses.size() + ")", secFont);
            PdfPTable bizTable = createStyledTable(new String[]{"ID", "Business Name", "Type", "Owner", "Email", "Mobile", "City", "Status"}, thFont);
            for (CafeBusiness b : businesses) {
                addTableRow(bizTable, tdFont,
                        str(b.getId()), str(b.getBusinessName()), str(b.getBusinessType()), str(b.getOwnerName()),
                        str(b.getEmail()), str(b.getMobile()), str(b.getCity()), str(b.getStatus()));
            }
            doc.add(bizTable);

            // Section 2: Branches
            addPdfSectionTitle(doc, "2. Branches (" + branches.size() + ")", secFont);
            PdfPTable brTable = createStyledTable(new String[]{"ID", "Business", "Code", "Branch Name", "Manager", "Phone", "City", "Status"}, thFont);
            for (CafeBranch br : branches) {
                addTableRow(brTable, tdFont,
                        str(br.getId()), bizNames.getOrDefault(br.getBusinessId(), "#" + br.getBusinessId()),
                        str(br.getBranchCode()), str(br.getBranchName()), str(br.getManagerName()),
                        str(br.getPhone()), str(br.getCity()), str(br.getStatus()));
            }
            doc.add(brTable);

            // Section 3: Users
            addPdfSectionTitle(doc, "3. User Directory (" + users.size() + ")", secFont);
            PdfPTable userTable = createStyledTable(new String[]{"ID", "Username", "Full Name", "Email", "Role", "Scope", "Business", "Status"}, thFont);
            for (CafeUser u : users) {
                addTableRow(userTable, tdFont,
                        str(u.getId()), str(u.getUsername()), str(u.getFullName()), str(u.getEmail()),
                        str(u.getRole()), str(u.getUserScope()),
                        u.getBusinessId() != null ? bizNames.getOrDefault(u.getBusinessId(), "#" + u.getBusinessId()) : "Platform",
                        Boolean.TRUE.equals(u.getActive()) ? "ACTIVE" : "INACTIVE");
            }
            doc.add(userTable);

            // Section 4: Subscriptions
            addPdfSectionTitle(doc, "4. Subscriptions & Free Trials (" + subscriptions.size() + ")", secFont);
            PdfPTable subTable = createStyledTable(new String[]{"ID", "Business", "Plan", "Type", "Status", "Start (UTC)", "Expiry (UTC)"}, thFont);
            for (Subscription s : subscriptions) {
                addTableRow(subTable, tdFont,
                        str(s.getId()),
                        bizNames.getOrDefault(s.getBusinessId(), "#" + s.getBusinessId()),
                        planNames.getOrDefault(s.getPlanId(), "#" + s.getPlanId()),
                        str(s.getPlanType()), str(s.getStatus()),
                        s.getStartsAtUtc() != null ? s.getStartsAtUtc().toLocalDate().toString() : "-",
                        s.getExpiresAtUtc() != null ? s.getExpiresAtUtc().toLocalDate().toString() : "Lifetime");
            }
            doc.add(subTable);

            // Section 5: Plans
            addPdfSectionTitle(doc, "5. Subscription Plans (" + plans.size() + ")", secFont);
            PdfPTable planTable = createStyledTable(new String[]{"ID", "Code", "Plan Name", "Type", "Base (INR)", "GST %", "Final (INR)", "Status"}, thFont);
            for (SubscriptionPlan p : plans) {
                addTableRow(planTable, tdFont,
                        str(p.getId()), str(p.getCode()), str(p.getName()), str(p.getPlanType()),
                        str(p.getBasePrice()), str(p.getGstRate()), str(p.getFinalPrice()), str(p.getStatus()));
            }
            doc.add(planTable);

            // Section 6: Payments
            addPdfSectionTitle(doc, "6. Platform Payments (" + payments.size() + ")", secFont);
            PdfPTable payTable = createStyledTable(new String[]{"Ref", "Business", "Plan", "Gateway", "Total (INR)", "Status", "Paid At (UTC)"}, thFont);
            for (PlatformPayment p : payments) {
                addTableRow(payTable, tdFont,
                        str(p.getPaymentRef()),
                        bizNames.getOrDefault(p.getBusinessId(), "#" + p.getBusinessId()),
                        planNames.getOrDefault(p.getPlanId(), "#" + p.getPlanId()),
                        str(p.getGateway()), str(p.getTotalAmount()), str(p.getStatus()),
                        p.getPaidAtUtc() != null ? p.getPaidAtUtc().toLocalDate().toString() : "-");
            }
            doc.add(payTable);

            // Section 7: Invoices
            addPdfSectionTitle(doc, "7. Tax Invoices (" + invoices.size() + ")", secFont);
            PdfPTable invTable = createStyledTable(new String[]{"Invoice No", "Business", "Plan", "Taxable", "GST %", "Final (INR)", "Status", "Issued (UTC)"}, thFont);
            for (PlatformInvoice inv : invoices) {
                addTableRow(invTable, tdFont,
                        str(inv.getInvoiceNumber()), str(inv.getBusinessName()), str(inv.getPlanName()),
                        str(inv.getTaxableAmount()), str(inv.getGstRate()), str(inv.getFinalAmount()),
                        str(inv.getPaymentStatus()),
                        inv.getIssuedAtUtc() != null ? inv.getIssuedAtUtc().toLocalDate().toString() : "-");
            }
            doc.add(invTable);

            // Section 8: Refunds
            addPdfSectionTitle(doc, "8. Refunds (" + refunds.size() + ")", secFont);
            PdfPTable refTable = createStyledTable(new String[]{"Refund Ref", "Business", "Amount (INR)", "Reason", "Status", "Created (UTC)"}, thFont);
            for (Refund r : refunds) {
                addTableRow(refTable, tdFont,
                        str(r.getRefundRef()), bizNames.getOrDefault(r.getBusinessId(), "#" + r.getBusinessId()),
                        str(r.getAmount()), str(r.getReason()), str(r.getStatus()),
                        r.getCreatedAt() != null ? r.getCreatedAt().toLocalDate().toString() : "-");
            }
            doc.add(refTable);

            // Section 9: Support Tickets
            addPdfSectionTitle(doc, "9. Support Tickets (" + tickets.size() + ")", secFont);
            PdfPTable ticketTable = createStyledTable(new String[]{"Ticket No", "Business", "Subject", "Priority", "Status", "Created (UTC)"}, thFont);
            for (SupportTicket t : tickets) {
                addTableRow(ticketTable, tdFont,
                        str(t.getTicketNumber()), bizNames.getOrDefault(t.getBusinessId(), "#" + t.getBusinessId()),
                        str(t.getSubject()), str(t.getPriority()), str(t.getStatus()),
                        t.getCreatedAt() != null ? t.getCreatedAt().toLocalDate().toString() : "-");
            }
            doc.add(ticketTable);

            // Section 10: Audit Logs
            addPdfSectionTitle(doc, "10. Audit Logs (" + auditLogs.size() + ")", secFont);
            PdfPTable auditTable = createStyledTable(new String[]{"ID", "User", "Module", "Action", "Entity", "Result", "Timestamp (UTC)"}, thFont);
            for (AuditLog a : auditLogs) {
                addTableRow(auditTable, tdFont,
                        str(a.getId()), str(a.getUsername()), str(a.getModule()), str(a.getAction()),
                        str(a.getEntityType()) + ":" + str(a.getEntityId()), str(a.getResult()),
                        a.getCreatedAtUtc() != null ? a.getCreatedAtUtc().toLocalDate().toString() : "-");
            }
            doc.add(auditTable);

            doc.close();
            return out.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to build Super Admin PDF backup: " + ex.getMessage(), ex);
        }
    }

    private byte[] buildJsonBackup(LocalDate todayIst, String companyName, FullBackupDataset ds) {
        try {
            Map<String, Object> summary = new LinkedHashMap<>();
            summary.put("scope", "ALL_HISTORICAL_DATA_FROM_INCEPTION");
            summary.put("totalBusinesses", ds.businesses().size());
            summary.put("totalBranches", ds.branches().size());
            summary.put("totalUsers", ds.users().size());
            summary.put("totalSubscriptions", ds.subscriptions().size());
            summary.put("totalPlans", ds.plans().size());
            summary.put("totalPayments", ds.payments().size());
            summary.put("totalInvoices", ds.invoices().size());
            summary.put("totalRefunds", ds.refunds().size());
            summary.put("totalSupportTickets", ds.supportTickets().size());
            summary.put("totalAuditLogs", ds.auditLogs().size());

            Map<String, Object> root = new LinkedHashMap<>();
            root.put("exportedAtUtc", LocalDateTime.now(ZoneOffset.UTC).toString());
            root.put("backupDateIst", todayIst.format(DATE_FMT));
            root.put("companyName", companyName);
            root.put("summary", summary);
            root.put("businesses", ds.businesses().stream().map(b -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", b.getId());
                m.put("businessName", b.getBusinessName());
                m.put("businessType", b.getBusinessType());
                m.put("ownerName", b.getOwnerName());
                m.put("email", b.getEmail());
                m.put("mobile", b.getMobile());
                m.put("city", b.getCity());
                m.put("state", b.getState());
                m.put("gstin", b.getGstin());
                m.put("status", b.getStatus());
                m.put("createdAt", b.getCreatedAt());
                return m;
            }).toList());
            root.put("branches", ds.branches().stream().map(b -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", b.getId());
                m.put("businessId", b.getBusinessId());
                m.put("branchName", b.getBranchName());
                m.put("branchCode", b.getBranchCode());
                m.put("managerName", b.getManagerName());
                m.put("email", b.getEmail());
                m.put("phone", b.getPhone());
                m.put("city", b.getCity());
                m.put("state", b.getState());
                m.put("status", b.getStatus());
                return m;
            }).toList());
            root.put("users", ds.users().stream().map(u -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", u.getId());
                m.put("username", u.getUsername());
                m.put("fullName", u.getFullName());
                m.put("email", u.getEmail());
                m.put("phone", u.getPhone());
                m.put("role", u.getRole());
                m.put("userScope", u.getUserScope());
                m.put("businessId", u.getBusinessId());
                m.put("branchId", u.getBranchId());
                m.put("active", u.getActive());
                m.put("lastLoginAt", u.getLastLoginAt());
                return m;
            }).toList());
            root.put("subscriptions", ds.subscriptions());
            root.put("plans", ds.plans());
            root.put("payments", ds.payments().stream().map(p -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", p.getId());
                m.put("paymentRef", p.getPaymentRef());
                m.put("businessId", p.getBusinessId());
                m.put("branchId", p.getBranchId());
                m.put("planId", p.getPlanId());
                m.put("gateway", p.getGateway());
                m.put("taxableAmount", p.getTaxableAmount());
                m.put("totalAmount", p.getTotalAmount());
                m.put("refundedAmount", p.getRefundedAmount());
                m.put("status", p.getStatus());
                m.put("paidAtUtc", p.getPaidAtUtc());
                return m;
            }).toList());
            root.put("invoices", ds.invoices());
            root.put("refunds", ds.refunds());
            root.put("supportTickets", ds.supportTickets());
            root.put("auditLogs", ds.auditLogs());

            return objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(root).getBytes(StandardCharsets.UTF_8);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to serialize Super Admin JSON backup: " + ex.getMessage(), ex);
        }
    }

    private String buildEmailHtml(
            LocalDate todayIst,
            String companyName,
            String downloadedFormat,
            String recipientEmail,
            FullBackupDataset ds,
            BigDecimal settledRevenue
    ) {
        String triggerLabel = downloadedFormat != null
                ? "Triggered on Backup Download (" + downloadedFormat + ")"
                : "On-Demand Complete Backup Dispatch";
        return "<!DOCTYPE html><html><body style='font-family: -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Arial, sans-serif; background:#F8FAFC; padding:24px; color:#0F172A;'>"
                + "<div style='max-width:620px; margin:0 auto; background:#FFFFFF; border:1px solid #E2E8F0; border-radius:14px; overflow:hidden;'>"
                + "<div style='background:linear-gradient(135deg,#0F274D,#1C488D); padding:24px; color:#FFFFFF;'>"
                + "<div style='font-size:12px; text-transform:uppercase; letter-spacing:0.08em; color:#BFDBFE; font-weight:700;'>" + companyName + "</div>"
                + "<h2 style='margin:6px 0 4px; font-size:20px;'>Complete System Backup (All Historical Data)</h2>"
                + "<div style='font-size:13px; color:#DBEAFE;'>" + triggerLabel + " • Up to " + todayIst.format(DATE_FMT) + " (IST)</div>"
                + "</div>"
                + "<div style='padding:22px 24px;'>"
                + "<p style='margin:0 0 14px; font-size:14px; color:#334155;'>"
                + "Your complete platform backup from inception in <strong>Excel (.xlsx)</strong>, <strong>PDF Audit Report (.pdf)</strong>, and <strong>JSON (.json)</strong> formats is attached."
                + "</p>"
                + "<table style='width:100%; border-collapse:collapse; font-size:13.5px; margin-bottom:16px;'>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Registered Businesses</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.businesses().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Total Branches</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.branches().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Total Users</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.users().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Subscriptions &amp; Free Trials</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.subscriptions().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Subscription Plans</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.plans().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Platform Payments</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.payments().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; color:#64748B;'>Tax Invoices / Refunds / Tickets / Audit Logs</td><td style='padding:8px 10px; border-bottom:1px solid #E2E8F0; font-weight:700; text-align:right;'>" + ds.invoices().size() + " / " + ds.refunds().size() + " / " + ds.supportTickets().size() + " / " + ds.auditLogs().size() + "</td></tr>"
                + "<tr><td style='padding:8px 10px; color:#0F274D; font-weight:700;'>Settled Platform Revenue</td><td style='padding:8px 10px; color:#047857; font-weight:800; text-align:right;'>INR " + settledRevenue.toPlainString() + "</td></tr>"
                + "</table>"
                + "<div style='font-size:12px; color:#64748B; background:#F8FAFC; padding:10px 12px; border-radius:8px; border:1px solid #E2E8F0;'>"
                + "Delivered strictly to registered email <strong>" + recipientEmail + "</strong> upon backup download (monthly auto-backup is disabled)."
                + "</div></div></div></body></html>";
    }

    private void writeRow(Sheet sheet, int rowIndex, CellStyle style, String... values) {
        Row row = sheet.createRow(rowIndex);
        for (int i = 0; i < values.length; i++) {
            Cell cell = row.createCell(i);
            cell.setCellValue(values[i] != null ? values[i] : "");
            if (style != null) cell.setCellStyle(style);
        }
    }

    private void addPdfSectionTitle(Document doc, String text, Font font) throws Exception {
        Paragraph p = new Paragraph(text, font);
        p.setSpacingBefore(10);
        p.setSpacingAfter(4);
        doc.add(p);
    }

    private PdfPTable createStyledTable(String[] headers, Font thFont) {
        PdfPTable table = new PdfPTable(headers.length);
        table.setWidthPercentage(100);
        table.setSpacingAfter(6);
        for (String h : headers) {
            PdfPCell cell = new PdfPCell(new Phrase(h, thFont));
            cell.setBackgroundColor(new Color(20, 55, 110));
            cell.setPadding(5);
            table.addCell(cell);
        }
        table.setHeaderRows(1);
        return table;
    }

    private void addTableRow(PdfPTable table, Font tdFont, String... values) {
        for (String v : values) {
            PdfPCell cell = new PdfPCell(new Phrase(v != null ? v : "", tdFont));
            cell.setPadding(4);
            table.addCell(cell);
        }
    }

    private String str(Object val) {
        return val != null ? String.valueOf(val) : "";
    }

    private String getSetting(String key, String fallback) {
        return settingRepository.findBySettingKey(key)
                .map(PlatformSetting::getSettingValue)
                .filter(v -> v != null && !v.isBlank())
                .orElse(fallback);
    }
}
