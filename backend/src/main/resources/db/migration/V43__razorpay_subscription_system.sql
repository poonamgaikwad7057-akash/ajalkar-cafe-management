-- V43: Razorpay Subscription & Payment System Enhancement (SQL Server 2022)
-- Safe additive migration: preserves all existing data and tables.

-- ============================================================================
-- 1. Payment Gateway Configuration table (Razorpay Enable/Disable, Mode, Keys, Status)
-- ============================================================================
IF OBJECT_ID('dbo.payment_gateway_config', 'U') IS NULL
CREATE TABLE dbo.payment_gateway_config (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    gateway_code VARCHAR(40) NOT NULL UNIQUE,
    enabled BIT NOT NULL DEFAULT 1,
    mode VARCHAR(20) NOT NULL DEFAULT 'TEST', -- TEST or LIVE
    key_id VARCHAR(150) NULL,
    key_secret_enc VARCHAR(500) NULL,
    webhook_secret_enc VARCHAR(500) NULL,
    connection_status VARCHAR(40) NOT NULL DEFAULT 'NOT_CONFIGURED', -- NOT_CONFIGURED, CONNECTED, FAILED
    last_tested_at_utc DATETIME2 NULL,
    last_error VARCHAR(500) NULL,
    updated_by BIGINT NULL,
    created_at_utc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    updated_at_utc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

IF NOT EXISTS (SELECT 1 FROM dbo.payment_gateway_config WHERE gateway_code = 'RAZORPAY')
BEGIN
    DECLARE @existingKeyId NVARCHAR(MAX) = (SELECT setting_value FROM dbo.platform_settings WHERE setting_key = 'payment.razorpay_key_id');
    DECLARE @existingKeySecret NVARCHAR(MAX) = (SELECT setting_value FROM dbo.platform_settings WHERE setting_key = 'payment.razorpay_key_secret');
    DECLARE @existingWhSecret NVARCHAR(MAX) = (SELECT setting_value FROM dbo.platform_settings WHERE setting_key = 'payment.razorpay_webhook_secret');
    DECLARE @detectedMode VARCHAR(20) = CASE WHEN @existingKeyId LIKE 'rzp_live_%' THEN 'LIVE' ELSE 'TEST' END;

    INSERT INTO dbo.payment_gateway_config (
        gateway_code, enabled, mode, key_id, key_secret_enc, webhook_secret_enc, connection_status
    )
    VALUES (
        'RAZORPAY',
        1,
        @detectedMode,
        NULLIF(CAST(@existingKeyId AS VARCHAR(150)), ''),
        NULLIF(CAST(@existingKeySecret AS VARCHAR(500)), ''),
        NULLIF(CAST(@existingWhSecret AS VARCHAR(500)), ''),
        CASE WHEN @existingKeyId IS NOT NULL AND LEN(LTRIM(RTRIM(@existingKeyId))) > 0 THEN 'CONFIGURED' ELSE 'NOT_CONFIGURED' END
    );
END;

-- Sync new Razorpay settings keys into platform_settings safely
INSERT INTO dbo.platform_settings (section, setting_key, setting_value, is_encrypted, is_secret, description)
SELECT v.sec, v.skey, v.sval, v.enc, v.secr, v.descr
FROM (VALUES
    ('PAYMENT', 'payment.razorpay_enabled', 'true', 0, 0, 'Enable or disable Razorpay checkout'),
    ('PAYMENT', 'payment.razorpay_mode', 'TEST', 0, 0, 'Razorpay operating mode: TEST or LIVE')
) v(sec, skey, sval, enc, secr, descr)
WHERE NOT EXISTS (SELECT 1 FROM dbo.platform_settings ps WHERE ps.setting_key = v.skey);

-- ============================================================================
-- 2. Extend platform_payments with Razorpay method, status & renewal flag
-- ============================================================================
IF COL_LENGTH('dbo.platform_payments', 'payment_method') IS NULL
    ALTER TABLE dbo.platform_payments ADD payment_method VARCHAR(50) NULL;

IF COL_LENGTH('dbo.platform_payments', 'razorpay_status') IS NULL
    ALTER TABLE dbo.platform_payments ADD razorpay_status VARCHAR(40) NULL;

IF COL_LENGTH('dbo.platform_payments', 'is_renewal') IS NULL
    ALTER TABLE dbo.platform_payments ADD is_renewal BIT NOT NULL CONSTRAINT DF_plat_pay_is_renewal DEFAULT 0;

-- ============================================================================
-- 3. Seed Monthly, Quarterly & Half-Yearly Cafe Plans (additive, if missing)
-- ============================================================================
DECLARE @cafeProductId BIGINT = (SELECT id FROM dbo.products WHERE code = 'CAFE');

IF @cafeProductId IS NOT NULL
BEGIN
    INSERT INTO dbo.subscription_plans (
        product_id, code, name, plan_type, duration_days, duration_months,
        base_price, gst_rate, discount_amount, final_price, tax_inclusive,
        user_limit, branch_eligibility, description, status, active
    )
    SELECT @cafeProductId, v.code, v.name, v.ptype, v.ddays, v.dmonths,
           v.bprice, 18.00, 0.00, v.fprice, 0,
           v.ulimit, 'ALL_BRANCHES', v.descr, 'ACTIVE', 1
    FROM (VALUES
        ('CAFE_MONTHLY', 'Monthly Cafe Plan', 'MONTHLY', 30, 1, 499.00, 588.82, 15, '1-month complete Cafe POS, KOT, Billing, GST & Reports license'),
        ('CAFE_QUARTERLY', 'Quarterly Cafe Plan', 'QUARTERLY', 90, 3, 1299.00, 1532.82, 20, '3-month complete Cafe POS, KOT, Billing, GST & Cloud Sync license'),
        ('CAFE_HALF_YEARLY', 'Half-Yearly Cafe Plan', 'HALF_YEARLY', 180, 6, 2199.00, 2594.82, 25, '6-month complete Cafe POS, KOT, GST & Multi-Branch license')
    ) v(code, name, ptype, ddays, dmonths, bprice, fprice, ulimit, descr)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.subscription_plans sp WHERE sp.code = v.code);

    INSERT INTO dbo.plan_features (plan_id, module_id, allowed_permissions, active)
    SELECT sp.id, pm.id, 'VIEW,CREATE,UPDATE,DELETE,EXPORT,MANAGE', 1
    FROM dbo.subscription_plans sp
    CROSS JOIN dbo.product_modules pm
    WHERE sp.product_id = @cafeProductId
      AND pm.product_id = @cafeProductId
      AND NOT EXISTS (SELECT 1 FROM dbo.plan_features pf WHERE pf.plan_id = sp.id AND pf.module_id = pm.id);
