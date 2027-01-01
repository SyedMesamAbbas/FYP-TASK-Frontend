/*  Admin switch for the Change App Date button. Off until the Admin turns it on.
    Run after AdminSettingsMore.sql and BEFORE starting the new API. Safe to run again. */
USE HouseofTutorDb;
GO
IF COL_LENGTH('dbo.App_Setting', 'date_change_allowed') IS NULL
    ALTER TABLE dbo.App_Setting ADD date_change_allowed BIT NOT NULL DEFAULT 0;
GO
