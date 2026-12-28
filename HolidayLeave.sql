/* Holiday and leave management. Run once on HouseofTutorDb (safe to run again).
   Adds one table and one notification type. No existing data is changed. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRANSACTION;

IF OBJECT_ID('dbo.Tutor_Leave') IS NULL
BEGIN
    CREATE TABLE dbo.Tutor_Leave
    (
        leave_id    int IDENTITY(1,1) NOT NULL CONSTRAINT PK_Tutor_Leave PRIMARY KEY,
        tutor_id    int NOT NULL CONSTRAINT FK_Tutor_Leave_Tutor REFERENCES dbo.Tutor(tutor_id),
        start_date  date NOT NULL,
        end_date    date NULL,
        start_time  time(0) NULL,
        end_time    time(0) NULL,
        week_day    varchar(3) NULL,
        reason      varchar(30) NOT NULL,
        note        nvarchar(300) NULL,
        created_at  datetime2 NOT NULL CONSTRAINT DF_Tutor_Leave_created DEFAULT (SYSDATETIME()),
        CONSTRAINT CK_Tutor_Leave_dates CHECK
            ((week_day IS NULL AND end_date IS NOT NULL AND end_date >= start_date)
             OR (week_day IS NOT NULL AND end_date IS NULL)),
        CONSTRAINT CK_Tutor_Leave_times CHECK
            ((start_time IS NULL AND end_time IS NULL)
             OR (start_time IS NOT NULL AND end_time IS NOT NULL AND end_time > start_time)),
        CONSTRAINT CK_Tutor_Leave_weekday CHECK
            (week_day IS NULL OR week_day IN ('Mon','Tue','Wed','Thu','Fri','Sat','Sun'))
    );
    CREATE INDEX IX_Tutor_Leave_tutor ON dbo.Tutor_Leave(tutor_id, start_date);
END;

DECLARE @name sysname, @definition nvarchar(max);
SELECT @name = name, @definition = definition FROM sys.check_constraints
WHERE parent_object_id = OBJECT_ID('dbo.Notification') AND definition LIKE '%notification_type%';
IF @name IS NOT NULL AND @definition NOT LIKE '%''TutorLeave''%'
BEGIN
    DECLARE @sql nvarchar(max) =
        N'ALTER TABLE dbo.Notification DROP CONSTRAINT ' + QUOTENAME(@name) + N';' +
        N'ALTER TABLE dbo.Notification WITH CHECK ADD CONSTRAINT ' + QUOTENAME(@name) +
        N' CHECK (' + @definition + N' OR [notification_type]=''TutorLeave'');';
    EXEC sys.sp_executesql @sql;
END;

COMMIT TRANSACTION;
