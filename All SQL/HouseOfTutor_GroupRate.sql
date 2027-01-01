/* =========================================================================
   House of Tutor: the hourly rate of a study group.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_AgreedRates.sql before this one. It is safe to run again.

   Study_Group.agreed_hourly_rate   the tutor's rate on the day the group was
                 created. Every later class and make-up of the group uses it,
                 so a change of the tutor's rate affects only new groups.
                 NULL = no rate saved; the tutor's current rate is used.
   Existing groups get the tutor's current rate. Classes already held keep the
   price they have.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
BEGIN TRANSACTION;

IF COL_LENGTH(N'dbo.Study_Group', N'agreed_hourly_rate') IS NULL
    ALTER TABLE dbo.Study_Group ADD agreed_hourly_rate DECIMAL(10, 2) NULL;

/* Dynamic SQL: the column may not exist yet when this batch is compiled. */
EXEC sys.sp_executesql N'
    UPDATE g SET agreed_hourly_rate = t.hourly_rate
    FROM dbo.Study_Group g
    JOIN dbo.Tutor_Course_Rate t ON t.tutor_id = g.tutor_id AND t.course_id = g.course_id
    WHERE g.agreed_hourly_rate IS NULL;';

COMMIT TRANSACTION;
PRINT 'Database is ready for group rates.';
GO
