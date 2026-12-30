/* Stores every LT room time like "12:00-1:00 pm", the format of the other schedules.
   Run after AnnouncementNotifications.sql. Safe to run more than once.
   Only the time text changes: no rows are added or deleted. */
USE HouseofTutorDb;
GO
SET XACT_ABORT ON;
SET NOCOUNT ON;
BEGIN TRANSACTION;

UPDATE r SET r.[time] =
    CONCAT((DATEPART(HOUR, v.ts) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.ts)), 2), '-',
           (DATEPART(HOUR, v.te) + 11) % 12 + 1, ':', RIGHT(CONCAT('0', DATEPART(MINUTE, v.te)), 2), ' ',
           CASE WHEN DATEPART(HOUR, v.te) < 12 THEN 'am' ELSE 'pm' END)
FROM dbo.LT_Room_Schedule r
CROSS APPLY (SELECT CHARINDEX('-', r.[time]) AS dash) d
CROSS APPLY (SELECT LTRIM(RTRIM(LEFT(r.[time], NULLIF(d.dash, 0) - 1))) AS s,
                    LTRIM(RTRIM(SUBSTRING(r.[time], d.dash + 1, 50))) AS e) p
CROSS APPLY (SELECT TRY_CONVERT(time, CASE WHEN p.s LIKE '%[ap]m' THEN p.s ELSE p.s + ' ' + RIGHT(p.e, 2) END) AS ts,
                    TRY_CONVERT(time, p.e) AS te) v
WHERE r.[time] LIKE '% - %' AND p.e LIKE '%[ap]m'
  AND v.ts < v.te
  -- one am/pm is written, so both ends share it, or the class ends in the noon hour
  AND (DATEPART(HOUR, v.ts) / 12 = DATEPART(HOUR, v.te) / 12 OR DATEPART(HOUR, v.te) = 12);
PRINT CONCAT('LT_Room_Schedule times changed: ', @@ROWCOUNT);

COMMIT TRANSACTION;
GO
