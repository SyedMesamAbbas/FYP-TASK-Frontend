import React from "react";
import { Text, View } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { api, useLoad } from "../Attendance/api";
import { Screen, Card, Title, Sub, Empty, styles } from "../Attendance/ui";
import { localDateTime, localDay } from "./complaintFormat";
import PeriodGroups from "./PeriodGroups";
import colors from "./colors";

const Stars = ({ rating }) => (
  <View style={styles.row} accessibilityLabel={`${rating} out of 5 stars`}>
    <Text>
      {[1, 2, 3, 4, 5].map(star => (
        <Icon key={star} size={18} color="#F5B82E" name={star <= rating ? "star" : "star-border"} />
      ))}
    </Text>
  </View>
);

export default function TutorReviews({ navigation, route }) {
  const { tutorId } = route.params;
  const state = useLoad(() => api(`FeedbackReply/tutor/${tutorId}`), [tutorId]);
  return (
    <Screen navigation={navigation} title="Reviews" state={state}>
      {data => (
        <>
          <Card>
            <Title>{data.tutorName}</Title>
            <Sub>
              {data.reviews.length === 0
                ? "No reviews yet"
                : `${data.averageRating} of 5 from ${data.reviews.length} review(s)`}
            </Sub>
          </Card>
          {data.reviews.length === 0 ? <Empty>Nothing to show.</Empty> : (
            <PeriodGroups items={data.reviews} noun="reviews" dateOf={r => localDay(r.feedbackDate)} ratingOf={r => r.rating} render={r => (
            <Card key={r.feedbackId}>
              <Stars rating={r.rating} />
              <Sub>{r.courseName} · {localDateTime(r.feedbackDate)}</Sub>
              <Text style={styles.checkLabel}>{r.comment || "No comment."}</Text>
              {r.reply ? (
                <View style={[styles.options, { backgroundColor: colors.lightGreen }]}>
                  <Text style={styles.fieldLabel}>Tutor's reply</Text>
                  <Text style={styles.checkLabel}>{r.reply.replyText}</Text>
                </View>
              ) : null}
            </Card>
            )} />
          )}
        </>
      )}
    </Screen>
  );
}
