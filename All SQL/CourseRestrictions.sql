-- Restricting one course of a tutor. Safe to run more than once. No existing row is changed.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Course_Restriction') IS NULL
CREATE TABLE dbo.Course_Restriction (
    restriction_id     int IDENTITY(1,1) PRIMARY KEY,
    tutor_id           int NOT NULL REFERENCES dbo.Tutor(tutor_id),
    course_id          int NOT NULL REFERENCES dbo.Course(course_id),
    source             varchar(10) NOT NULL CHECK (source IN ('Automatic','Manual')),
    reason             nvarchar(1000) NOT NULL,
    start_at           datetime2(0) NOT NULL,      -- all times here are UTC
    end_at             datetime2(0) NULL,          -- NULL: until the Admin restores it
    ended_at           datetime2(0) NULL,          -- NULL: still in force
    end_type           varchar(10) NULL CHECK (end_type IN ('Restored','Expired')),
    ended_by_user_id   int NULL,
    end_note           nvarchar(1000) NULL,
    created_by_user_id int NULL,                   -- NULL: the system
    average_rating     decimal(3,2) NULL,          -- figures when it was applied
    rating_count       int NOT NULL DEFAULT 0,
    complaint_count    int NOT NULL DEFAULT 0,
    request_status     varchar(10) NULL CHECK (request_status IN ('Pending','MoreInfo','Rejected','Approved')),
    request_message    nvarchar(1000) NULL,        -- the tutor's restoration request
    request_reply      nvarchar(1000) NULL,        -- the Admin's answer
    requested_at       datetime2(0) NULL
);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Course_Restriction_Open')
CREATE UNIQUE INDEX UX_Course_Restriction_Open ON dbo.Course_Restriction(tutor_id, course_id) WHERE ended_at IS NULL;

IF OBJECT_ID('dbo.Course_Restriction_History') IS NULL
CREATE TABLE dbo.Course_Restriction_History (
    history_id         int IDENTITY(1,1) PRIMARY KEY,
    restriction_id     int NOT NULL REFERENCES dbo.Course_Restriction(restriction_id),
    action             varchar(30) NOT NULL,
    details            nvarchar(2000) NOT NULL,
    changed_by_user_id int NULL,
    created_at         datetime2(0) NOT NULL
);

IF OBJECT_ID('dbo.Course_Restriction_Setting') IS NULL
CREATE TABLE dbo.Course_Restriction_Setting (
    setting_id         tinyint NOT NULL PRIMARY KEY CHECK (setting_id = 1),
    auto_enabled       bit NOT NULL,
    min_feedback       int NOT NULL,
    min_rating         decimal(3,2) NOT NULL,
    feedback_days      int NOT NULL,
    failures_needed    int NOT NULL,
    days_between       int NOT NULL,
    min_complaints     int NOT NULL,
    complaint_days     int NOT NULL,
    restriction_days   int NULL,                   -- NULL: until the Admin restores it
    updated_by_user_id int NULL,
    updated_at         datetime2(0) NULL
);
IF NOT EXISTS (SELECT 1 FROM dbo.Course_Restriction_Setting)
INSERT dbo.Course_Restriction_Setting (setting_id, auto_enabled, min_feedback, min_rating, feedback_days,
    failures_needed, days_between, min_complaints, complaint_days, restriction_days)
VALUES (1, 0, 5, 2.5, 90, 2, 7, 2, 90, 30);

IF OBJECT_ID('dbo.Course_Performance_Check') IS NULL
CREATE TABLE dbo.Course_Performance_Check (
    tutor_id           int NOT NULL REFERENCES dbo.Tutor(tutor_id),
    course_id          int NOT NULL REFERENCES dbo.Course(course_id),
    fail_count         int NOT NULL,
    last_failed_at     datetime2(0) NULL,
    evidence_since     datetime2(0) NULL,          -- older evidence is not counted again
    PRIMARY KEY (tutor_id, course_id)
);

IF OBJECT_ID('dbo.Course_Restriction_Stay') IS NULL
CREATE TABLE dbo.Course_Restriction_Stay (
    restriction_id     int NOT NULL REFERENCES dbo.Course_Restriction(restriction_id),
    student_id         int NOT NULL REFERENCES dbo.Student(student_id),
    created_at         datetime2(0) NOT NULL,
    PRIMARY KEY (restriction_id, student_id)
);

IF COL_LENGTH('dbo.Complaint', 'is_upheld') IS NULL
    ALTER TABLE dbo.Complaint ADD is_upheld bit NOT NULL CONSTRAINT DF_Complaint_is_upheld DEFAULT 0;
IF COL_LENGTH('dbo.Complaint', 'is_serious') IS NULL
    ALTER TABLE dbo.Complaint ADD is_serious bit NOT NULL CONSTRAINT DF_Complaint_is_serious DEFAULT 0;

-- The Notification table only accepts listed types: add the one for course restrictions.
DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''CourseRestriction''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''CourseRestriction'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Course restrictions are ready.';
GO
