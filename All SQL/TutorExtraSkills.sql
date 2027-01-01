/* Extra skills, certificates and diplomas a tutor adds to a subject.
   Run once on HouseofTutorDb, after CourseCompletionQuiz.sql (safe to run again).
   Adds one table. No existing row is changed. */
USE HouseofTutorDb;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;

IF OBJECT_ID('dbo.Tutor_Extra_Skill') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Extra_Skill
    (
        skill_id               int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Extra_Skill PRIMARY KEY,
        tutor_id               int NOT NULL,
        course_id              int NOT NULL,
        skill_name             nvarchar(150) NOT NULL,
        certificate_done       bit NOT NULL CONSTRAINT DF_Tutor_Extra_Skill_certificate DEFAULT 0,
        certificate_file_name  nvarchar(255) NULL,
        certificate_file_path  varchar(500) NULL,
        diploma_done           bit NOT NULL CONSTRAINT DF_Tutor_Extra_Skill_diploma DEFAULT 0,
        diploma_file_name      nvarchar(255) NULL,
        diploma_file_path      varchar(500) NULL,
        created_date           datetime2(0) NOT NULL,   -- Pakistan time
        CONSTRAINT FK_Tutor_Extra_Skill_Tutor_Course FOREIGN KEY (tutor_id, course_id)
            REFERENCES dbo.Tutor_Course(tutor_id, course_id) ON DELETE CASCADE,
        CONSTRAINT CK_Tutor_Extra_Skill_certificate CHECK (certificate_done = 0 OR certificate_file_path IS NOT NULL),
        CONSTRAINT CK_Tutor_Extra_Skill_diploma CHECK (diploma_done = 0 OR diploma_file_path IS NOT NULL)
    );
    CREATE INDEX IX_Tutor_Extra_Skill_subject ON dbo.Tutor_Extra_Skill(tutor_id, course_id);
END;
PRINT N'Tutor extra skills table is ready.';
GO
