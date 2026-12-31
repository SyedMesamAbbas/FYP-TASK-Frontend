import React from "react";
import { api, useLoad } from "./api";
import { Card, Title, Sub, Section } from "./ui";

const rupees = value => `Rs ${Number(value || 0).toLocaleString("en-PK", { maximumFractionDigits: 2 })}`;

// Study group fees are listed apart from the normal course fees.
export const isGroupFee = fee => fee.studyGroupId != null;
export const groupFeeLine = fee =>
  fee.groupSessions == null ? fee.courseTitle
    : `${fee.courseTitle} · ${fee.groupSessions} ${fee.groupSessions === 1 ? "session" : "sessions"}`;

// Group classes not yet payable because the attendance is waiting to be accepted. Accepted
// classes appear in the fee list above.
export const GroupFeesSoFar = ({ parent = false, refreshing = false }) => {
  // Also reloads when the fee screen is pulled down.
  const { data, error } = useLoad(() => api("GroupFee/so-far"), [refreshing]);

  if (error) return <Sub>Group fees could not be loaded: {error}</Sub>;
  if (!data?.length) return null;

  return (
    <>
      <Section>Group classes waiting for acceptance</Section>
      {data.map(fee => (
        <Card key={`${fee.studyGroupId}-${fee.studentId}`}>
          <Title>{fee.groupName} · {rupees(fee.amount)}</Title>
          {parent ? <Sub>Child: {fee.studentName}</Sub> : null}
          <Sub>{fee.course} · {fee.sessions} {fee.sessions === 1 ? "session" : "sessions"} waiting</Sub>
          <Sub>Payable once accepted (automatically if not answered).</Sub>
        </Card>
      ))}
    </>
  );
};
