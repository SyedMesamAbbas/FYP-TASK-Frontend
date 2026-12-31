/*  Special topics of a student and experience per subject.
    Run after AdminSettings.sql. Safe to run again. */
USE HouseofTutorDb;
GO
IF COL_LENGTH('dbo.Course_Topic', 'student_id') IS NULL
    ALTER TABLE dbo.Course_Topic ADD student_id INT NULL
        CONSTRAINT FK_Course_Topic_Student REFERENCES dbo.Student(student_id);
GO
/*  A special topic has status 'Special', so lists of Active topics never show it. */
DECLARE @check sysname = (SELECT name FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Course_Topic') AND definition LIKE '%status%' AND name <> 'CK_Course_Topic_Status');
IF @check IS NOT NULL EXEC('ALTER TABLE dbo.Course_Topic DROP CONSTRAINT [' + @check + ']');
IF OBJECT_ID('dbo.CK_Course_Topic_Status') IS NULL
    ALTER TABLE dbo.Course_Topic ADD CONSTRAINT CK_Course_Topic_Status
        CHECK (status IN ('Active', 'Inactive', 'Special') AND (status <> 'Special' OR student_id IS NOT NULL));
GO
/*  One name per subject for subject topics; one per student and subject for special ones. */
IF EXISTS (SELECT 1 FROM sys.key_constraints WHERE name = 'UQ_Course_Topic_Name')
    ALTER TABLE dbo.Course_Topic DROP CONSTRAINT UQ_Course_Topic_Name;
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Course_Topic_Subject')
    CREATE UNIQUE INDEX UX_Course_Topic_Subject ON dbo.Course_Topic (course_id, topic_name) WHERE student_id IS NULL;
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'UX_Course_Topic_Special')
    CREATE UNIQUE INDEX UX_Course_Topic_Special ON dbo.Course_Topic (student_id, course_id, topic_name) WHERE student_id IS NOT NULL;
GO
IF COL_LENGTH('dbo.Tutor_Course', 'experience_years') IS NULL
    ALTER TABLE dbo.Tutor_Course ADD experience_years INT NULL
        CONSTRAINT CK_Tutor_Course_Experience CHECK (experience_years BETWEEN 0 AND 60);
GO
