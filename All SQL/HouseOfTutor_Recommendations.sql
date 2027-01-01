/* =========================================================================
   House of Tutor: tutor recommendations between students.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_CourseLevels.sql before this one. It is safe to run again.

   Tutor_Recommendation   one student (recommender) recommends a tutor of a
                          course to another (receiver). status 'Asked' = the
                          receiver asked and no tutor is chosen yet.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.Tutor_Recommendation', N'U') IS NULL
    CREATE TABLE dbo.Tutor_Recommendation
    (
        recommendation_id INT IDENTITY(1,1) NOT NULL
            CONSTRAINT PK_Tutor_Recommendation PRIMARY KEY,
        receiver_student_id INT NOT NULL
            CONSTRAINT FK_Tutor_Recommendation_Receiver REFERENCES dbo.Student(student_id),
        recommender_student_id INT NOT NULL
            CONSTRAINT FK_Tutor_Recommendation_Recommender REFERENCES dbo.Student(student_id),
        course_id INT NOT NULL
            CONSTRAINT FK_Tutor_Recommendation_Course REFERENCES dbo.Course(course_id) ON DELETE CASCADE,
        tutor_id INT NULL
            CONSTRAINT FK_Tutor_Recommendation_Tutor REFERENCES dbo.Tutor(tutor_id) ON DELETE CASCADE,
        message NVARCHAR(255) NULL,
        status VARCHAR(12) NOT NULL
            CONSTRAINT CK_Tutor_Recommendation_Status CHECK (status IN ('Asked', 'Recommended', 'Declined')),
        asked_date DATETIME2(0) NULL,
        recommended_date DATETIME2(0) NULL,
        CONSTRAINT CK_Tutor_Recommendation_Tutor CHECK (status <> 'Recommended' OR tutor_id IS NOT NULL),
        CONSTRAINT CK_Tutor_Recommendation_Students CHECK (receiver_student_id <> recommender_student_id)
    );

/* One unanswered question per student and course, and no repeated recommendation. */
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Tutor_Recommendation_OpenAsk')
    CREATE UNIQUE INDEX UX_Tutor_Recommendation_OpenAsk
        ON dbo.Tutor_Recommendation (receiver_student_id, recommender_student_id, course_id)
        WHERE status = 'Asked';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'UX_Tutor_Recommendation_Once')
    CREATE UNIQUE INDEX UX_Tutor_Recommendation_Once
        ON dbo.Tutor_Recommendation (receiver_student_id, recommender_student_id, course_id, tutor_id)
        WHERE status = 'Recommended';

/* New notification type. */
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE parent_object_id = OBJECT_ID(N'dbo.Notification') AND definition LIKE N'%TutorRecommendation%')
BEGIN
    DECLARE @dropTypes NVARCHAR(MAX) = N'';
    SELECT @dropTypes += N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(name) + N';'
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Notification') AND definition LIKE N'%notification_type%';
    IF LEN(@dropTypes) > 0 EXEC sys.sp_executesql @dropTypes;

    ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT CK_Notification_Type CHECK (notification_type IN
        ('NewTutorRequest', 'RequestAccepted', 'RequestRejected', 'UpcomingClassReminder',
         'ClassRescheduled', 'PaymentRecorded', 'PaymentConfirmed', 'PaymentRejected',
         'MakeupScheduled', 'MakeupCancelled',
         'ClassCancellationRequested', 'ClassCancellationApproved', 'ClassCancellationRejected',
         'AssessmentCreated', 'AssessmentFailed', 'AssignmentPublished', 'AssignmentDeadline',
         'AssignmentSubmitted', 'AssignmentReviewed', 'ResultPublished', 'MarksCorrected',
         'PerformanceBelowThreshold', 'MonthlyReportAvailable',
         'AttendanceSubmitted', 'AttendanceAccepted', 'AttendanceRejected',
         'TutorReplacement', 'GroupFee', 'TutorRecommendation'));
END;

COMMIT TRANSACTION;
PRINT 'Database is ready for tutor recommendations.';
GO
