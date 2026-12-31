package com.ajalkar.cafe.platform;

import com.ajalkar.cafe.dto.RegisterUserRequestDto;
import com.ajalkar.cafe.entity.CafeUser;
import com.ajalkar.cafe.platform.entity.PlatformSetting;
import com.ajalkar.cafe.platform.repository.PlatformSettingRepository;
import com.ajalkar.cafe.repository.CafeUserRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Properties;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "app.security.superadmin-mandatory-email-2fa=true",
        "spring.mail.username=noreply@ajalkar.com"
})
class TwoFactorEmailAuthIntegrationTest {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private CafeUserRepository userRepository;
    @Autowired private PlatformSettingRepository platformSettingRepository;
    @Autowired private PasswordEncoder passwordEncoder;

    @MockitoBean
    private JavaMailSender mailSender;

    private static final Pattern CODE_PATTERN = Pattern.compile("(\\d{6})");

    @BeforeEach
    void setupMailAndAdmin() {
        when(mailSender.createMimeMessage()).thenAnswer(inv -> new MimeMessage(Session.getInstance(new Properties())));

        CafeUser sa = userRepository.findByEmailIgnoreCase("sa-2fa@ajalkar.com").orElse(null);
        if (sa == null) {
            userRepository.save(CafeUser.builder()
                    .username("sa2fa")
                    .email("sa-2fa@ajalkar.com")
                    .fullName("2FA Super Admin")
                    .password(passwordEncoder.encode("Super2FA@2026"))
                    .role("SUPER_ADMIN")
                    .userScope("PLATFORM")
                    .active(true)
                    .failedLoginAttempts(0)
                    .build());
        } else {
            sa.setPassword(passwordEncoder.encode("Super2FA@2026"));
            sa.setActive(true);
            sa.setFailedLoginAttempts(0);
            sa.setLockedUntil(null);
            userRepository.save(sa);
        }
    }

    private String captureLastOtpFromMail() throws Exception {
        ArgumentCaptor<MimeMessage> captor = ArgumentCaptor.forClass(MimeMessage.class);
        verify(mailSender, atLeastOnce()).send(captor.capture());
        var all = captor.getAllValues();
        MimeMessage lastMsg = all.get(all.size() - 1);
        String subject = lastMsg.getSubject();
        Matcher m = CODE_PATTERN.matcher(subject != null ? subject : "");
        assertTrue(m.find(), "Expected 6-digit OTP in email subject: " + subject);
        return m.group(1);
    }

    @Test
    void superAdminMandatoryEmailTwoFactorFlow() throws Exception {
        // Step 1: password alone triggers Email OTP challenge and returns no token
        mockMvc.perform(post("/api/superadmin/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "sa-2fa@ajalkar.com",
                                "password", "Super2FA@2026"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.requiresTwoFactor", is(true)))
                .andExpect(jsonPath("$.data.twoFactorMethod", is("EMAIL_OTP")))
                .andExpect(jsonPath("$.data.maskedEmail", containsString("@ajalkar.com")))
                .andExpect(jsonPath("$.data.token").doesNotExist());

        String otp = captureLastOtpFromMail();

        // Wrong OTP fails
        mockMvc.perform(post("/api/superadmin/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "sa-2fa@ajalkar.com",
                                "password", "Super2FA@2026",
                                "totpCode", "000000"
                        ))))
                .andExpect(status().isBadRequest());

        // Real OTP completes sign-in and issues JWT
        MvcResult okRes = mockMvc.perform(post("/api/superadmin/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "sa-2fa@ajalkar.com",
                                "password", "Super2FA@2026",
                                "totpCode", otp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.token", notNullValue()))
                .andExpect(jsonPath("$.data.user.twoFactorEnabled", is(true)))
                .andReturn();

        String token = objectMapper.readTree(okRes.getResponse().getContentAsString())
                .get("data").get("token").asText();

        // Cannot disable mandatory Super Admin 2FA
        mockMvc.perform(post("/api/account/2fa/disable")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("password", "Super2FA@2026"))))
                .andExpect(status().isBadRequest());
    }

