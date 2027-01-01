/* Tutor monitoring and supervision. Run once on HouseofTutorDb (safe to run again).
   Run after ManualScheduling.sql.
   Adds two tables and one notification type. No existing data is changed. */
SET QUOTED_IDENTIFIER ON;   -- needed for the filtered index
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Tutor_Monitoring') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Monitoring
    (
        monitoring_id       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Monitoring PRIMARY KEY,
        tutor_id            int NOT NULL CONSTRAINT FK_Tutor_Monitoring_Tutor REFERENCES dbo.Tutor(tutor_id),
        started_by_user_id  int NOT NULL CONSTRAINT FK_Tutor_Monitoring_Admin REFERENCES dbo.Users(user_id),
        reason              varchar(80) NOT NULL,
        description         nvarchar(2000) NOT NULL,
        priority            varchar(10) NOT NULL CONSTRAINT DF_Tutor_Monitoring_priority DEFAULT ('Medium'),
        start_date          date NOT NULL,
        end_date            date NULL,
        status              varchar(20) NOT NULL CONSTRAINT DF_Tutor_Monitoring_status DEFAULT ('Active'),
        resolution          nvarchar(2000) NULL,
        resolved_at         datetime2(0) NULL,
        created_at          datetime2(0) NOT NULL CONSTRAINT DF_Tutor_Monitoring_created DEFAULT (SYSUTCDATETIME()),
        updated_at          datetime2(0) NOT NULL CONSTRAINT DF_Tutor_Monitoring_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Tutor_Monitoring_status CHECK (status IN ('Active','UnderReview','Cleared','Suspended')),
        CONSTRAINT CK_Tutor_Monitoring_priority CHECK (priority IN ('Low','Medium','High')),
        CONSTRAINT CK_Tutor_Monitoring_dates CHECK (end_date IS NULL OR end_date >= start_date),
        CONSTRAINT CK_Tutor_Monitoring_resolved CHECK
            ((status = 'Cleared' AND resolved_at IS NOT NULL AND resolution IS NOT NULL)
             OR (status <> 'Cleared' AND resolved_at IS NULL AND resolution IS NULL))
    );
    CREATE INDEX IX_Tutor_Monitoring_tutor ON dbo.Tutor_Monitoring(tutor_id, created_at);
    -- One open case per tutor; cleared cases stay as history.
    CREATE UNIQUE INDEX UX_Tutor_Monitoring_open ON dbo.Tutor_Monitoring(tutor_id) WHERE status <> 'Cleared';
END;

IF OBJECT_ID('dbo.Tutor_Monitoring_History') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Monitoring_History
    (
        history_id          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Monitoring_History PRIMARY KEY,
        monitoring_id       int NOT NULL CONSTRAINT FK_Tutor_Monitoring_History_Case REFERENCES dbo.Tutor_Monitoring(monitoring_id),
        entry_type          varchar(20) NOT NULL,
        previous_status     varchar(20) NULL,
        new_status          varchar(20) NULL,
        details             nvarchar(2500) NOT NULL,
        changed_by_user_id  int NOT NULL CONSTRAINT FK_Tutor_Monitoring_History_User REFERENCES dbo.Users(user_id),
        created_at          datetime2(0) NOT NULL CONSTRAINT DF_Tutor_Monitoring_History_created DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Tutor_Monitoring_History_type CHECK
            (entry_type IN ('Started','StatusChange','Note','Edited','ProfileChange'))
    );
    CREATE INDEX IX_Tutor_Monitoring_History_case ON dbo.Tutor_Monitoring_History(monitoring_id, created_at);
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''TutorMonitoring''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''TutorMonitoring'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
