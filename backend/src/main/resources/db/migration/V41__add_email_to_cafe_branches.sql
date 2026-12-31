IF COL_LENGTH('cafe_branches', 'email') IS NULL
BEGIN
    ALTER TABLE cafe_branches ADD email NVARCHAR(150) NULL;
END;
