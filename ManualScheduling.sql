/* Manual pre-scheduling and rescheduling. Run once on HouseofTutorDb (safe to run again).
   Adds one column: who asked to move a class. No existing data is changed. */
IF COL_LENGTH('dbo.Request', 'initiated_by') IS NULL
    ALTER TABLE dbo.Request ADD initiated_by varchar(10) NULL;
