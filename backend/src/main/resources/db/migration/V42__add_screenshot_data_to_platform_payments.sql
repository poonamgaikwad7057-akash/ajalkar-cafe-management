IF COL_LENGTH('dbo.platform_payments', 'screenshot_data') IS NULL
BEGIN
    ALTER TABLE dbo.platform_payments ADD screenshot_data NVARCHAR(MAX) NULL;
END
