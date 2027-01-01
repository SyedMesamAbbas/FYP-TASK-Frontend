/*  Admin Settings and profile photos.
    Run after TutorPerformance.sql. Safe to run again.
    Changes existing data: every LT room gets the tutors-per-room number from the settings. */
USE HouseofTutorDb;
GO
IF OBJECT_ID('dbo.App_Setting') IS NULL
    CREATE TABLE dbo.App_Setting (
        setting_id                  INT          NOT NULL CONSTRAINT PK_App_Setting PRIMARY KEY CONSTRAINT CK_App_Setting_One CHECK (setting_id = 1),
        tutors_per_lt_room          INT          NOT NULL CONSTRAINT CK_App_Setting_Tutors CHECK (tutors_per_lt_room BETWEEN 1 AND 50),
        students_per_group          INT          NOT NULL CONSTRAINT CK_App_Setting_Students CHECK (students_per_group BETWEEN 2 AND 100),
        attendance_auto_accept_days INT          NOT NULL CONSTRAINT CK_App_Setting_Days CHECK (attendance_auto_accept_days BETWEEN 1 AND 30),
        max_radius_km               DECIMAL(6,2) NOT NULL CONSTRAINT CK_App_Setting_Radius CHECK (max_radius_km BETWEEN 1 AND 500),
        extended_fee_multiplier     DECIMAL(4,2) NOT NULL CONSTRAINT CK_App_Setting_Multiplier CHECK (extended_fee_multiplier BETWEEN 1 AND 10),
        quiz_pass_percentage        DECIMAL(5,2) NOT NULL CONSTRAINT CK_App_Setting_Pass CHECK (quiz_pass_percentage BETWEEN 1 AND 100),
        reminder_lead_minutes       INT          NOT NULL CONSTRAINT CK_App_Setting_Lead CHECK (reminder_lead_minutes BETWEEN 5 AND 120)
    );
GO
IF NOT EXISTS (SELECT 1 FROM dbo.App_Setting)
    INSERT INTO dbo.App_Setting (setting_id, tutors_per_lt_room, students_per_group, attendance_auto_accept_days,
        max_radius_km, extended_fee_multiplier, quiz_pass_percentage, reminder_lead_minutes)
    VALUES (1, 3, 10, 3, 50, 2, 50, 15);
GO
IF COL_LENGTH('dbo.Users', 'profile_image') IS NULL
    ALTER TABLE dbo.Users ADD profile_image NVARCHAR(260) NULL;
GO
UPDATE dbo.LT_Room SET capacity = (SELECT tutors_per_lt_room FROM dbo.App_Setting);
GO
/*  Group size was capped at 10 by a constraint; the Admin now decides it. */
DECLARE @check sysname = (SELECT name FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Study_Group') AND definition LIKE '%max_students%' AND name <> 'CK_Study_Group_MaxStudents');
IF @check IS NOT NULL EXEC('ALTER TABLE dbo.Study_Group DROP CONSTRAINT [' + @check + ']');
IF OBJECT_ID('dbo.CK_Study_Group_MaxStudents') IS NULL
    ALTER TABLE dbo.Study_Group ADD CONSTRAINT CK_Study_Group_MaxStudents CHECK (max_students BETWEEN 1 AND 100);
GO
/*  Study groups that are not over take the group size. Nobody is removed. */
UPDATE g SET
    max_students = s.students_per_group,
    status = CASE WHEN g.status NOT IN ('Open', 'Full') THEN g.status
                  WHEN (SELECT COUNT(*) FROM dbo.Study_Group_Member m
                        WHERE m.study_group_id = g.study_group_id AND m.status = 'Active') >= s.students_per_group THEN 'Full'
                  ELSE 'Open' END
FROM dbo.Study_Group g CROSS JOIN dbo.App_Setting s
WHERE g.status NOT IN ('Completed', 'Cancelled');
GO
