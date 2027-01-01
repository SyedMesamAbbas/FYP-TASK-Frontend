/* =========================================================================
   House of Tutor: database changes for group fees, parent complaints and
   announcements.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_Fixes.sql before this one if you have not done it yet.
   It is safe to run again: every step checks whether it is already done.

   Student_Course_Fee.study_group_id   set on the fee of a study group.
   Group_Class.charged_individually    the class was already paid in the group
                                       creator's own course fee, so it is not
                                       charged to the group again.
   Announcement                        messages from the admin.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
IF COL_LENGTH('dbo.Student_Course_Fee', 'finalized_at') IS NULL
BEGIN
    RAISERROR('Run HouseOfTutor_Fixes.sql first. Nothing was changed.', 16, 1);
    RETURN;
END;

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.Student_Course_Fee', 'study_group_id') IS NULL
    ALTER TABLE dbo.Student_Course_Fee ADD study_group_id INT NULL;

/* Dynamic SQL: the new columns do not exist yet when this batch is compiled. */
IF OBJECT_ID(N'dbo.FK_StudentCourseFee_StudyGroup', N'F') IS NULL
    EXEC sys.sp_executesql N'
        ALTER TABLE dbo.Student_Course_Fee ADD CONSTRAINT FK_StudentCourseFee_StudyGroup
        FOREIGN KEY (study_group_id) REFERENCES dbo.Study_Group(study_group_id);';

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Student_Course_Fee')
               AND name = N'UX_StudentCourseFee_StudyGroup')
    EXEC sys.sp_executesql N'
        CREATE UNIQUE INDEX UX_StudentCourseFee_StudyGroup
        ON dbo.Student_Course_Fee(study_group_id, student_id, tutor_id) WHERE study_group_id IS NOT NULL;';

IF COL_LENGTH('dbo.Group_Class', 'charged_individually') IS NULL
BEGIN
    ALTER TABLE dbo.Group_Class ADD charged_individually BIT NOT NULL
        CONSTRAINT DF_GroupClass_ChargedIndividually DEFAULT (0);

    /* Old group classes whose creator already has a final bill for them. */
    EXEC sys.sp_executesql N'
        UPDATE c SET charged_individually = 1
        FROM dbo.Group_Class c
        JOIN dbo.Study_Group g ON g.study_group_id = c.study_group_id
        WHERE EXISTS (SELECT 1 FROM dbo.Request r
                      JOIN dbo.Student_Course_Fee f
                        ON f.student_id = r.student_id AND f.tutor_id = r.tutor_id
                       AND f.course_id = r.course_id AND f.finalized_at IS NOT NULL
                       AND (f.request_group_id = r.request_group_id OR f.request_group_id IS NULL)
                      WHERE r.tutor_id = c.tutor_id AND r.course_id = c.course_id
                        AND r.class_date = c.class_date
                        AND (r.study_group_id = g.study_group_id
                             OR (r.study_group_id IS NULL AND r.student_id = g.created_by_student_id)));';
END;

IF OBJECT_ID(N'dbo.Announcement', N'U') IS NULL
    CREATE TABLE dbo.Announcement
    (
        announcement_id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_Announcement PRIMARY KEY,
        title NVARCHAR(100) NOT NULL,
        message NVARCHAR(1000) NOT NULL,
        audience VARCHAR(10) NOT NULL,
        created_date DATETIME NOT NULL CONSTRAINT DF_Announcement_Created DEFAULT (GETDATE()),
        CONSTRAINT CK_Announcement_Audience CHECK (audience IN ('All', 'Student', 'Tutor', 'Parent'))
    );

/* Parents may now submit complaints. */
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE parent_object_id = OBJECT_ID(N'dbo.Complaint_Status_History')
                 AND definition LIKE N'%changed_by_role%Parent%')
BEGIN
    DECLARE @dropRole NVARCHAR(MAX) = N'';
    SELECT @dropRole += N'ALTER TABLE dbo.Complaint_Status_History DROP CONSTRAINT ' + QUOTENAME(name) + N';'
    FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID(N'dbo.Complaint_Status_History') AND definition LIKE N'%changed_by_role%';
    IF LEN(@dropRole) > 0 EXEC sys.sp_executesql @dropRole;

    ALTER TABLE dbo.Complaint_Status_History WITH CHECK ADD CONSTRAINT CK_ComplaintHistory_ActorRole
        CHECK (changed_by_role IN ('Student', 'Tutor', 'Parent', 'Admin'));
END;

/* New notification type for group fees. */
IF NOT EXISTS (SELECT 1 FROM sys.check_constraints
               WHERE parent_object_id = OBJECT_ID(N'dbo.Notification') AND definition LIKE N'%GroupFee%')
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
         'TutorReplacement', 'GroupFee'));
END;

COMMIT TRANSACTION;
PRINT 'Database is ready for the new features.';
GO
