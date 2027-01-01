/* Structured feedback after a class (Student Improvement Feedback).
   Run once on HouseofTutorDb, after LearningGoals.sql (safe to run again).
   Adds two tables and one notification type. No existing row is changed. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

-- One record per student per class. request_id has no foreign key, so it never blocks a class change.
IF OBJECT_ID('dbo.Class_Feedback') IS NULL
BEGIN
    CREATE TABLE dbo.Class_Feedback
    (
        class_feedback_id     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Class_Feedback PRIMARY KEY,
        student_id            int NOT NULL CONSTRAINT FK_Class_Feedback_Student REFERENCES dbo.Student(student_id),
        tutor_id              int NOT NULL CONSTRAINT FK_Class_Feedback_Tutor REFERENCES dbo.Tutor(tutor_id),
        course_id             int NOT NULL CONSTRAINT FK_Class_Feedback_Course REFERENCES dbo.Course(course_id),
        request_id            int NOT NULL,
        study_group_id        int NULL,
        class_date            date NOT NULL,
        start_time            time(0) NOT NULL,
        topic_id              int NULL CONSTRAINT FK_Class_Feedback_Topic REFERENCES dbo.Course_Topic(topic_id),
        understanding         varchar(20) NOT NULL CONSTRAINT CK_Class_Feedback_understanding
                                  CHECK (understanding IN ('Excellent','Good','Average','Needs Improvement')),
        homework              varchar(20) NULL CONSTRAINT CK_Class_Feedback_homework
                                  CHECK (homework IN ('Excellent','Good','Average','Poor','Not Submitted')),
        participation         varchar(20) NOT NULL CONSTRAINT CK_Class_Feedback_participation
                                  CHECK (participation IN ('Highly Active','Active','Average','Less Active')),
        homework_comment      nvarchar(500) NULL,
        participation_comment nvarchar(500) NULL,
        suggestions           nvarchar(1000) NULL,
        created_at            datetime2(0) NOT NULL,   -- Pakistan time
        updated_at            datetime2(0) NOT NULL,
        CONSTRAINT UQ_Class_Feedback_class UNIQUE (student_id, tutor_id, course_id, class_date, start_time)
    );
    CREATE INDEX IX_Class_Feedback_tutor ON dbo.Class_Feedback(tutor_id, student_id);
END;

IF OBJECT_ID('dbo.Class_Feedback_Weak_Area') IS NULL
BEGIN
    CREATE TABLE dbo.Class_Feedback_Weak_Area
    (
        class_feedback_id int NOT NULL CONSTRAINT FK_Class_Feedback_Weak_Area_Feedback
                              REFERENCES dbo.Class_Feedback(class_feedback_id) ON DELETE CASCADE,
        topic_id          int NOT NULL CONSTRAINT FK_Class_Feedback_Weak_Area_Topic REFERENCES dbo.Course_Topic(topic_id),
        note              nvarchar(500) NOT NULL,
        CONSTRAINT PK_Class_Feedback_Weak_Area PRIMARY KEY (class_feedback_id, topic_id)
    );
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''ClassFeedback''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''ClassFeedback'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
PRINT N'Class feedback tables are ready.';
