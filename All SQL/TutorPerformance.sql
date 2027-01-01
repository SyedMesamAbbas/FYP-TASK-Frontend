/* Tutor performance: arrival times, lateness and absence incidents, late-class fee choice and
   warnings. Run once on HouseofTutorDb (safe to run again), after TopicStudyRequests.sql and
   before the new API starts. Adds five tables and three notification types; no data is changed. */
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Tutor_Performance_Setting') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Performance_Setting
    (
        setting_id        int NOT NULL CONSTRAINT PK_Tutor_Performance_Setting PRIMARY KEY
                          CONSTRAINT CK_Tutor_Performance_Setting_one CHECK (setting_id = 1),
        started_on        date NOT NULL,   -- classes before this date are never counted
        grace_minutes     int NOT NULL,
        window_days       int NOT NULL,
        response_days     int NOT NULL,
        absence_warning   int NOT NULL,
        absence_official  int NOT NULL,
        absence_review    int NOT NULL,
        late_warning      int NOT NULL,
        late_official     int NOT NULL,
        min_feedback      int NOT NULL,
        min_rating        decimal(3,2) NOT NULL,
        min_complaints    int NOT NULL,
        improvement_days  int NOT NULL
    );
END;

IF NOT EXISTS (SELECT 1 FROM dbo.Tutor_Performance_Setting)
    INSERT INTO dbo.Tutor_Performance_Setting
    VALUES (1, CAST(GETDATE() AS date), 10, 30, 3, 2, 3, 4, 3, 5, 5, 2.50, 2, 30);

/* One row per session the tutor held, so a group arrival is stored once. Pakistan local time. */
IF OBJECT_ID('dbo.Class_Session_Timing') IS NULL
    CREATE TABLE dbo.Class_Session_Timing
    (
        timing_id   int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Class_Session_Timing PRIMARY KEY,
        tutor_id    int NOT NULL CONSTRAINT FK_Class_Session_Timing_Tutor REFERENCES dbo.Tutor(tutor_id),
        class_date  date NOT NULL,
        start_time  time(0) NOT NULL,
        end_time    time(0) NOT NULL,
        arrived_at  datetime2(0) NULL,
        ended_at    datetime2(0) NULL,
        CONSTRAINT UX_Class_Session_Timing UNIQUE (tutor_id, class_date, start_time)
    );

IF OBJECT_ID('dbo.Tutor_Incident') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Incident
    (
        incident_id          int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Incident PRIMARY KEY,
        tutor_id             int NOT NULL CONSTRAINT FK_Tutor_Incident_Tutor REFERENCES dbo.Tutor(tutor_id),
        class_date           date NOT NULL,
        start_time           time(0) NOT NULL,
        end_time             time(0) NOT NULL,
        class_kind           varchar(10) NOT NULL,
        incident_type        varchar(10) NOT NULL,
        minutes              int NOT NULL,
        status               varchar(10) NOT NULL,
        reported_by_user_id  int NULL CONSTRAINT FK_Tutor_Incident_Reporter REFERENCES dbo.Users(user_id),
        report_note          nvarchar(500) NULL,
        tutor_reply          nvarchar(500) NULL,
        admin_user_id        int NULL CONSTRAINT FK_Tutor_Incident_Admin REFERENCES dbo.Users(user_id),
        admin_note           nvarchar(500) NULL,
        created_at           datetime2(0) NOT NULL,
        verified_at          datetime2(0) NULL,
        CONSTRAINT CK_Tutor_Incident_type CHECK (incident_type IN ('Absent','Late','LeftEarly')),
        CONSTRAINT CK_Tutor_Incident_status CHECK (status IN ('Reported','Disputed','Verified','Dismissed')),
        CONSTRAINT UX_Tutor_Incident UNIQUE (tutor_id, class_date, start_time, incident_type)
    );
    CREATE INDEX IX_Tutor_Incident_status ON dbo.Tutor_Incident(status, created_at);
