package com.ajalkar.cafe.config;

import com.ajalkar.cafe.security.CustomAccessDeniedHandler;
import com.ajalkar.cafe.security.JwtAuthenticationEntryPoint;
import com.ajalkar.cafe.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private final AppProperties appProperties;
    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final JwtAuthenticationEntryPoint authenticationEntryPoint;
    private final CustomAccessDeniedHandler accessDeniedHandler;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .csrf(csrf -> csrf.disable())
            .headers(headers -> headers
                .frameOptions(frame -> frame.sameOrigin())
                .contentTypeOptions(content -> {})
                .referrerPolicy(ref -> ref.policy(ReferrerPolicyHeaderWriter.ReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN))
                .httpStrictTransportSecurity(hsts -> hsts.includeSubDomains(true).maxAgeInSeconds(31536000))
                .contentSecurityPolicy(csp -> csp.policyDirectives(
                    "default-src 'self'; " +
                    "script-src 'self' https://checkout.razorpay.com 'unsafe-inline'; " +
                    "style-src 'self' 'unsafe-inline'; " +
                    "img-src 'self' data: blob: https:; " +
                    "font-src 'self' data:; " +
                    "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com ws: wss:; " +
                    "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com;"
                ))
            )
            .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .exceptionHandling(ex -> ex
                .authenticationEntryPoint(authenticationEntryPoint)
                .accessDeniedHandler(accessDeniedHandler)
            )
            .authorizeHttpRequests(auth -> auth
                // Allow all OPTIONS preflight requests unconditionally
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()

                // Public authentication and password recovery endpoints
                .requestMatchers("/api/auth/login", "/api/auth/register", "/api/auth/refresh", "/api/auth/logout", "/api/auth/login/**", "/api/auth/register/**", "/api/auth/forgot-password/**").permitAll()
                .requestMatchers("/api/superadmin/auth/login", "/api/superadmin/auth/refresh", "/api/superadmin/auth/forgot-password/**").permitAll()
                .requestMatchers("/api/payments/webhook", "/api/platform/maintenance-status", "/api/plans/cafe").permitAll()
                .requestMatchers("/auth/login", "/auth/register", "/auth/login/**", "/auth/register/**", "/auth/forgot-password/**").permitAll()
                .requestMatchers("/api/public/qr/**", "/api/public/account-deletion-request", "/api/public/account-deletion-status/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/realtime/events", "/api/realtime/stream", "/api/realtime/status").permitAll()
                .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                .requestMatchers("/swagger-ui/**", "/v3/api-docs/**", "/swagger-ui.html")
                    .hasAnyAuthority("ROLE_SUPER_ADMIN", "SUPER_ADMIN", "ROLE_PLATFORM_ADMIN", "PLATFORM_ADMIN")

                // Centralized Super Admin endpoints (strictly platform roles only)
                .requestMatchers("/api/superadmin/**")
                    .hasAnyAuthority("ROLE_SUPER_ADMIN", "SUPER_ADMIN", "ROLE_PLATFORM_ADMIN", "PLATFORM_ADMIN",
                                     "ROLE_PLATFORM_SUPPORT", "PLATFORM_SUPPORT", "ROLE_PLATFORM_FINANCE", "PLATFORM_FINANCE",
                                     "ROLE_PLATFORM_ANALYST", "PLATFORM_ANALYST")

                // Strict Owner Executive Suite Analytics & Financial Endpoints (Owners/Admins only)
                .requestMatchers(
                        "/api/owner/dashboard", "/api/v1/owner/dashboard",
                        "/api/owner/sales", "/api/v1/owner/sales",
                        "/api/owner/profit-analysis", "/api/v1/owner/profit-analysis",
                        "/api/owner/staff", "/api/v1/owner/staff",
                        "/api/owner/billing-performance", "/api/v1/owner/billing-performance",
                        "/api/owner/reports", "/api/v1/owner/reports",
                        "/api/owner/expenses/**", "/api/v1/owner/expenses/**",
                        "/api/owner/expenses", "/api/v1/owner/expenses"
                ).hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_ADMIN_OWNER", "ADMIN_OWNER",
                                  "ROLE_BUSINESS_OWNER", "BUSINESS_OWNER", "ROLE_BUSINESS_ADMIN", "BUSINESS_ADMIN",
                                  "ROLE_SUPER_ADMIN", "SUPER_ADMIN")

                // Explicit role authorizations - permit valid cafe roles across branch and shared owner operations
                .requestMatchers("/api/owner/branches/**", "/api/v1/owner/branches/**", "/api/cafe/branches/**", "/api/branches/**",
                                 "/api/owner/branches", "/api/v1/owner/branches", "/api/cafe/branches", "/api/branches")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_CAFE_ADMIN", "CAFE_ADMIN",
                                     "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN", "ROLE_BRANCH_STAFF", "BRANCH_STAFF",
                                     "ROLE_MANAGER", "MANAGER", "ROLE_CASHIER", "CASHIER", "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/owner/**", "/api/v1/owner/**")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_ADMIN_OWNER", "ADMIN_OWNER",
                                     "ROLE_BUSINESS_OWNER", "BUSINESS_OWNER", "ROLE_BUSINESS_ADMIN", "BUSINESS_ADMIN",
                                     "ROLE_CAFE_ADMIN", "CAFE_ADMIN", "ROLE_SINGLE_USER", "SINGLE_USER",
                                     "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN", "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/auth/users")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_MANAGER", "MANAGER",
                                     "ROLE_CAFE_ADMIN", "CAFE_ADMIN", "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN",
                                     "ROLE_CASHIER", "CASHIER", "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/cafe/reports/**")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_MANAGER", "MANAGER",
                                     "ROLE_CAFE_ADMIN", "CAFE_ADMIN", "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN",
                                     "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/cafe/settings")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_CAFE_ADMIN", "CAFE_ADMIN",
                                     "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN", "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers("/api/cafe/purchase/**")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_MANAGER", "MANAGER",
                                     "ROLE_CAFE_ADMIN", "CAFE_ADMIN", "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN",
                                     "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/cafe/**")
                    .hasAnyAuthority("ROLE_ADMIN", "ADMIN", "ROLE_OWNER", "OWNER", "ROLE_MANAGER", "MANAGER",
                                     "ROLE_CAFE_ADMIN", "CAFE_ADMIN", "ROLE_BRANCH_ADMIN", "BRANCH_ADMIN",
                                     "ROLE_USER", "USER", "ROLE_SUPER_ADMIN", "SUPER_ADMIN")

                // All other /api/** endpoints require authentication
                .requestMatchers("/api/**").authenticated()
                .anyRequest().permitAll()
            )
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();

        // Public QR menu/ordering & public deletion endpoints must accept mobile guest requests from any LAN/Wi-Fi origin
        CorsConfiguration publicConfig = new CorsConfiguration();
        publicConfig.setAllowedOriginPatterns(List.of("*"));
        publicConfig.setAllowedMethods(Arrays.asList("GET", "POST", "OPTIONS", "HEAD"));
        publicConfig.setAllowedHeaders(Arrays.asList("*"));
        publicConfig.setAllowCredentials(false);
        publicConfig.setMaxAge(3600L);
        source.registerCorsConfiguration("/api/public/**", publicConfig);

        CorsConfiguration configuration = new CorsConfiguration();

        List<String> allowedOrigins = new ArrayList<>(Arrays.asList(
                "http://localhost:*",
                "https://localhost:*",
                "http://127.0.0.1:*",
                "https://127.0.0.1:*",
                "http://192.168.*",
                "http://192.168.*:*",
                "https://192.168.*",
                "https://192.168.*:*",
                "http://10.*",
                "http://10.*:*",
                "http://172.*",
                "http://172.*:*"
        ));
        if (appProperties != null && appProperties.getFrontendUrl() != null && !appProperties.getFrontendUrl().isBlank()) {
            for (String origin : appProperties.getFrontendUrl().split(",")) {
                String trimmed = origin.trim();
                if (!trimmed.isEmpty() && !allowedOrigins.contains(trimmed)) {
                    allowedOrigins.add(trimmed);
                }
            }
        }
        configuration.setAllowedOriginPatterns(allowedOrigins);
        configuration.setAllowedMethods(Arrays.asList("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"));
        configuration.setAllowedHeaders(Arrays.asList("*"));
        configuration.setExposedHeaders(Arrays.asList("Authorization", "Content-Disposition"));
        configuration.setAllowCredentials(true);
        configuration.setMaxAge(3600L);

        source.registerCorsConfiguration("/**", configuration);
        return source;
    }
}