    @Test
    void cafeUserOptionalEmailTwoFactorEnableLoginAndDisable() throws Exception {
        long ts = System.currentTimeMillis();
        String email = "cafe2fa-" + ts + "@ajalkar.com";

        RegisterUserRequestDto reg = RegisterUserRequestDto.builder()
                .fullName("Cafe 2FA Owner")
                .businessName("2FA Brew " + ts)
                .username("cafe2fa_" + ts)
                .email(email)
                .password("Cafe2FA@123")
                .phone("9876543210")
                .industryType("CAFE")
                .businessType("SINGLE")
                .userRole("SINGLE_USER")
                .role("SINGLE_USER")
                .termsAccepted(true)
                .privacyAccepted(true)
                .build();

        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(reg)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andReturn();

        String token = objectMapper.readTree(regRes.getResponse().getContentAsString()).get("token").asText();

        // Initially disabled
        mockMvc.perform(get("/api/account/2fa/status")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.twoFactorEnabled", is(false)))
                .andExpect(jsonPath("$.data.mandatory", is(false)));

        // Send setup OTP and verify to enable
        mockMvc.perform(post("/api/account/2fa/send-setup-otp")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.maskedEmail", containsString("@ajalkar.com")));

        String setupOtp = captureLastOtpFromMail();

        mockMvc.perform(post("/api/account/2fa/enable")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("otp", setupOtp))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.twoFactorEnabled", is(true)));

        // Now login requires Email OTP step
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", email,
                                "password", "Cafe2FA@123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.requiresTwoFactor", is(true)))
                .andExpect(jsonPath("$.twoFactorMethod", is("EMAIL_OTP")))
                .andExpect(jsonPath("$.token").doesNotExist());

        String loginOtp = captureLastOtpFromMail();

        MvcResult loginOk = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", email,
                                "password", "Cafe2FA@123",
                                "totpCode", loginOtp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.user.twoFactorEnabled", is(true)))
                .andReturn();

        String newToken = objectMapper.readTree(loginOk.getResponse().getContentAsString()).get("token").asText();

        // Disable 2FA with password
        mockMvc.perform(post("/api/account/2fa/disable")
                        .header("Authorization", "Bearer " + newToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("password", "Cafe2FA@123"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.twoFactorEnabled", is(false)));

        // Next login succeeds directly without OTP
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", email,
                                "password", "Cafe2FA@123"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token", notNullValue()))
                .andExpect(jsonPath("$.requiresTwoFactor").doesNotExist());
    }

    @Test
    void superAdminPlaceholderEmailFallsBackToPlatformEmailSetting() throws Exception {
        PlatformSetting setting = platformSettingRepository.findBySettingKey("platform.email").orElse(null);
        String originalPlatformEmail = setting != null ? setting.getSettingValue() : null;
        CafeUser tempAdmin = userRepository.findByEmailIgnoreCase("support@ajalkar.com").orElse(null);
        boolean createdTemp = (tempAdmin == null);

        try {
            if (setting != null) {
                setting.setSettingValue("real-owner-2fa@gmail.com");
                platformSettingRepository.save(setting);
            }
            if (tempAdmin == null) {
                tempAdmin = userRepository.save(CafeUser.builder()
                        .username("support_placeholder_" + System.currentTimeMillis())
                        .email("support@ajalkar.com")
                        .fullName("Placeholder Support Admin")
                        .password(passwordEncoder.encode("Super2FA@2026"))
                        .role("SUPER_ADMIN")
                        .userScope("PLATFORM")
                        .active(true)
                        .failedLoginAttempts(0)
                        .build());
            } else {
                tempAdmin.setPassword(passwordEncoder.encode("Super2FA@2026"));
                tempAdmin.setActive(true);
                tempAdmin.setLockedUntil(null);
                tempAdmin = userRepository.save(tempAdmin);
            }

            if (setting != null) {
                mockMvc.perform(post("/api/superadmin/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                        "email", "support@ajalkar.com",
                                        "password", "Super2FA@2026"
                                ))))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.requiresTwoFactor", is(true)))
                        .andExpect(jsonPath("$.data.twoFactorMethod", is("EMAIL_OTP")))
                        .andExpect(jsonPath("$.data.maskedEmail", is("re****a@gmail.com")));

                String otp = captureLastOtpFromMail();

                mockMvc.perform(post("/api/superadmin/auth/login")
                                .contentType(MediaType.APPLICATION_JSON)
                                .content(objectMapper.writeValueAsString(Map.of(
                                        "email", "support@ajalkar.com",
                                        "password", "Super2FA@2026",
                                        "totpCode", otp
                                ))))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.data.token", notNullValue()));
            }
        } finally {
            if (setting != null) {
                setting.setSettingValue(originalPlatformEmail);
                platformSettingRepository.save(setting);
            }
            if (createdTemp && tempAdmin != null) {
                userRepository.deleteById(tempAdmin.getId());
            }
        }
    }
}
