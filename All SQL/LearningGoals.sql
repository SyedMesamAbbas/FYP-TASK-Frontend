/* Student learning goals and achievement badges.
   Run once on HouseofTutorDb, after LessonPlans.sql (safe to run again).
   Adds two tables and one notification type. No existing row is changed.
   Progress is not stored: it is read from attendance, study tasks and assignments. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- One weekly or monthly target of a student in one subject.
IF OBJECT_ID('dbo.Learning_Goal') IS NULL
BEGIN
    CREATE TABLE dbo.Learning_Goal
    (
        goal_id       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Learning_Goal PRIMARY KEY,
        student_id    int NOT NULL CONSTRAINT FK_Learning_Goal_Student REFERENCES dbo.Student(student_id),
        course_id     int NOT NULL CONSTRAINT FK_Learning_Goal_Course REFERENCES dbo.Course(course_id),
        title         nvarchar(150) NOT NULL,
        description   nvarchar(1000) NULL,
        period        varchar(10) NOT NULL CONSTRAINT CK_Learning_Goal_period CHECK (period IN ('Weekly','Monthly')),
        activity      varchar(20) NOT NULL CONSTRAINT CK_Learning_Goal_activity
                          CHECK (activity IN ('Classes','StudyHours','StudyTasks','Topics','Assignments','Other')),
        target_value  int NOT NULL CONSTRAINT CK_Learning_Goal_target CHECK (target_value BETWEEN 1 AND 1000),
        manual_value  int NOT NULL CONSTRAINT DF_Learning_Goal_manual DEFAULT (0)
                          CONSTRAINT CK_Learning_Goal_manual CHECK (manual_value >= 0),
        start_date    date NOT NULL,
        end_date      date NOT NULL,
        completed_at  datetime2(0) NULL,
        created_at    datetime2(0) NOT NULL CONSTRAINT DF_Learning_Goal_created DEFAULT (SYSUTCDATETIME()),
        updated_at    datetime2(0) NOT NULL CONSTRAINT DF_Learning_Goal_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Learning_Goal_dates CHECK (end_date >= start_date)
    );
    CREATE INDEX IX_Learning_Goal_student ON dbo.Learning_Goal(student_id, end_date);
END;

-- The primary key stops a badge being awarded twice.
IF OBJECT_ID('dbo.Student_Badge') IS NULL
BEGIN
    CREATE TABLE dbo.Student_Badge
    (
        student_id  int NOT NULL CONSTRAINT FK_Student_Badge_Student REFERENCES dbo.Student(student_id),
        badge_code  varchar(30) NOT NULL,
        earned_at   datetime2(0) NOT NULL,
        CONSTRAINT PK_Student_Badge PRIMARY KEY (student_id, badge_code)
    );
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''GoalReminder''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''GoalReminder'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Learning goal tables are ready.';
