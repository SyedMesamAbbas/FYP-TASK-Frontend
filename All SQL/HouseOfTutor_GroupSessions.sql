/* =========================================================================
   House of Tutor: saves how many sessions a study group fee is for.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_NewFeatures.sql before this one. It is safe to run again.

   Student_Course_Fee.group_sessions   the sessions charged in a study group
                                       fee; NULL on a normal course fee.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
GO
IF COL_LENGTH('dbo.Student_Course_Fee', 'study_group_id') IS NULL
BEGIN
    RAISERROR('Run HouseOfTutor_NewFeatures.sql first. Nothing was changed.', 16, 1);
    RETURN;
END;

IF COL_LENGTH('dbo.Student_Course_Fee', 'group_sessions') IS NULL
    ALTER TABLE dbo.Student_Course_Fee ADD group_sessions INT NULL;

PRINT 'Database is ready to show group sessions.';
GO
