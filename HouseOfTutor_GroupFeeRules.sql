/* =========================================================================
   House of Tutor: group fee rules (saved prices, make-up classes, leaving).

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_GroupSessions.sql before this one. It is safe to run again.

   session_price   Group_Class, Makeup_Class: the price on the day attendance
                   was first marked. NULL = not charged to the group. Classes
                   marked before this script stay NULL.
   group_fee_id    Group_Class_Attendance, Makeup_Class_Student:
                   NULL = not billed yet, 0 = waived by the tutor,
                   -1 = the student joined after the class (never charged),
                   otherwise the Student_Course_Fee row it was billed in.
   verification    Makeup_Class_Student: the student accepts or rejects the
                   attendance, as for group classes. NULL = not asked.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
IF COL_LENGTH('dbo.Student_Course_Fee', 'group_sessions') IS NULL
BEGIN
    RAISERROR('Run HouseOfTutor_GroupSessions.sql first. Nothing was changed.', 16, 1);
    RETURN;
END;

BEGIN TRANSACTION;

IF COL_LENGTH('dbo.Group_Class', 'session_price') IS NULL
    ALTER TABLE dbo.Group_Class ADD session_price DECIMAL(10, 2) NULL;
IF COL_LENGTH('dbo.Makeup_Class', 'session_price') IS NULL
    ALTER TABLE dbo.Makeup_Class ADD session_price DECIMAL(10, 2) NULL;
IF COL_LENGTH('dbo.Group_Class_Attendance', 'group_fee_id') IS NULL
    ALTER TABLE dbo.Group_Class_Attendance ADD group_fee_id INT NULL;
IF COL_LENGTH('dbo.Makeup_Class_Student', 'group_fee_id') IS NULL
    ALTER TABLE dbo.Makeup_Class_Student ADD group_fee_id INT NULL;

IF COL_LENGTH('dbo.Makeup_Class_Student', 'verification_status') IS NULL
    ALTER TABLE dbo.Makeup_Class_Student ADD
        verification_status VARCHAR(20) NULL
            CONSTRAINT CK_MakeupStudent_Verification
            CHECK (verification_status IN ('Pending', 'Accepted', 'Rejected')),
        rejection_reason NVARCHAR(500) NULL,
        submitted_date DATETIME2 NULL,
        verified_date DATETIME2 NULL;

/* A student who left can get a second fee when the tutor charges a rejected class. */
IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Student_Course_Fee')
           AND name = N'UX_StudentCourseFee_StudyGroup')
    DROP INDEX UX_StudentCourseFee_StudyGroup ON dbo.Student_Course_Fee;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'dbo.Student_Course_Fee')
               AND name = N'IX_StudentCourseFee_StudyGroup')
    CREATE INDEX IX_StudentCourseFee_StudyGroup
    ON dbo.Student_Course_Fee(study_group_id, student_id, tutor_id) WHERE study_group_id IS NOT NULL;

COMMIT TRANSACTION;
PRINT 'Database is ready for the group fee rules.';
GO
