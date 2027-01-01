-- Topic-wise feedback between tutor and student. Safe to run more than once.
IF OBJECT_ID('dbo.Topic_Feedback') IS NULL
CREATE TABLE dbo.Topic_Feedback (
    topic_feedback_id int IDENTITY(1,1) PRIMARY KEY,
    student_id  int NOT NULL REFERENCES dbo.Student(student_id),
    tutor_id    int NOT NULL REFERENCES dbo.Tutor(tutor_id),
    course_id   int NOT NULL REFERENCES dbo.Course(course_id),
    topic_id    int NOT NULL REFERENCES dbo.Course_Topic(topic_id),
    class_kind  varchar(10) NOT NULL CHECK (class_kind IN ('Individual','Group','Makeup')),
    class_id    int NOT NULL,          -- attendance / group class / make-up class id, by kind
    class_date  date NOT NULL,
    feedback_by varchar(10) NOT NULL CHECK (feedback_by IN ('Student','Tutor')),
    rating      int NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment     varchar(255) NOT NULL,
    feedback_date datetime NOT NULL,   -- UTC, as in Feedback
    CONSTRAINT UX_Topic_Feedback UNIQUE (class_kind, class_id, topic_id, student_id, feedback_by)
);
GO

-- The Notification table only accepts listed types: add the one for topic feedback.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''TopicFeedback''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''TopicFeedback'');';
    SET XACT_ABORT ON;
    BEGIN TRANSACTION;
    EXEC sys.sp_executesql @sql;
    COMMIT TRANSACTION;
END;
GO
