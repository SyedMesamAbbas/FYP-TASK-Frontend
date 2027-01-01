/* Smart personalized study plan. Run once on HouseofTutorDb (safe to run again).
   Run after TutorMonitoring.sql.
   Adds three tables and two notification types. No existing data is changed. */
SET QUOTED_IDENTIFIER ON;   -- needed for the filtered indexes
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- One row per student: study time, goals and reminder choices.
IF OBJECT_ID('dbo.Study_Preference') IS NULL
BEGIN
    CREATE TABLE dbo.Study_Preference
    (
        student_id           int NOT NULL CONSTRAINT PK_Study_Preference PRIMARY KEY
                                 CONSTRAINT FK_Study_Preference_Student REFERENCES dbo.Student(student_id),
        daily_minutes        int NOT NULL,
        study_days           varchar(30) NOT NULL,   -- for example Mon,Tue,Wed
        preferred_time       time(0) NULL,
        weekly_goal_minutes  int NOT NULL,
        target_date          date NULL,
        remind_daily         bit NOT NULL CONSTRAINT DF_Study_Preference_daily DEFAULT (1),
        remind_weekly        bit NOT NULL CONSTRAINT DF_Study_Preference_weekly DEFAULT (1),
        remind_assessments   bit NOT NULL CONSTRAINT DF_Study_Preference_assessments DEFAULT (1),
        remind_revision      bit NOT NULL CONSTRAINT DF_Study_Preference_revision DEFAULT (1),
        created_at           datetime2(0) NOT NULL CONSTRAINT DF_Study_Preference_created DEFAULT (SYSUTCDATETIME()),
        updated_at           datetime2(0) NOT NULL CONSTRAINT DF_Study_Preference_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Study_Preference_daily CHECK (daily_minutes BETWEEN 20 AND 480),
        CONSTRAINT CK_Study_Preference_goal CHECK (weekly_goal_minutes BETWEEN 0 AND 3360)
    );
END;

-- Advice from a tutor. The student adds it to the plan or dismisses it.
IF OBJECT_ID('dbo.Study_Recommendation') IS NULL
BEGIN
    CREATE TABLE dbo.Study_Recommendation
    (
        recommendation_id  int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Study_Recommendation PRIMARY KEY,
        student_id         int NOT NULL CONSTRAINT FK_Study_Recommendation_Student REFERENCES dbo.Student(student_id),
        tutor_id           int NOT NULL CONSTRAINT FK_Study_Recommendation_Tutor REFERENCES dbo.Tutor(tutor_id),
        course_id          int NOT NULL CONSTRAINT FK_Study_Recommendation_Course REFERENCES dbo.Course(course_id),
        topic_id           int NULL CONSTRAINT FK_Study_Recommendation_Topic REFERENCES dbo.Course_Topic(topic_id),
        kind               varchar(20) NOT NULL,
        message            nvarchar(1000) NULL,
        status             varchar(20) NOT NULL CONSTRAINT DF_Study_Recommendation_status DEFAULT ('Pending'),
        created_at         datetime2(0) NOT NULL CONSTRAINT DF_Study_Recommendation_created DEFAULT (SYSUTCDATETIME()),
        responded_at       datetime2(0) NULL,
        CONSTRAINT CK_Study_Recommendation_kind CHECK (kind IN ('Practice','Revision','PlanChange','Feedback')),
        CONSTRAINT CK_Study_Recommendation_status CHECK (status IN ('Pending','Accepted','Dismissed')),
        CONSTRAINT CK_Study_Recommendation_content CHECK
            ((kind IN ('Practice','Revision') AND topic_id IS NOT NULL)
             OR (kind IN ('PlanChange','Feedback') AND message IS NOT NULL))
    );
    CREATE INDEX IX_Study_Recommendation_student ON dbo.Study_Recommendation(student_id, status);
END;

-- Self-study only. This is never attendance and never marks a topic as taught.
IF OBJECT_ID('dbo.Study_Task') IS NULL
BEGIN
    CREATE TABLE dbo.Study_Task
    (
        study_task_id             int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Study_Task PRIMARY KEY,
        student_id                int NOT NULL CONSTRAINT FK_Study_Task_Student REFERENCES dbo.Student(student_id),
        course_id                 int NOT NULL CONSTRAINT FK_Study_Task_Course REFERENCES dbo.Course(course_id),
        topic_id                  int NOT NULL CONSTRAINT FK_Study_Task_Topic REFERENCES dbo.Course_Topic(topic_id),
        activity                  varchar(20) NOT NULL,
        task_date                 date NOT NULL,
        minutes                   int NOT NULL,
        priority                  varchar(10) NOT NULL,
        status                    varchar(20) NOT NULL CONSTRAINT DF_Study_Task_status DEFAULT ('Pending'),
        reason                    nvarchar(300) NOT NULL,
        is_fixed                  bit NOT NULL CONSTRAINT DF_Study_Task_fixed DEFAULT (0),
        rescheduled_from_task_id  int NULL CONSTRAINT FK_Study_Task_Previous REFERENCES dbo.Study_Task(study_task_id),
        recommendation_id         int NULL CONSTRAINT FK_Study_Task_Recommendation
                                      REFERENCES dbo.Study_Recommendation(recommendation_id),
        created_at                datetime2(0) NOT NULL CONSTRAINT DF_Study_Task_created DEFAULT (SYSUTCDATETIME()),
        completed_at              datetime2(0) NULL,
        updated_at                datetime2(0) NOT NULL CONSTRAINT DF_Study_Task_updated DEFAULT (SYSUTCDATETIME()),
        CONSTRAINT CK_Study_Task_activity CHECK (activity IN ('Study','Practice','Revision')),
        CONSTRAINT CK_Study_Task_priority CHECK (priority IN ('High','Medium','Low')),
        CONSTRAINT CK_Study_Task_minutes CHECK (minutes BETWEEN 1 AND 480),
        CONSTRAINT CK_Study_Task_status CHECK (status IN ('Pending','Completed','Rescheduled','Removed')),
        CONSTRAINT CK_Study_Task_completed CHECK
            ((status = 'Completed' AND completed_at IS NOT NULL) OR (status <> 'Completed' AND completed_at IS NULL))
    );
    CREATE INDEX IX_Study_Task_student ON dbo.Study_Task(student_id, task_date);
    -- The same topic cannot be planned twice on one day.
    CREATE UNIQUE INDEX UX_Study_Task_live ON dbo.Study_Task(student_id, topic_id, task_date)
        WHERE status IN ('Pending','Completed');
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''StudyReminder''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''StudyReminder'' OR [notification_type]=''StudyRecommendation'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Study plan tables are ready.';
