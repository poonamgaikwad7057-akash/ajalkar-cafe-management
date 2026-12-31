package com.ajalkar.cafe.security;

import com.ajalkar.cafe.dto.LoginRequestDto;
import com.ajalkar.cafe.entity.CafeBranch;
import com.ajalkar.cafe.entity.CafeBusiness;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.platform.entity.Product;
import com.ajalkar.cafe.platform.entity.Subscription;
import com.ajalkar.cafe.platform.entity.SubscriptionPlan;
import com.ajalkar.cafe.platform.repository.ProductRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionPlanRepository;
import com.ajalkar.cafe.platform.repository.SubscriptionRepository;
import com.ajalkar.cafe.repository.CafeBranchRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
public class CafeSecurityIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CafeUserRepository userRepository;

    @Autowired
    private CafeBusinessRepository businessRepository;

    @Autowired
    private CafeBranchRepository branchRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private SubscriptionPlanRepository planRepository;

    @Autowired
    private SubscriptionRepository subscriptionRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @BeforeEach
    void setUpUsers() {
        userRepository.deleteAll();

        // Ensure Business #1, Branch #1, and active entitlement exist when platform catalog is present
        CafeBusiness biz1 = businessRepository.findById(1L).orElseGet(() ->
                businessRepository.save(CafeBusiness.builder()
                        .businessName("Security Cafe").businessType("SINGLE").status("ACTIVE").build()));
        Long bizId = biz1.getId();
        CafeBranch br1 = branchRepository.findByBusinessId(bizId).stream().findFirst().orElseGet(() ->
                branchRepository.save(CafeBranch.builder()
                        .businessId(bizId).branchName("Sec HQ").branchCode("SEC-01").status("ACTIVE").build()));

        productRepository.findByCode("CAFE").ifPresent(cafe -> {
            if (subscriptionRepository.findByBusinessIdOrderByCreatedAtDesc(bizId).isEmpty()) {
                SubscriptionPlan plan = planRepository.findAll().stream().findFirst().orElseGet(() ->
                        planRepository.save(SubscriptionPlan.builder()
                                .productId(cafe.getId()).code("SEC_TRIAL").name("Security Trial")
                                .planType("TRIAL").durationDays(28).basePrice(BigDecimal.ZERO)
                                .gstRate(BigDecimal.ZERO).finalPrice(BigDecimal.ZERO)
                                .status("ACTIVE").active(true).build()));
                LocalDateTime now = LocalDateTime.now(ZoneOffset.UTC);
                subscriptionRepository.save(Subscription.builder()
                        .businessId(bizId).branchId(br1.getId()).productId(cafe.getId())
                        .planId(plan.getId()).planType("TRIAL").status("ACTIVE")
                        .startsAtUtc(now).expiresAtUtc(now.plusDays(28)).active(true).build());
            }
        });

        // 1. Seed Admin user with BCrypt hashed password
        CafeUser adminUser = CafeUser.builder()
                .businessId(bizId)
                .branchId(br1.getId())
                .username("admin_sec")
                .password(passwordEncoder.encode("AdminSec@123"))
                .role("ADMIN")
                .fullName("Security Admin")
                .email("admin_sec@cafe.com")
                .active(true)
                .build();
        userRepository.save(adminUser);

        // 2. Seed Cashier user with BCrypt hashed password
        CafeUser cashierUser = CafeUser.builder()
                .businessId(bizId)
                .branchId(br1.getId())
                .username("cashier_sec")
                .password(passwordEncoder.encode("CashierSec@123"))
                .role("CASHIER")
                .fullName("Security Cashier")
                .email("cashier_sec@cafe.com")
                .active(true)
                .build();
        userRepository.save(cashierUser);

        // 3. Seed Legacy user with plaintext password
        CafeUser legacyUser = CafeUser.builder()
                .businessId(bizId)
                .branchId(br1.getId())
                .username("legacy_plain")
                .password("PlaintextSecret999")
                .role("CASHIER")
                .fullName("Legacy Staff")
                .email("legacy_plain@cafe.com")
                .active(true)
                .build();
        userRepository.save(legacyUser);
    }

    private String loginAndGetToken(String username, String password) throws Exception {
        LoginRequestDto req = new LoginRequestDto();
        req.setUsername(username);
        req.setPassword(password);

        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode root = objectMapper.readTree(result.getResponse().getContentAsString());
        return root.get("token").asText();
    }

    @Test
    @DisplayName("Valid login returns genuine JWT token and user profile")
    void testValidLoginReturnsJwtAndUserInfo() throws Exception {
        LoginRequestDto req = new LoginRequestDto();
        req.setUsername("admin_sec");
        req.setPassword("AdminSec@123");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.tokenType", is("Bearer")))
                .andExpect(jsonPath("$.user.username", is("admin_sec")))
                .andExpect(jsonPath("$.user.roles", hasItem("ADMIN")))
                .andExpect(jsonPath("$.business.id", notNullValue()));
    }

    @Test
    @DisplayName("Invalid login with incorrect password returns 400 Bad Request")
    void testInvalidLoginReturnsBadRequest() throws Exception {
        LoginRequestDto req = new LoginRequestDto();
        req.setUsername("admin_sec");
        req.setPassword("WrongPassword@123");

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Invalid username or password")));
    }

    @Test
    @DisplayName("Unauthenticated request to protected endpoint returns 401 Unauthorized")
    void testUnauthenticatedAccessReturns401() throws Exception {
        mockMvc.perform(get("/api/cafe/orders"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)))
                .andExpect(jsonPath("$.error", is("Unauthorized")));
    }

    @Test
    @DisplayName("Request with invalid Bearer token returns 401 Unauthorized")
    void testInvalidJwtReturns401() throws Exception {
        mockMvc.perform(get("/api/cafe/orders")
                        .header("Authorization", "Bearer invalid.fake.token"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status", is(401)));
    }

    @Test
    @DisplayName("Cashier role is forbidden (403) from accessing admin reports")
    void testCashierForbiddenFromReports() throws Exception {
        String cashierToken = loginAndGetToken("cashier_sec", "CashierSec@123");

        mockMvc.perform(get("/api/cafe/reports/analytics")
                        .header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status", is(403)))
                .andExpect(jsonPath("$.error", is("Forbidden")));
    }

    @Test
    @DisplayName("Admin role can successfully access admin reports")
    void testAdminCanAccessReports() throws Exception {
        String adminToken = loginAndGetToken("admin_sec", "AdminSec@123");

        mockMvc.perform(get("/api/cafe/reports/analytics")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Cashier role can access permitted POS billing endpoints")
    void testCashierCanAccessBills() throws Exception {
        String cashierToken = loginAndGetToken("cashier_sec", "CashierSec@123");

        mockMvc.perform(get("/api/cafe/bills")
                        .header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isOk());
    }

    @Test
    @DisplayName("Legacy plaintext password is automatically upgraded to BCrypt on successful login")
    void testLegacyPlaintextPasswordAutoMigration() throws Exception {
        // Assert initial password is raw plaintext
        CafeUser userBefore = userRepository.findByUsername("legacy_plain").orElseThrow();
        assertEquals("PlaintextSecret999", userBefore.getPassword());

        // Perform login with plaintext password
        String token = loginAndGetToken("legacy_plain", "PlaintextSecret999");
        assertNotNull(token);
        assertTrue(jwtTokenProvider.validateToken(token));

        // Assert database record has been upgraded to BCrypt hash
        CafeUser userAfter = userRepository.findByUsername("legacy_plain").orElseThrow();
        assertNotEquals("PlaintextSecret999", userAfter.getPassword());
        assertTrue(userAfter.getPassword().startsWith("$2a$") || userAfter.getPassword().startsWith("$2b$"));
        assertTrue(passwordEncoder.matches("PlaintextSecret999", userAfter.getPassword()));

        // Subsequent login with BCrypt hash succeeds
        String secondToken = loginAndGetToken("legacy_plain", "PlaintextSecret999");
        assertNotNull(secondToken);
    }

    @Test
    @DisplayName("CORS allows configured trusted origin and rejects unconfigured origin")
    void testCorsAllowedAndRejectedOrigins() throws Exception {
        // Trusted origin: http://localhost:5173
        mockMvc.perform(options("/api/cafe/orders")
                        .header("Origin", "http://localhost:5173")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));

        // Untrusted origin: http://malicious-site.com
        mockMvc.perform(options("/api/cafe/orders")
                        .header("Origin", "http://malicious-site.com")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());

        // Public QR self-service ordering permits mobile guest requests from any LAN IP origin
        mockMvc.perform(options("/api/public/qr/orders")
                        .header("Origin", "http://192.168.1.70")
                        .header("Access-Control-Request-Method", "POST"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://192.168.1.70"));

        mockMvc.perform(post("/api/public/qr/orders")
                        .header("Origin", "http://192.168.1.70:5173")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"businessId\":1,\"items\":[]}"))
                .andExpect(status().isBadRequest());
    }
}
