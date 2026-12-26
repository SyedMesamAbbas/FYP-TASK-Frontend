/* =========================================================================
   House of Tutor: teaching levels (Beginner, Medium, Advanced).

   RUN THIS ONCE BEFORE STARTING THE UPDATED API. Back up the database first.
   Run HouseOfTutor_AgreedRates.sql before this one. It is safe to run again.

   Course_Level_Range   admin fee ranges for Medium and Advanced. Beginner keeps
                        using the range columns of Course. Both new levels start
                        as a copy of the subject's current range.
   Tutor_Course_Level   the levels a tutor teaches and the rate for each. No rows
                        for a subject = Beginner at Tutor_Course_Rate.hourly_rate.
   Request_Group.level  the level the student asked for. NULL = older booking.
   ========================================================================= */
USE HouseofTutorDb;
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
GO
BEGIN TRANSACTION;

IF OBJECT_ID(N'dbo.Course_Level_Range', N'U') IS NULL
    CREATE TABLE dbo.Course_Level_Range
    (
        course_id INT NOT NULL,
        level VARCHAR(10) NOT NULL,
        visiting_min_hourly_rate DECIMAL(10, 2) NULL,
        visiting_max_hourly_rate DECIMAL(10, 2) NULL,
        non_visiting_min_hourly_rate DECIMAL(10, 2) NULL,
        non_visiting_max_hourly_rate DECIMAL(10, 2) NULL,
        CONSTRAINT PK_Course_Level_Range PRIMARY KEY (course_id, level),
        CONSTRAINT CK_CourseLevelRange_Level CHECK (level IN ('Medium', 'Advanced')),
        CONSTRAINT FK_CourseLevelRange_Course FOREIGN KEY (course_id)
            REFERENCES dbo.Course(course_id) ON DELETE CASCADE
    );

IF OBJECT_ID(N'dbo.Tutor_Course_Level', N'U') IS NULL
    CREATE TABLE dbo.Tutor_Course_Level
    (
        tutor_id INT NOT NULL,
        course_id INT NOT NULL,
        level VARCHAR(10) NOT NULL,
        hourly_rate DECIMAL(10, 2) NOT NULL,
        CONSTRAINT PK_Tutor_Course_Level PRIMARY KEY (tutor_id, course_id, level),
        CONSTRAINT CK_TutorCourseLevel_Level CHECK (level IN ('Beginner', 'Medium', 'Advanced')),
        CONSTRAINT FK_TutorCourseLevel_Tutor FOREIGN KEY (tutor_id)
            REFERENCES dbo.Tutor(tutor_id) ON DELETE CASCADE,
        CONSTRAINT FK_TutorCourseLevel_Course FOREIGN KEY (course_id)
            REFERENCES dbo.Course(course_id) ON DELETE CASCADE
    );

IF COL_LENGTH(N'dbo.Request_Group', N'level') IS NULL
    ALTER TABLE dbo.Request_Group ADD level VARCHAR(10) NULL;

/* Dynamic SQL: the table may not exist yet when this batch is compiled. */
EXEC sys.sp_executesql N'
    INSERT dbo.Course_Level_Range (course_id, level,
        visiting_min_hourly_rate, visiting_max_hourly_rate,
        non_visiting_min_hourly_rate, non_visiting_max_hourly_rate)
    SELECT c.course_id, l.level,
        CASE WHEN c.visiting_admin_set_min_hourly_rate IS NOT NULL AND c.visiting_admin_set_max_hourly_rate IS NOT NULL
             THEN c.visiting_admin_set_min_hourly_rate ELSE c.admin_set_min_hourly_rate END,
        CASE WHEN c.visiting_admin_set_min_hourly_rate IS NOT NULL AND c.visiting_admin_set_max_hourly_rate IS NOT NULL
             THEN c.visiting_admin_set_max_hourly_rate ELSE c.admin_set_max_hourly_rate END,
        CASE WHEN c.non_visiting_admin_set_min_hourly_rate IS NOT NULL AND c.non_visiting_admin_set_max_hourly_rate IS NOT NULL
             THEN c.non_visiting_admin_set_min_hourly_rate ELSE c.admin_set_min_hourly_rate END,
        CASE WHEN c.non_visiting_admin_set_min_hourly_rate IS NOT NULL AND c.non_visiting_admin_set_max_hourly_rate IS NOT NULL
             THEN c.non_visiting_admin_set_max_hourly_rate ELSE c.admin_set_max_hourly_rate END
    FROM dbo.Course c
    CROSS JOIN (VALUES (''Medium''), (''Advanced'')) AS l(level)
    WHERE NOT EXISTS (SELECT 1 FROM dbo.Course_Level_Range r
                      WHERE r.course_id = c.course_id AND r.level = l.level);';

COMMIT TRANSACTION;
PRINT 'Database is ready for teaching levels.';
GO
