-- V45: Remove unused security.require_2fa_superadmin platform setting
IF OBJECT_ID('dbo.platform_settings', 'U') IS NOT NULL
    DELETE FROM dbo.platform_settings WHERE setting_key = 'security.require_2fa_superadmin';
