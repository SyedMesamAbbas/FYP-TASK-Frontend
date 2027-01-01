-- Corrects three tutors saved with Saddar, Rawalpindi coordinates (33.5973, 73.0479)
-- although their location is a different area. New points are approximate area centres.
-- Safe to run more than once: a row is changed only while it still has the old point.
--
-- Note: tutor 4 has a teaching radius of 0, so after this they no longer appear in the
-- visiting search of a student in Saddar.

USE HouseofTutorDb;
GO

SELECT tutor_id, location, Latitude, Longitude, radius
FROM Tutor WHERE tutor_id IN (1, 4, 14);

UPDATE t
SET t.Latitude = v.NewLat,
    t.Longitude = v.NewLng
FROM Tutor t
JOIN (VALUES
    (4,  'F-10, Islamabad',           33.695, 73.010),
    (1,  'Satellite Town, Rawalpindi', 33.640, 73.063),
    (14, 'Rehmanabad, Rawalpindi',     33.631, 73.068)
) AS v (TutorId, Area, NewLat, NewLng)
    ON t.tutor_id = v.TutorId AND t.location = v.Area
WHERE ABS(t.Latitude - 33.5973) < 0.00001
  AND ABS(t.Longitude - 73.0479) < 0.00001;

SELECT tutor_id, location, Latitude, Longitude, radius
FROM Tutor WHERE tutor_id IN (1, 4, 14);
GO
