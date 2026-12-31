package com.ajalkar.cafe.platform;

import com.ajalkar.cafe.dto.RegisterUserRequestDto;
import com.ajalkar.cafe.entity.CafeBill;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.entity.enums.BillStatus;
import com.ajalkar.cafe.platform.entity.AccountDeletionRequest;
import com.ajalkar.cafe.platform.entity.LegalConsent;
import com.ajalkar.cafe.platform.repository.AccountDeletionRequestRepository;
import com.ajalkar.cafe.platform.repository.LegalConsentRepository;
import com.ajalkar.cafe.repository.CafeBillRepository;
import com.ajalkar.cafe.repository.CafeBusinessRepository;
import com.ajalkar.cafe.repository.CafeSettingRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
class AccountDeletionAndLegalConsentIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private CafeUserRepository userRepository;

    @Autowired
    private CafeBusinessRepository businessRepository;

    @Autowired
    private CafeSettingRepository settingRepository;

    @Autowired
    private CafeBillRepository billRepository;

    @Autowired
    private LegalConsentRepository legalConsentRepository;

    @Autowired
    private AccountDeletionRequestRepository deletionRequestRepository;

    @Test
    void registrationRequiresMandatoryTermsAndPrivacyConsent() throws Exception {
        RegisterUserRequestDto reqWithoutConsent = RegisterUserRequestDto.builder()
                .fullName("No Consent Owner")
                .businessName("No Consent Cafe")
                .username("noconsent_" + System.currentTimeMillis())
                .email("noconsent_" + System.currentTimeMillis() + "@test.com")
                .password("Test@1234")
                .businessType("SINGLE")
                .termsAccepted(false)
                .privacyAccepted(false)
                .build();

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reqWithoutConsent)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Terms & Conditions")));
    }

    @Test
    void fullLifecycleLegalConsentAndAuthenticatedAccountDeletionPreservesFinancialBills() throws Exception {
        long ts = System.currentTimeMillis();
        String email = "privacy_owner_" + ts + "@test.com";
        String username = "privacyowner_" + ts;

        RegisterUserRequestDto validReq = RegisterUserRequestDto.builder()
                .fullName("Privacy Owner")
                .businessName("Privacy Roastery " + ts)
                .username(username)
                .email(email)
                .password("Privacy@123")
                .phone("9876501234")
                .address("12 FC Road")
                .city("Pune")
                .state("Maharashtra")
                .businessType("SINGLE")
                .userRole("SINGLE_USER")
                .termsAccepted(true)
                .privacyAccepted(true)
                .legalVersion("1.0")
                .consentSource("WEB")
                .build();

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(validReq)))
                .andExpect(status().isOk())
                .andReturn();

        JsonNode json = objectMapper.readTree(regRes.getResponse().getContentAsString());
        String token = json.get("token").asText();
        long userId = json.get("user").get("id").asLong();
        long bizId = json.get("business").get("id").asLong();

        CafeUser createdUser = userRepository.findById(userId).orElseThrow();
        assertTrue(Boolean.TRUE.equals(createdUser.getTermsAccepted()));
        assertTrue(Boolean.TRUE.equals(createdUser.getPrivacyAccepted()));
        assertEquals("1.0", createdUser.getLegalVersion());

        List<LegalConsent> consents = legalConsentRepository.findByUserIdOrderByAcceptedAtUtcDesc(userId);
        assertFalse(consents.isEmpty());
        assertEquals("REGISTRATION_CONSENT", consents.get(0).getConsentType());

        // Create a statutory GST bill under this business to verify financial records remain preserved
        CafeBill statutoryBill = billRepository.save(CafeBill.builder()
                .id("BILL-PRIV-" + ts)
                .businessId(bizId)
                .branchId(createdUser.getBranchId())
                .billNumber("INV-PRIV-" + ts)
                .orderId(1L)
                .orderNumber("ORD-PRIV-" + ts)
                .subtotal(new BigDecimal("100.00"))
                .taxableAmount(new BigDecimal("100.00"))
                .gstRate(new BigDecimal("5.00"))
                .gstAmount(new BigDecimal("5.00"))
                .grandTotal(new BigDecimal("105.00"))
                .status(BillStatus.PAID)
                .build());

        // Wrong password must reject deletion
        mockMvc.perform(post("/api/account/delete")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "password", "WrongPass!",
                                "deleteBusiness", true
                        ))))
                .andExpect(status().isBadRequest());

        // Correct password deletes/anonymizes personal data while keeping statutory bill
        MvcResult delRes = mockMvc.perform(post("/api/account/delete")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "password", "Privacy@123",
                                "reason", "Closing outlet",
                                "deleteBusiness", true,
                                "source", "WEB_SETTINGS"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("COMPLETED")))
                .andExpect(jsonPath("$.data.financialRecordsPreserved", is(true)))
                .andReturn();

        String refCode = objectMapper.readTree(delRes.getResponse().getContentAsString())
                .get("data").get("referenceCode").asText();

        CafeUser deletedUser = userRepository.findById(userId).orElseThrow();
        assertFalse(Boolean.TRUE.equals(deletedUser.getActive()));
        assertNull(deletedUser.getEmail());
        assertNull(deletedUser.getPhone());
        assertTrue(deletedUser.getUsername().startsWith("deleted_"));

        var deletedBiz = businessRepository.findById(bizId).orElseThrow();
        assertEquals("ARCHIVED", deletedBiz.getStatus());
        assertNull(deletedBiz.getEmail());

        var scrubbedSettings = settingRepository.findByBusinessId(bizId).orElseThrow();
        assertNull(scrubbedSettings.getAccountNumber());
        assertNull(scrubbedSettings.getEmail());

        assertTrue(billRepository.findById(statutoryBill.getId()).isPresent(),
                "Statutory GST bills must remain preserved for tax compliance");

        AccountDeletionRequest savedReq = deletionRequestRepository.findByReferenceCode(refCode).orElseThrow();
        assertEquals("COMPLETED", savedReq.getStatus());
        assertTrue(Boolean.TRUE.equals(savedReq.getFinancialRecordsPreserved()));
    }

    @Test
    void publicDeletionRequestWorksWithoutAuthentication() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/public/account-deletion-request")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "identifier", "external.user@example.com",
                                "reason", "Submitted via Google Play Store link",
                                "deleteBusiness", false,
                                "source", "PUBLIC_WEB_REQUEST"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status", is("PENDING_VERIFICATION")))
                .andExpect(jsonPath("$.data.referenceCode", startsWith("DEL-")))
                .andReturn();

        String refCode = objectMapper.readTree(res.getResponse().getContentAsString())
                .get("data").get("referenceCode").asText();

        mockMvc.perform(get("/api/public/account-deletion-status/" + refCode))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.referenceCode", is(refCode)))
                .andExpect(jsonPath("$.data.status", is("PENDING_VERIFICATION")));
    }
}
