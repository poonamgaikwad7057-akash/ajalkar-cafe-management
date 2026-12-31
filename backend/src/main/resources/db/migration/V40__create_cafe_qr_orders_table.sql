-- V40: Create cafe_qr_orders table for Table QR Customer Ordering -> Staff Notification -> Send to KOT workflow

IF OBJECT_ID('dbo.cafe_qr_orders', 'U') IS NULL
CREATE TABLE dbo.cafe_qr_orders (
    id BIGINT IDENTITY(1,1) NOT NULL PRIMARY KEY,
    qr_order_ref VARCHAR(40) NOT NULL UNIQUE,
    business_id BIGINT NOT NULL,
    branch_id BIGINT NULL,
    table_id BIGINT NULL,
    table_number VARCHAR(50) NULL,
    customer_name VARCHAR(150) NULL,
    customer_phone VARCHAR(30) NULL,
    notes VARCHAR(500) NULL,
    items_json NVARCHAR(MAX) NOT NULL,
    subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    tax_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    linked_order_id BIGINT NULL,
    linked_kot_id VARCHAR(80) NULL,
    linked_kot_number VARCHAR(80) NULL,
    created_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME(),
    processed_at DATETIME2 NULL
);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_cafe_qr_orders_biz_status' AND object_id = OBJECT_ID('dbo.cafe_qr_orders'))
    CREATE INDEX IX_cafe_qr_orders_biz_status ON dbo.cafe_qr_orders (business_id, status, created_at DESC);
