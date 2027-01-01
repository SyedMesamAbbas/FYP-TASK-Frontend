-- Requests to study one topic of a course. Safe to run more than once. No existing row is changed.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Topic_Study_Request') IS NULL
CREATE TABLE dbo.Topic_Study_Request (
    topic_request_id int IDENTITY(1,1) PRIMARY KEY,
    student_id       int NOT NULL REFERENCES dbo.Student(student_id),
    tutor_id         int NOT NULL REFERENCES dbo.Tutor(tutor_id),
    course_id        int NOT NULL REFERENCES dbo.Course(course_id),
    topic_id         int NOT NULL REFERENCES dbo.Course_Topic(topic_id),
    level            varchar(20) NOT NULL,
    problem          nvarchar(1000) NULL,
    sessions         int NOT NULL CHECK (sessions BETWEEN 1 AND 8),   -- one hour each
    hourly_rate      decimal(10,2) NOT NULL,                          -- fixed when sent
    fee_multiplier   decimal(4,2) NOT NULL,
    estimated_fee    decimal(10,2) NOT NULL,
    status           varchar(10) NOT NULL
        CHECK (status IN ('Pending','Suggested','Accepted','Rejected','Cancelled','Expired')),
    reason           nvarchar(500) NULL,                              -- rejection or tutor's note
    request_group_id int NULL REFERENCES dbo.Request_Group(request_group_id),  -- the booked classes
    created_at       datetime2(0) NOT NULL,                           -- UTC
    responded_at     datetime2(0) NULL
);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Topic_Study_Request_Open')
CREATE UNIQUE INDEX UX_Topic_Study_Request_Open ON dbo.Topic_Study_Request(student_id, topic_id)
    WHERE status IN ('Pending','Suggested');

IF OBJECT_ID('dbo.Topic_Study_Session') IS NULL
CREATE TABLE dbo.Topic_Study_Session (
    session_id       int IDENTITY(1,1) PRIMARY KEY,
    topic_request_id int NOT NULL REFERENCES dbo.Topic_Study_Request(topic_request_id) ON DELETE CASCADE,
    class_date       date NOT NULL,
    time             varchar(20) NOT NULL,
    is_suggestion    bit NOT NULL DEFAULT 0                           -- 1: offered by the tutor
);

-- The Notification table only accepts listed types: add the one for topic study.
DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''TopicStudy''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''TopicStudy'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Topic study requests are ready.';
GO
