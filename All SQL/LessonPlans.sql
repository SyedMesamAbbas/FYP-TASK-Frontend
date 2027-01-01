/* Lesson planning, learning objectives and topic progress.
   Run once on HouseofTutorDb, after TutorExtraSkills.sql (safe to run again).
   Adds four tables and one notification type. No existing row is changed.
   The tutor, student, course and date of a lesson are those of its class in Request. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- One plan for one scheduled class. study_group_id is empty for a one-to-one class.
IF OBJECT_ID('dbo.Lesson_Plan') IS NULL
BEGIN
    CREATE TABLE dbo.Lesson_Plan
    (
        lesson_plan_id       int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Lesson_Plan PRIMARY KEY,
        request_id           int NOT NULL CONSTRAINT FK_Lesson_Plan_Request REFERENCES dbo.Request(request_id),
        study_group_id       int NULL CONSTRAINT FK_Lesson_Plan_Group REFERENCES dbo.Study_Group(study_group_id),
        topic_id             int NOT NULL CONSTRAINT FK_Lesson_Plan_Topic REFERENCES dbo.Course_Topic(topic_id),
        title                nvarchar(200) NOT NULL,
        description          nvarchar(1000) NULL,
        planned_minutes      int NOT NULL,
        actual_minutes       int NULL,
        fully_covered        bit NULL,
        remarks              nvarchar(1000) NULL,
        created_at           datetime2(0) NOT NULL,   -- all times are Pakistan time
        updated_at           datetime2(0) NOT NULL,
        progress_updated_at  datetime2(0) NULL,       -- empty until the tutor saves the progress
        CONSTRAINT UQ_Lesson_Plan_class UNIQUE (request_id, study_group_id),
        CONSTRAINT CK_Lesson_Plan_planned CHECK (planned_minutes BETWEEN 1 AND 600),
        CONSTRAINT CK_Lesson_Plan_progress CHECK
            ((progress_updated_at IS NULL AND actual_minutes IS NULL AND fully_covered IS NULL AND remarks IS NULL)
             OR (progress_updated_at IS NOT NULL AND actual_minutes BETWEEN 0 AND 600 AND fully_covered IS NOT NULL))
    );
END;

-- Each objective is stored once, with the lesson it was first planned for.
IF OBJECT_ID('dbo.Lesson_Objective') IS NULL
BEGIN
    CREATE TABLE dbo.Lesson_Objective
    (
        objective_id        int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Lesson_Objective PRIMARY KEY,
        original_lesson_id  int NOT NULL CONSTRAINT FK_Lesson_Objective_Lesson REFERENCES dbo.Lesson_Plan(lesson_plan_id),
        objective_text      nvarchar(300) NOT NULL
    );
    CREATE INDEX IX_Lesson_Objective_lesson ON dbo.Lesson_Objective(original_lesson_id);
END;

-- The objective in every lesson it was part of. The key makes a duplicate impossible.
IF OBJECT_ID('dbo.Lesson_Plan_Objective') IS NULL
BEGIN
    CREATE TABLE dbo.Lesson_Plan_Objective
    (
        lesson_plan_id     int NOT NULL CONSTRAINT FK_Lesson_Plan_Objective_Lesson REFERENCES dbo.Lesson_Plan(lesson_plan_id),
        objective_id       int NOT NULL CONSTRAINT FK_Lesson_Plan_Objective_Objective REFERENCES dbo.Lesson_Objective(objective_id),
        objective_order    int NOT NULL,
        status             varchar(20) NOT NULL CONSTRAINT DF_Lesson_Plan_Objective_status DEFAULT ('Pending'),
        status_updated_at  datetime2(0) NULL,
        CONSTRAINT PK_Lesson_Plan_Objective PRIMARY KEY (lesson_plan_id, objective_id),
        CONSTRAINT CK_Lesson_Plan_Objective_status CHECK (status IN ('Pending','Partially Completed','Completed'))
    );
    CREATE INDEX IX_Lesson_Plan_Objective_objective ON dbo.Lesson_Plan_Objective(objective_id);
END;

-- Every progress change. objective_id is empty for a change of duration, coverage or remarks.
IF OBJECT_ID('dbo.Lesson_Progress_Log') IS NULL
BEGIN
    CREATE TABLE dbo.Lesson_Progress_Log
    (
        log_id          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Lesson_Progress_Log PRIMARY KEY,
        lesson_plan_id  int NOT NULL CONSTRAINT FK_Lesson_Progress_Log_Lesson REFERENCES dbo.Lesson_Plan(lesson_plan_id),
        objective_id    int NULL CONSTRAINT FK_Lesson_Progress_Log_Objective REFERENCES dbo.Lesson_Objective(objective_id),
        tutor_id        int NOT NULL CONSTRAINT FK_Lesson_Progress_Log_Tutor REFERENCES dbo.Tutor(tutor_id),
        old_status      varchar(20) NULL,
        new_status      varchar(20) NULL,
        note            nvarchar(300) NULL,
        changed_at      datetime2(0) NOT NULL
    );
    CREATE INDEX IX_Lesson_Progress_Log_lesson ON dbo.Lesson_Progress_Log(lesson_plan_id);
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''LessonPlan''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''LessonPlan'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Lesson planning tables are ready.';
