-- V44: Legal Consent Tracking & Account Deletion / Anonymization Support (SQL Server 2022)
-- Safe additive migration preserving all existing financial, GST, and audit records.

IF COL_LENGTH('dbo.cafe_users', 'terms_accepted') IS NULL
    ALTER TABLE dbo.cafe_users ADD terms_accepted BIT NULL;

IF COL_LENGTH('dbo.cafe_users', 'privacy_accepted') IS NULL
    ALTER TABLE dbo.cafe_users ADD privacy_accepted BIT NULL;

IF COL_LENGTH('dbo.cafe_users', 'terms_accepted_at_utc') IS NULL
    ALTER TABLE dbo.cafe_users ADD terms_accepted_at_utc DATETIME2 NULL;

IF COL_LENGTH('dbo.cafe_users', 'legal_version') IS NULL
    ALTER TABLE dbo.cafe_users ADD legal_version VARCHAR(30) NULL;

IF OBJECT_ID('dbo.legal_consents', 'U') IS NULL
CREATE TABLE dbo.legal_consents (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    user_id BIGINT NULL,
    business_id BIGINT NULL,
    consent_type VARCHAR(50) NOT NULL,
    legal_version VARCHAR(30) NOT NULL,
    terms_accepted BIT NOT NULL DEFAULT 1,
    privacy_accepted BIT NOT NULL DEFAULT 1,
    source VARCHAR(30) NOT NULL DEFAULT 'WEB',
    ip_address VARCHAR(80) NULL,
    user_agent VARCHAR(300) NULL,
    accepted_at_utc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);

IF OBJECT_ID('dbo.account_deletion_requests', 'U') IS NULL
CREATE TABLE dbo.account_deletion_requests (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    reference_code VARCHAR(50) NOT NULL UNIQUE,
    user_id BIGINT NULL,
    business_id BIGINT NULL,
    branch_id BIGINT NULL,
    requester_identifier VARCHAR(200) NULL,
    deletion_scope VARCHAR(40) NOT NULL,
    source VARCHAR(30) NOT NULL,
    status VARCHAR(40) NOT NULL,
    reason VARCHAR(500) NULL,
    anonymized_summary VARCHAR(1000) NULL,
    financial_records_preserved BIT NOT NULL DEFAULT 1,
    requested_at_utc DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    processed_at_utc DATETIME2 NULL
);