END;

/* The fee of one student for one class the tutor was late for. choice NULL = not charged yet. */
IF OBJECT_ID('dbo.Class_Fee_Choice') IS NULL
BEGIN
    CREATE TABLE dbo.Class_Fee_Choice
    (
        choice_id           int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Class_Fee_Choice PRIMARY KEY,
        class_kind          varchar(10) NOT NULL,
        attendance_id       int NOT NULL,
        student_id          int NOT NULL CONSTRAINT FK_Class_Fee_Choice_Student REFERENCES dbo.Student(student_id),
        tutor_id            int NOT NULL CONSTRAINT FK_Class_Fee_Choice_Tutor REFERENCES dbo.Tutor(tutor_id),
        class_date          date NOT NULL,
        start_time          time(0) NOT NULL,
        scheduled_minutes   int NOT NULL,
        taught_minutes      int NOT NULL,
        full_amount         decimal(10,2) NOT NULL,
        adjusted_amount     decimal(10,2) NOT NULL,
        satisfied           bit NULL,
        choice              varchar(10) NULL,
        settled_by          varchar(10) NULL,
        chosen_by_user_id   int NULL,
        chosen_at           datetime2(0) NULL,
        due_by              datetime2(0) NULL,
        created_at          datetime2(0) NOT NULL,
        CONSTRAINT CK_Class_Fee_Choice_kind CHECK (class_kind IN ('individual','group','makeup')),
        CONSTRAINT CK_Class_Fee_Choice_choice CHECK (choice IS NULL OR choice IN ('Full','Adjustment')),
        CONSTRAINT UX_Class_Fee_Choice UNIQUE (class_kind, attendance_id)
    );
    CREATE INDEX IX_Class_Fee_Choice_student ON dbo.Class_Fee_Choice(student_id, choice);
END;

IF OBJECT_ID('dbo.Tutor_Warning') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Warning
    (
        warning_id        int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Warning PRIMARY KEY,
        tutor_id          int NOT NULL CONSTRAINT FK_Tutor_Warning_Tutor REFERENCES dbo.Tutor(tutor_id),
        category          varchar(15) NOT NULL,
        stage             int NOT NULL,
        reason            nvarchar(500) NOT NULL,
        trigger_key       varchar(80) NOT NULL,
        monitoring_id     int NULL CONSTRAINT FK_Tutor_Warning_Case REFERENCES dbo.Tutor_Monitoring(monitoring_id),
        monitoring_until  date NOT NULL,
        status            varchar(10) NOT NULL,
        created_at        datetime2(0) NOT NULL,
        CONSTRAINT CK_Tutor_Warning_category CHECK (category IN ('Attendance','Punctuality','Teaching','Safety')),
        CONSTRAINT CK_Tutor_Warning_status CHECK (status IN ('Open','Improved','Escalated')),
        CONSTRAINT UX_Tutor_Warning UNIQUE (tutor_id, trigger_key)
    );
END;

DECLARE @type varchar(30), @name sysname, @definition nvarchar(max);
DECLARE types CURSOR LOCAL FAST_FORWARD FOR
    SELECT t FROM (VALUES ('TutorWarning'), ('ClassArrival'), ('FeeChoice')) AS v(t);
OPEN types;
FETCH NEXT FROM types INTO @type;
WHILE @@FETCH_STATUS = 0
BEGIN
    SET @name = NULL;
    SELECT @name = name, @definition = definition FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
    IF @name IS NOT NULL AND CHARINDEX(N'''' + @type + N'''', @definition) = 0
    BEGIN
        DECLARE @sql nvarchar(max) =
            N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
            N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
            N' CHECK (' + @definition + N' OR [notification_type]=''' + @type + N''');';
        EXEC sys.sp_executesql @sql;
    END;
    FETCH NEXT FROM types INTO @type;
END;
CLOSE types;
DEALLOCATE types;

COMMIT TRANSACTION;
