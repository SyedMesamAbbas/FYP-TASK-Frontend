/* =========================================================================
   House of Tutor: attendance-based charging.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_Recommendations.sql before this one. It is safe to run again.

   tutor_status            whether the tutor was Present or Absent in the class.
   admin_*                 Admin's final decision or correction on a record.
   makeup_for_request_id   a one-to-one make-up of the given missed class.
   attendance_required     0 = the class was completed before this update, so it
                           is charged without an attendance record.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Individual_Class_Attendance', N'tutor_status') IS NULL
    ALTER TABLE dbo.Individual_Class_Attendance ADD tutor_status VARCHAR(10) NOT NULL
        CONSTRAINT DF_IndividualAttendance_Tutor DEFAULT 'Present'
        CONSTRAINT CK_IndividualAttendance_Tutor CHECK (tutor_status IN ('Present', 'Absent'));

IF COL_LENGTH(N'dbo.Group_Class', N'tutor_status') IS NULL
    ALTER TABLE dbo.Group_Class ADD tutor_status VARCHAR(10) NOT NULL
        CONSTRAINT DF_GroupClass_Tutor DEFAULT 'Present'
        CONSTRAINT CK_GroupClass_Tutor CHECK (tutor_status IN ('Present', 'Absent'));

IF COL_LENGTH(N'dbo.Makeup_Class', N'tutor_status') IS NULL
    ALTER TABLE dbo.Makeup_Class ADD tutor_status VARCHAR(10) NOT NULL
        CONSTRAINT DF_MakeupClass_Tutor DEFAULT 'Present'
        CONSTRAINT CK_MakeupClass_Tutor CHECK (tutor_status IN ('Present', 'Absent'));

IF COL_LENGTH(N'dbo.Individual_Class_Attendance', N'admin_date') IS NULL
    ALTER TABLE dbo.Individual_Class_Attendance ADD
        admin_user_id INT NULL, admin_note NVARCHAR(500) NULL, admin_date DATETIME2(0) NULL;

IF COL_LENGTH(N'dbo.Group_Class_Attendance', N'admin_date') IS NULL
    ALTER TABLE dbo.Group_Class_Attendance ADD
        admin_user_id INT NULL, admin_note NVARCHAR(500) NULL, admin_date DATETIME2(0) NULL;

IF COL_LENGTH(N'dbo.Makeup_Class_Student', N'admin_date') IS NULL
    ALTER TABLE dbo.Makeup_Class_Student ADD
        admin_user_id INT NULL, admin_note NVARCHAR(500) NULL, admin_date DATETIME2(0) NULL;

IF COL_LENGTH(N'dbo.Request', N'makeup_for_request_id') IS NULL
    ALTER TABLE dbo.Request ADD makeup_for_request_id INT NULL
        CONSTRAINT FK_Request_MakeupFor REFERENCES dbo.Request(request_id);

IF COL_LENGTH(N'dbo.Request', N'attendance_required') IS NULL
BEGIN
    ALTER TABLE dbo.Request ADD attendance_required BIT NOT NULL
        CONSTRAINT DF_Request_AttendanceRequired DEFAULT 1;
    /* Only now, so running the script again never frees newer classes from attendance. */
    EXEC (N'UPDATE dbo.Request SET attendance_required = 0 WHERE [Status] = ''Complete'';');
END;

COMMIT TRANSACTION;
GO
PRINT 'Attendance update applied.';
