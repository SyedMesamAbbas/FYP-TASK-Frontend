/*  Four more Admin settings: tutor reply time, class feedback edit days and password reset limits.
    Run after AdminSettings.sql. Safe to run again: saved values are kept.
    The defaults are the numbers that were fixed in the API before. */
USE HouseofTutorDb;
GO
IF COL_LENGTH('dbo.App_Setting', 'tutor_reply_minutes') IS NULL
    ALTER TABLE dbo.App_Setting ADD tutor_reply_minutes INT NOT NULL
        CONSTRAINT DF_App_Setting_Reply DEFAULT 2 CONSTRAINT CK_App_Setting_Reply CHECK (tutor_reply_minutes BETWEEN 1 AND 1440);
GO
IF COL_LENGTH('dbo.App_Setting', 'feedback_edit_days') IS NULL
    ALTER TABLE dbo.App_Setting ADD feedback_edit_days INT NOT NULL
        CONSTRAINT DF_App_Setting_EditDays DEFAULT 7 CONSTRAINT CK_App_Setting_EditDays CHECK (feedback_edit_days BETWEEN 1 AND 60);
GO
IF COL_LENGTH('dbo.App_Setting', 'reset_requests_per_day') IS NULL
    ALTER TABLE dbo.App_Setting ADD reset_requests_per_day INT NOT NULL
        CONSTRAINT DF_App_Setting_Resets DEFAULT 3 CONSTRAINT CK_App_Setting_Resets CHECK (reset_requests_per_day BETWEEN 1 AND 20);
GO
IF COL_LENGTH('dbo.App_Setting', 'reset_approved_hours') IS NULL
    ALTER TABLE dbo.App_Setting ADD reset_approved_hours INT NOT NULL
        CONSTRAINT DF_App_Setting_ResetHours DEFAULT 24 CONSTRAINT CK_App_Setting_ResetHours CHECK (reset_approved_hours BETWEEN 1 AND 168);
GO
