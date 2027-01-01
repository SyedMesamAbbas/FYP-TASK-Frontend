/* Course completion quiz, automatic marking and certificates.
   Run once on HouseofTutorDb, after LtRoomTimeFormat.sql (safe to run again).
   Adds three tables and one assessment type. No existing row is changed. */
USE HouseofTutorDb;
GO
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Quiz_Question') IS NULL
BEGIN
    CREATE TABLE dbo.Quiz_Question
    (
        question_id     int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Quiz_Question PRIMARY KEY,
        assessment_id   int NOT NULL CONSTRAINT FK_Quiz_Question_Assessment
                            REFERENCES dbo.Assessment(assessment_id) ON DELETE CASCADE,
        topic_id        int NOT NULL CONSTRAINT FK_Quiz_Question_Topic REFERENCES dbo.Course_Topic(topic_id),
        question_order  int NOT NULL,
        question_text   nvarchar(1000) NOT NULL,
        option_a        nvarchar(300) NOT NULL,
        option_b        nvarchar(300) NOT NULL,
        option_c        nvarchar(300) NOT NULL,
        option_d        nvarchar(300) NOT NULL,
        correct_option  char(1) NOT NULL,
        CONSTRAINT CK_Quiz_Question_correct CHECK (correct_option IN ('A','B','C','D'))
    );
    CREATE INDEX IX_Quiz_Question_assessment ON dbo.Quiz_Question(assessment_id, question_order);

    CREATE TABLE dbo.Quiz_Answer
    (
        answer_id              int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Quiz_Answer PRIMARY KEY,
        assessment_student_id  int NOT NULL CONSTRAINT FK_Quiz_Answer_Attempt
                                   REFERENCES dbo.Assessment_Student(assessment_student_id),
        question_id            int NOT NULL CONSTRAINT FK_Quiz_Answer_Question REFERENCES dbo.Quiz_Question(question_id),
        selected_option        char(1) NOT NULL,
        is_correct             bit NOT NULL,
        CONSTRAINT UQ_Quiz_Answer UNIQUE (assessment_student_id, question_id),
        CONSTRAINT CK_Quiz_Answer_option CHECK (selected_option IN ('A','B','C','D'))
    );

    -- Names are kept as they were on the issue date.
    CREATE TABLE dbo.Course_Certificate
    (
        certificate_id         int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Course_Certificate PRIMARY KEY,
        certificate_number     varchar(20) NOT NULL CONSTRAINT UQ_Course_Certificate_number UNIQUE,
        student_id             int NOT NULL CONSTRAINT FK_Course_Certificate_Student REFERENCES dbo.Student(student_id),
        course_id              int NOT NULL CONSTRAINT FK_Course_Certificate_Course REFERENCES dbo.Course(course_id),
        tutor_id               int NOT NULL CONSTRAINT FK_Course_Certificate_Tutor REFERENCES dbo.Tutor(tutor_id),
        assessment_student_id  int NOT NULL CONSTRAINT UQ_Course_Certificate_attempt UNIQUE
                                   CONSTRAINT FK_Course_Certificate_Attempt
                                   REFERENCES dbo.Assessment_Student(assessment_student_id),
        student_name           nvarchar(200) NOT NULL,
        course_name            nvarchar(200) NOT NULL,
        tutor_name             nvarchar(200) NOT NULL,
        obtained_marks         decimal(7,2) NOT NULL,
        total_marks            decimal(7,2) NOT NULL,
        percentage             decimal(5,2) NOT NULL,
        issued_at              datetime2(0) NOT NULL,   -- Pakistan time
        CONSTRAINT UQ_Course_Certificate_student_course UNIQUE (student_id, course_id),
        CONSTRAINT CK_Course_Certificate_marks CHECK
            (total_marks > 0 AND obtained_marks BETWEEN 0 AND total_marks AND percentage BETWEEN 0 AND 100)
    );
END;

IF EXISTS (SELECT 1 FROM sys.check_constraints WHERE name = 'CK_Assessment_Type'
           AND parent_object_id = OBJECT_ID('dbo.Assessment') AND definition NOT LIKE '%''CompletionQuiz''%')
BEGIN
    ALTER TABLE dbo.Assessment DROP CONSTRAINT CK_Assessment_Type;
    ALTER TABLE dbo.Assessment WITH CHECK ADD CONSTRAINT CK_Assessment_Type
        CHECK (assessment_type IN ('Quiz','Assignment','MonthlyTest','MidTerm','Final','CompletionQuiz'));
END;

COMMIT TRANSACTION;
PRINT N'Course completion quiz tables are ready.';
GO
