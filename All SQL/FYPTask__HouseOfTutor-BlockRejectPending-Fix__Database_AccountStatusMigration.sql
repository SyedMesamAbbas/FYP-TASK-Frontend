/* Run once against HouseofTutor after taking a database backup. */

IF COL_LENGTH('dbo.Users', 'account_status') IS NULL
BEGIN
    ALTER TABLE dbo.Users
    ADD account_status VARCHAR(20) NOT NULL
        CONSTRAINT DF_Users_AccountStatus DEFAULT ('Active');
END;
GO

IF COL_LENGTH('dbo.Users', 'account_status_changed_at') IS NULL
BEGIN
    ALTER TABLE dbo.Users
    ADD account_status_changed_at DATETIME2(0) NOT NULL
        CONSTRAINT DF_Users_AccountStatusChangedAt DEFAULT (SYSUTCDATETIME());
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.check_constraints
    WHERE name = 'CK_Users_AccountStatus'
      AND parent_object_id = OBJECT_ID('dbo.Users')
)
BEGIN
    ALTER TABLE dbo.Users
    ADD CONSTRAINT CK_Users_AccountStatus
        CHECK (account_status IN ('Pending', 'Active', 'Blocked', 'Rejected'));
END;
GO

IF OBJECT_ID('dbo.Account_Restore_Request', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Account_Restore_Request
    (
        restore_request_id INT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Account_Restore_Request PRIMARY KEY,
        user_id INT NOT NULL,
        request_message NVARCHAR(1000) NULL,
        request_status VARCHAR(20) NOT NULL
            CONSTRAINT DF_RestoreRequest_Status DEFAULT ('Pending'),
        requested_at DATETIME2(0) NOT NULL
            CONSTRAINT DF_RestoreRequest_RequestedAt DEFAULT (SYSUTCDATETIME()),
        reviewed_by_user_id INT NULL,
        reviewed_at DATETIME2(0) NULL,
        admin_remarks NVARCHAR(1000) NULL,
        CONSTRAINT CK_RestoreRequest_Status
            CHECK (request_status IN ('Pending', 'Approved', 'Rejected')),
        CONSTRAINT FK_RestoreRequest_User
            FOREIGN KEY (user_id) REFERENCES dbo.Users(user_id),
        CONSTRAINT FK_RestoreRequest_Reviewer
            FOREIGN KEY (reviewed_by_user_id) REFERENCES dbo.Users(user_id)
    );
END;
GO

IF NOT EXISTS (
    SELECT 1 FROM sys.indexes
    WHERE name = 'UX_RestoreRequest_OnePendingPerUser'
      AND object_id = OBJECT_ID('dbo.Account_Restore_Request')
)
BEGIN
    CREATE UNIQUE INDEX UX_RestoreRequest_OnePendingPerUser
        ON dbo.Account_Restore_Request(user_id)
        WHERE request_status = 'Pending';
END;
GO

/* Migrate existing Tutor/Student profile states into the canonical Users state.
   Rejected wins over Blocked; Blocked wins over Pending. */
UPDATE u
SET account_status = CASE
        WHEN EXISTS (
            SELECT 1 FROM dbo.Tutor t
            WHERE t.user_id = u.user_id AND LOWER(ISNULL(t.status, '')) = 'rejected'
        ) OR EXISTS (
            SELECT 1 FROM dbo.Student s
            WHERE s.user_id = u.user_id AND LOWER(ISNULL(s.status, '')) = 'rejected'
        ) THEN 'Rejected'
        WHEN EXISTS (
            SELECT 1 FROM dbo.Tutor t
            WHERE t.user_id = u.user_id AND LOWER(ISNULL(t.status, '')) = 'blocked'
        ) OR EXISTS (
            SELECT 1 FROM dbo.Student s
            WHERE s.user_id = u.user_id AND LOWER(ISNULL(s.status, '')) = 'blocked'
        ) THEN 'Blocked'
        WHEN EXISTS (
            SELECT 1 FROM dbo.Tutor t
            WHERE t.user_id = u.user_id AND LOWER(ISNULL(t.status, '')) = 'pending'
        ) OR EXISTS (
            SELECT 1 FROM dbo.Student s
            WHERE s.user_id = u.user_id AND LOWER(ISNULL(s.status, '')) = 'pending'
        ) THEN 'Pending'
        ELSE u.account_status
    END,
    account_status_changed_at = SYSUTCDATETIME()
FROM dbo.Users u
WHERE EXISTS (
    SELECT 1 FROM dbo.Tutor t
    WHERE t.user_id = u.user_id AND LOWER(ISNULL(t.status, '')) IN ('rejected', 'blocked', 'pending')
) OR EXISTS (
    SELECT 1 FROM dbo.Student s
    WHERE s.user_id = u.user_id AND LOWER(ISNULL(s.status, '')) IN ('rejected', 'blocked', 'pending')
);
GO
