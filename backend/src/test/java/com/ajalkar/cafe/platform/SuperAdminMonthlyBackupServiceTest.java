package com.ajalkar.cafe.platform;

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
import com.ajalkar.cafe.platform.service.AuditLogService;
import com.ajalkar.cafe.platform.service.SuperAdminMonthlyBackupService;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.ajalkar.cafe.security.CafeUserPrincipal;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Method;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class SuperAdminMonthlyBackupServiceTest {

    private CafeBusinessRepository businessRepository;
    private CafeBranchRepository branchRepository;
    private CafeUserRepository userRepository;
    private SubscriptionRepository subscriptionRepository;
    private SubscriptionPlanRepository planRepository;
    private PlatformPaymentRepository paymentRepository;
    private PlatformInvoiceRepository invoiceRepository;
    private RefundRepository refundRepository;
    private SupportTicketRepository supportTicketRepository;
    private PlatformSettingRepository settingRepository;
    private PlatformNotificationRepository notificationRepository;
    private AuditLogRepository auditLogRepository;
    private AuditLogService auditLogService;
    private JavaMailSender mailSender;
    private SuperAdminMonthlyBackupService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        businessRepository = Mockito.mock(CafeBusinessRepository.class);
        branchRepository = Mockito.mock(CafeBranchRepository.class);
        userRepository = Mockito.mock(CafeUserRepository.class);
        subscriptionRepository = Mockito.mock(SubscriptionRepository.class);
        planRepository = Mockito.mock(SubscriptionPlanRepository.class);
        paymentRepository = Mockito.mock(PlatformPaymentRepository.class);
        invoiceRepository = Mockito.mock(PlatformInvoiceRepository.class);
        refundRepository = Mockito.mock(RefundRepository.class);
        supportTicketRepository = Mockito.mock(SupportTicketRepository.class);
        settingRepository = Mockito.mock(PlatformSettingRepository.class);
        notificationRepository = Mockito.mock(PlatformNotificationRepository.class);
        auditLogRepository = Mockito.mock(AuditLogRepository.class);
        auditLogService = Mockito.mock(AuditLogService.class);
        mailSender = Mockito.mock(JavaMailSender.class);

        ObjectProvider<JavaMailSender> provider = Mockito.mock(ObjectProvider.class);
        when(provider.getIfAvailable()).thenReturn(mailSender);

        ObjectMapper mapper = new ObjectMapper();
        mapper.registerModule(new JavaTimeModule());

        service = new SuperAdminMonthlyBackupService(
                businessRepository,
                branchRepository,
                userRepository,
                subscriptionRepository,
                planRepository,
                paymentRepository,
                invoiceRepository,
                refundRepository,
                supportTicketRepository,
                settingRepository,
                notificationRepository,
                auditLogRepository,
                auditLogService,
                provider,
                mapper
        );
    }

    @AfterEach
    void clearSecurity() {
        SecurityContextHolder.clearContext();
    }

    private void stubFullDataset() {
        when(settingRepository.findBySettingKey("platform.company_name")).thenReturn(Optional.of(
                PlatformSetting.builder().settingKey("platform.company_name").settingValue("Ajalkar InfoTech").build()
        ));
        when(settingRepository.findBySettingKey("email.sender_email")).thenReturn(Optional.of(
                PlatformSetting.builder().settingKey("email.sender_email").settingValue("sender@ajalkar.com").build()
        ));
        when(businessRepository.findAll()).thenReturn(List.of(
                CafeBusiness.builder().id(1L).businessName("Espresso Hub").businessType("MULTIPLE").status("ACTIVE").build()
        ));
        when(branchRepository.findAll()).thenReturn(List.of(
                CafeBranch.builder().id(1L).businessId(1L).branchCode("HQ-1").branchName("HQ").status("ACTIVE").build()
        ));
        when(userRepository.findAll()).thenReturn(List.of(
                CafeUser.builder().id(1L).username("admin").fullName("Admin").email("admin@ajalkar.com").role("ADMIN").userScope("BUSINESS").active(true).build()
        ));
        when(subscriptionRepository.findAll()).thenReturn(List.of(
                Subscription.builder().id(1L).businessId(1L).branchId(1L).planId(1L).planType("YEARLY").status("ACTIVE")
                        .startsAtUtc(LocalDateTime.now().minusMonths(6)).build(),
                Subscription.builder().id(2L).businessId(1L).branchId(1L).planId(2L).planType("TRIAL").status("TRIAL")
                        .startsAtUtc(LocalDateTime.now().minusDays(5)).build()
        ));
        when(planRepository.findAll()).thenReturn(List.of(
                SubscriptionPlan.builder().id(1L).productId(1L).code("CAFE_YEARLY").name("Yearly Plan").planType("YEARLY")
                        .basePrice(new BigDecimal("2999.00")).finalPrice(new BigDecimal("3538.82")).status("ACTIVE").build()
        ));
        when(paymentRepository.findAll()).thenReturn(List.of(
                PlatformPayment.builder().id(1L).paymentRef("PAY-1").businessId(1L).branchId(1L).planId(1L)
                        .totalAmount(new BigDecimal("3538.82")).status("SUCCESS").build()
        ));
        when(invoiceRepository.findAll()).thenReturn(List.of(
                PlatformInvoice.builder().id(1L).invoiceNumber("INV-2026-001").paymentId(1L).businessId(1L).branchId(1L)
                        .productName("Cafe Billing").planName("Yearly Plan").businessName("Espresso Hub").branchName("HQ")
                        .finalAmount(new BigDecimal("3538.82")).paymentStatus("PAID").build()
        ));
        when(refundRepository.findAll()).thenReturn(List.of(
                Refund.builder().id(1L).refundRef("REF-1").paymentId(1L).businessId(1L).branchId(1L)
                        .amount(new BigDecimal("100.00")).status("PROCESSED").build()
        ));
        when(supportTicketRepository.findAll()).thenReturn(List.of(
                SupportTicket.builder().id(1L).ticketNumber("TKT-1").businessId(1L).createdByUserId(1L)
                        .subject("Printer Issue").description("Details").status("OPEN").build()
        ));
        when(auditLogRepository.findAll()).thenReturn(List.of(
                AuditLog.builder().id(1L).username("admin").module("AUTH").action("LOGIN").result("SUCCESS").build()
        ));
    }

    @Test
    void automaticMonthlyCronIsDisabled() throws Exception {
        Method m = SuperAdminMonthlyBackupService.class.getMethod("scheduledMonthlyBackupJob");
        Scheduled scheduled = m.getAnnotation(Scheduled.class);
        assertNull(scheduled, "Monthly automatic scheduled backup must be disabled (emailed on download instead)");
    }

    @Test
    void executeAndEmailBackupDispatchesToConfiguredPlatformEmailWhenNoUserEmail() {
        when(settingRepository.findBySettingKey("platform.email")).thenReturn(Optional.of(
                PlatformSetting.builder().settingKey("platform.email").settingValue("owner-backup@ajalkar.com").build()
        ));
        stubFullDataset();

        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        when(notificationRepository.save(any(PlatformNotification.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> res = service.executeAndEmailBackup(true, "EXCEL");

        assertEquals("owner-backup@ajalkar.com", res.get("recipientEmail"));
        assertEquals(1, res.get("businesses"));
        assertEquals(2, res.get("subscriptions"));
        assertEquals(1, res.get("invoices"));
        assertEquals(1, res.get("refunds"));
        assertEquals(1, res.get("supportTickets"));
        assertEquals(1, res.get("auditLogs"));
        verify(mailSender, times(1)).send(mimeMessage);
        verify(auditLogService, times(1)).record(
                eq("BACKUP"), eq("MONTHLY_BACKUP_EMAIL_SENT"), eq("PLATFORM_BACKUP"),
                anyString(), isNull(), isNull(), isNull(), isNull(), any(), eq("SUCCESS")
        );
    }

    @Test
    void resolveRegisteredEmailPrefersConfiguredNonPlaceholderPlatformEmailOverBootstrapUser() {
        CafeUserPrincipal principal = CafeUserPrincipal.builder()
                .id(3L)
                .username("superadmin")
                .password("pass")
                .role("SUPER_ADMIN")
                .userScope("PLATFORM")
                .email("superadmin@ajalkar.com")
                .active(true)
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
        when(userRepository.findById(3L)).thenReturn(Optional.of(
                CafeUser.builder().id(3L).username("superadmin").email("superadmin@ajalkar.com").build()
        ));
        when(settingRepository.findBySettingKey("platform.email")).thenReturn(Optional.of(
                PlatformSetting.builder().settingKey("platform.email").settingValue("poonamg7057@gmail.com").build()
        ));
        stubFullDataset();

        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        when(notificationRepository.save(any(PlatformNotification.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> res = service.executeAndEmailBackup(true, "PDF");

        assertEquals("poonamg7057@gmail.com", res.get("recipientEmail"));
        verify(mailSender, times(1)).send(mimeMessage);
    }

    @Test
    void resolveRegisteredEmailFallsBackToLoggedInUserRegisteredEmailWhenPlatformEmailIsDefault() {
        CafeUserPrincipal principal = CafeUserPrincipal.builder()
                .id(99L)
                .username("sa_custom")
                .password("pass")
                .role("SUPER_ADMIN")
                .userScope("PLATFORM")
                .email("registered.owner@gmail.com")
                .active(true)
                .build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
        when(userRepository.findById(99L)).thenReturn(Optional.of(
                CafeUser.builder().id(99L).username("sa_custom").email("registered.owner@gmail.com").build()
        ));
        when(settingRepository.findBySettingKey("platform.email")).thenReturn(Optional.of(
                PlatformSetting.builder().settingKey("platform.email").settingValue("support@ajalkar.com").build()
        ));
        stubFullDataset();

        MimeMessage mimeMessage = new MimeMessage(Session.getInstance(new Properties()));
        when(mailSender.createMimeMessage()).thenReturn(mimeMessage);
        when(notificationRepository.save(any(PlatformNotification.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> res = service.executeAndEmailBackup(true, "PDF");

        assertEquals("registered.owner@gmail.com", res.get("recipientEmail"));
        verify(mailSender, times(1)).send(mimeMessage);
    }

    @Test
    void generateFullBackupFileIncludesAllHistoricalRecordsAcrossFormats() {
        stubFullDataset();

        SuperAdminMonthlyBackupService.GeneratedBackupFile excel = service.generateFullBackupFile("EXCEL");
        assertTrue(excel.bytes().length > 0);
        assertTrue(excel.filename().endsWith(".xlsx"));

        SuperAdminMonthlyBackupService.GeneratedBackupFile pdf = service.generateFullBackupFile("PDF");
        assertTrue(pdf.bytes().length > 0);
        assertTrue(pdf.filename().endsWith(".pdf"));

        SuperAdminMonthlyBackupService.GeneratedBackupFile json = service.generateFullBackupFile("JSON");
        assertTrue(json.filename().endsWith(".json"));
        String jsonStr = new String(json.bytes(), StandardCharsets.UTF_8);
        assertTrue(jsonStr.contains("ALL_HISTORICAL_DATA_FROM_INCEPTION"));
        assertTrue(jsonStr.contains("Espresso Hub"));
        assertTrue(jsonStr.contains("INV-2026-001"));
        assertTrue(jsonStr.contains("REF-1"));
        assertTrue(jsonStr.contains("TKT-1"));
        assertTrue(jsonStr.contains("YEARLY"));
        assertTrue(jsonStr.contains("TRIAL"));
    }
}