END;

-- ============================================================================
-- 4. Expose standard PascalCase SQL Views over normalized platform tables
-- ============================================================================
IF OBJECT_ID('dbo.SubscriptionPlans', 'V') IS NULL
    EXEC('CREATE VIEW dbo.SubscriptionPlans AS SELECT * FROM dbo.subscription_plans');

IF OBJECT_ID('dbo.TenantSubscriptions', 'V') IS NULL
    EXEC('CREATE VIEW dbo.TenantSubscriptions AS SELECT * FROM dbo.subscriptions');

IF OBJECT_ID('dbo.SubscriptionPayments', 'V') IS NULL
    EXEC('CREATE VIEW dbo.SubscriptionPayments AS SELECT * FROM dbo.platform_payments');

IF OBJECT_ID('dbo.PaymentGatewayConfig', 'V') IS NULL
    EXEC('CREATE VIEW dbo.PaymentGatewayConfig AS SELECT * FROM dbo.payment_gateway_config');

IF OBJECT_ID('dbo.SubscriptionInvoices', 'V') IS NULL
    EXEC('CREATE VIEW dbo.SubscriptionInvoices AS SELECT * FROM dbo.platform_invoices');

IF OBJECT_ID('dbo.SubscriptionWebhookEvents', 'V') IS NULL
    EXEC('CREATE VIEW dbo.SubscriptionWebhookEvents AS SELECT * FROM dbo.payment_webhook_events');
