/* Stores every weekly slot as day "Tue" and time "5:00-6:00 pm".
   Safe to run more than once. No rows are added or deleted. */
USE HouseofTutorDb;
GO
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRANSACTION;

-- Request
UPDATE r SET r.[time] =
    CONCAT((DATEPART(HOUR, v.ts) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.ts)), 2), '-',
           (DATEPART(HOUR, v.te) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.te)), 2), ' ',
           CASE WHEN DATEPART(HOUR, v.te) < 12 THEN 'am' ELSE 'pm' END)
FROM dbo.Request r
CROSS APPLY (SELECT CHARINDEX('-', r.[time]) AS dash) d
CROSS APPLY (SELECT LTRIM(RTRIM(LEFT(r.[time], NULLIF(d.dash, 0) - 1))) AS s,
                    LTRIM(RTRIM(SUBSTRING(r.[time], d.dash + 1, 50))) AS e) p
CROSS APPLY (SELECT TRY_CONVERT(time, CASE WHEN p.s LIKE '%[ap]m' THEN p.s ELSE p.s + ' ' + RIGHT(p.e, 2) END) AS ts,
                    TRY_CONVERT(time, p.e) AS te) v
WHERE r.[time] LIKE '% - %' AND p.e LIKE '%[ap]m'
  AND v.ts < v.te
  -- one am/pm is written, so both ends share it, or the class ends in the noon hour
  AND (DATEPART(HOUR, v.ts) / 12 = DATEPART(HOUR, v.te) / 12 OR DATEPART(HOUR, v.te) = 12);
PRINT CONCAT('Request times changed: ', @@ROWCOUNT);

UPDATE dbo.Request SET [day] = LEFT(LTRIM([day]), 3)
WHERE LTRIM(RTRIM([day])) IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday');
PRINT CONCAT('Request days changed: ', @@ROWCOUNT);

-- Schedule
UPDATE r SET r.[time] =
    CONCAT((DATEPART(HOUR, v.ts) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.ts)), 2), '-',
           (DATEPART(HOUR, v.te) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.te)), 2), ' ',
           CASE WHEN DATEPART(HOUR, v.te) < 12 THEN 'am' ELSE 'pm' END)
FROM dbo.Schedule r
CROSS APPLY (SELECT CHARINDEX('-', r.[time]) AS dash) d
CROSS APPLY (SELECT LTRIM(RTRIM(LEFT(r.[time], NULLIF(d.dash, 0) - 1))) AS s,
                    LTRIM(RTRIM(SUBSTRING(r.[time], d.dash + 1, 50))) AS e) p
CROSS APPLY (SELECT TRY_CONVERT(time, CASE WHEN p.s LIKE '%[ap]m' THEN p.s ELSE p.s + ' ' + RIGHT(p.e, 2) END) AS ts,
                    TRY_CONVERT(time, p.e) AS te) v
WHERE r.[time] LIKE '% - %' AND p.e LIKE '%[ap]m'
  AND v.ts < v.te
  -- one am/pm is written, so both ends share it, or the class ends in the noon hour
  AND (DATEPART(HOUR, v.ts) / 12 = DATEPART(HOUR, v.te) / 12 OR DATEPART(HOUR, v.te) = 12);
PRINT CONCAT('Schedule times changed: ', @@ROWCOUNT);

UPDATE dbo.Schedule SET [day] = LEFT(LTRIM([day]), 3)
WHERE LTRIM(RTRIM([day])) IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday');
PRINT CONCAT('Schedule days changed: ', @@ROWCOUNT);

-- Student_Schedule
UPDATE r SET r.[time] =
    CONCAT((DATEPART(HOUR, v.ts) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.ts)), 2), '-',
           (DATEPART(HOUR, v.te) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.te)), 2), ' ',
           CASE WHEN DATEPART(HOUR, v.te) < 12 THEN 'am' ELSE 'pm' END)
FROM dbo.Student_Schedule r
CROSS APPLY (SELECT CHARINDEX('-', r.[time]) AS dash) d
CROSS APPLY (SELECT LTRIM(RTRIM(LEFT(r.[time], NULLIF(d.dash, 0) - 1))) AS s,
                    LTRIM(RTRIM(SUBSTRING(r.[time], d.dash + 1, 50))) AS e) p
CROSS APPLY (SELECT TRY_CONVERT(time, CASE WHEN p.s LIKE '%[ap]m' THEN p.s ELSE p.s + ' ' + RIGHT(p.e, 2) END) AS ts,
                    TRY_CONVERT(time, p.e) AS te) v
WHERE r.[time] LIKE '% - %' AND p.e LIKE '%[ap]m'
  AND v.ts < v.te
  -- one am/pm is written, so both ends share it, or the class ends in the noon hour
  AND (DATEPART(HOUR, v.ts) / 12 = DATEPART(HOUR, v.te) / 12 OR DATEPART(HOUR, v.te) = 12);
PRINT CONCAT('Student_Schedule times changed: ', @@ROWCOUNT);

UPDATE dbo.Student_Schedule SET [day] = LEFT(LTRIM([day]), 3)
WHERE LTRIM(RTRIM([day])) IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday');
PRINT CONCAT('Student_Schedule days changed: ', @@ROWCOUNT);

COMMIT TRANSACTION;
GO
