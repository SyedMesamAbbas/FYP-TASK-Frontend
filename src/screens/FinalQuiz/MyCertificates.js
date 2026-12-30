// Student: all earned certificates, with preview and download.
import React from "react";
import { Screen, Card, Title, Sub, Empty } from "../Attendance/ui";
import { useLoad } from "../Attendance/api";
import { FileRow } from "../Assessment/AssessmentUi";
import { api, day, num, percent } from "../Assessment/academicApi";

export default function MyCertificates({ navigation }) {
  const state = useLoad(() => api("final-quiz/certificates"), []);
  return (
    <Screen navigation={navigation} title="My Certificates" state={state}>
      {certificates => (
        <>
          {!certificates.length ? <Empty>No certificates yet. Pass a final quiz to earn one.</Empty> : null}
          {certificates.map(c => (
            <Card key={c.certificateId}>
              <Title>{c.courseName}</Title>
              <Sub>Tutor: {c.tutorName}</Sub>
              <Sub>Issued: {day(c.issuedAt)}</Sub>
              <Sub>Certificate number: {c.certificateNumber}</Sub>
              <Sub>Result: {num(c.obtainedMarks)}/{num(c.totalMarks)} ({percent(c.percentage)})</Sub>
              <FileRow navigation={navigation} label="Certificate" name={`${c.certificateNumber}.pdf`}
                path={`final-quiz/certificates/${c.certificateId}/pdf`} />
            </Card>
          ))}
        </>
      )}
    </Screen>
  );
}
