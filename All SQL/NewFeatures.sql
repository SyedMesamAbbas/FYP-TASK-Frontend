/* Password reset, help center, parent chat, notification settings, study material and
   feedback replies. Run once on HouseofTutorDb; running it again changes nothing.
   No existing rows are changed. Payment receipts need no table. */
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Password_Reset_Request') IS NULL
CREATE TABLE dbo.Password_Reset_Request (
    reset_id INT PRIMARY KEY IDENTITY(1,1),
    user_id INT,
    call_code VARCHAR(10),
    secret_hash VARCHAR(64),
    status VARCHAR(20),
    created_at DATETIME,
    decided_at DATETIME,
    decided_by_user_id INT,
    remarks NVARCHAR(500)
);

IF OBJECT_ID('dbo.Faq') IS NULL
CREATE TABLE dbo.Faq (
    faq_id INT PRIMARY KEY IDENTITY(1,1),
    question NVARCHAR(300),
    answer NVARCHAR(2000),
    audience VARCHAR(20),
    created_at DATETIME
);

IF OBJECT_ID('dbo.Support_Ticket') IS NULL
CREATE TABLE dbo.Support_Ticket (
    ticket_id INT PRIMARY KEY IDENTITY(1,1),
    user_id INT,
    category VARCHAR(30),
    subject NVARCHAR(150),
    status VARCHAR(20),
    created_at DATETIME,
    updated_at DATETIME
);

IF OBJECT_ID('dbo.Support_Ticket_Reply') IS NULL
CREATE TABLE dbo.Support_Ticket_Reply (
    reply_id INT PRIMARY KEY IDENTITY(1,1),
    ticket_id INT,
    sender_user_id INT,
    is_admin BIT,
    message NVARCHAR(2000),
    created_at DATETIME
);

IF OBJECT_ID('dbo.Parent_Tutor_Message') IS NULL
CREATE TABLE dbo.Parent_Tutor_Message (
    message_id INT PRIMARY KEY IDENTITY(1,1),
    parent_user_id INT,
    tutor_user_id INT,
    sender_user_id INT,
    message_text NVARCHAR(1000),
    is_read BIT,
    sent_at DATETIME
);

IF OBJECT_ID('dbo.Notification_Preference') IS NULL
CREATE TABLE dbo.Notification_Preference (
    preference_id INT PRIMARY KEY IDENTITY(1,1),
    user_id INT,
    category VARCHAR(40),
    is_enabled BIT
);

IF OBJECT_ID('dbo.Study_Material') IS NULL
CREATE TABLE dbo.Study_Material (
    material_id INT PRIMARY KEY IDENTITY(1,1),
    tutor_id INT,
    course_id INT,
    topic_id INT,
    title NVARCHAR(150),
    description NVARCHAR(500),
    original_name NVARCHAR(200),
    stored_name VARCHAR(100),
    content_type VARCHAR(50),
    size_bytes INT,
    uploaded_at DATETIME
);

IF OBJECT_ID('dbo.Feedback_Reply') IS NULL
CREATE TABLE dbo.Feedback_Reply (
    reply_id INT PRIMARY KEY IDENTITY(1,1),
    feedback_id INT,
    tutor_id INT,
    reply_text NVARCHAR(500),
    created_at DATETIME
);

-- Let notifications of the new types be saved.
DECLARE @name sysname, @definition nvarchar(max), @type sysname;
DECLARE types CURSOR LOCAL FAST_FORWARD FOR
    SELECT v FROM (VALUES ('PasswordReset'), ('SupportReply'), ('ParentMessage'), ('StudyMaterial'), ('FeedbackReply')) x(v);
OPEN types;
FETCH NEXT FROM types INTO @type;
WHILE @@FETCH_STATUS = 0
BEGIN
    SELECT @name = NULL, @definition = NULL;
    SELECT @name = name, @definition = definition FROM sys.check_constraints
    WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
    IF @name IS NOT NULL AND @definition NOT LIKE '%''' + @type + '''%'
    BEGIN
        DECLARE @sql nvarchar(max) =
            N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
            N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
            N' CHECK (' + @definition + N' OR [notification_type]=''' + @type + N''');';
        EXEC sp_executesql @sql;
    END
    FETCH NEXT FROM types INTO @type;
END
CLOSE types;
DEALLOCATE types;

COMMIT;
