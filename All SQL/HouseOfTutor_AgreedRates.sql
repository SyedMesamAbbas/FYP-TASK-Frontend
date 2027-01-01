/* =========================================================================
   House of Tutor: the hourly rate a student agreed to.

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_GroupFeeRules.sql before this one. It is safe to run again.

   Agreed_Rate   one row per booking (Request_Group) and tutor, saved when the
                 tutor accepts. The one-to-one course fee uses this rate, so a
                 later change of the tutor's rate affects only new bookings.
   fee_multiplier   1, or 2 for a student in the tutor's extended radius.
                    NULL = booking accepted before this script; the radius is
                    then checked when the course is finished, as before.
   Existing bookings get the tutor's current rate, so their fees stay the same.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.Agreed_Rate', N'U') IS NULL
    CREATE TABLE dbo.Agreed_Rate
    (
        request_group_id INT NOT NULL,
        tutor_id INT NOT NULL,
        hourly_rate DECIMAL(10, 2) NOT NULL,
        fee_multiplier DECIMAL(4, 2) NULL,
        agreed_date DATETIME NOT NULL CONSTRAINT DF_AgreedRate_Date DEFAULT (GETDATE()),
        CONSTRAINT PK_Agreed_Rate PRIMARY KEY (request_group_id, tutor_id),
        CONSTRAINT FK_AgreedRate_RequestGroup FOREIGN KEY (request_group_id)
            REFERENCES dbo.Request_Group(request_group_id),
        CONSTRAINT FK_AgreedRate_Tutor FOREIGN KEY (tutor_id) REFERENCES dbo.Tutor(tutor_id)
    );

/* Dynamic SQL: the table may not exist yet when this batch is compiled. */
EXEC sys.sp_executesql N'
    INSERT dbo.Agreed_Rate (request_group_id, tutor_id, hourly_rate)
    SELECT r.request_group_id, r.tutor_id, MAX(t.hourly_rate)
    FROM dbo.Request r
    JOIN dbo.Tutor_Course_Rate t ON t.tutor_id = r.tutor_id AND t.course_id = r.course_id
    WHERE r.request_group_id IS NOT NULL AND r.status IN (''Accepted'', ''Complete'')
      AND NOT EXISTS (SELECT 1 FROM dbo.Agreed_Rate a
                      WHERE a.request_group_id = r.request_group_id AND a.tutor_id = r.tutor_id)
    GROUP BY r.request_group_id, r.tutor_id;';

COMMIT TRANSACTION;
PRINT 'Database is ready for agreed rates.';
GO
