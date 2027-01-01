-- Topics the tutor chose for a one-to-one make-up. Safe to run more than once. No existing table or row is changed.
SET QUOTED_IDENTIFIER ON;
SET ANSI_NULLS ON;
SET NOCOUNT ON;

IF OBJECT_ID('dbo.Request_Makeup_Topic') IS NULL
CREATE TABLE dbo.Request_Makeup_Topic (
    request_id int NOT NULL REFERENCES dbo.Request(request_id) ON DELETE CASCADE,  -- the make-up class
    topic_id   int NOT NULL REFERENCES dbo.Course_Topic(topic_id),
    PRIMARY KEY (request_id, topic_id)
);
PRINT N'One-to-one make-up topics are ready.';
GO
