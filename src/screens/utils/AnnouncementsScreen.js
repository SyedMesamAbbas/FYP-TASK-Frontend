import React, { useMemo, useState } from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { api, useLoad, niceDate } from "../Attendance/api";
import { Screen } from "../Attendance/ui";

const PALETTE = {
  teal: "#168779",
  tealDark: "#0F665B",
  tealSoft: "#E3F4F1",
  tealBorder: "#B4DFD7",
  bg: "#F3F7F6",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FBFA",
  border: "#E2ECE9",
  text: "#17312E",
  textSecondary: "#546864",
  textMuted: "#7B8D89",
  student: "#0369A1",
  studentBg: "#E0F2FE",
  tutor: "#6D28D9",
  tutorBg: "#EDE9FE",
};

const getAudienceMeta = (audience, isParent) => {
  const normalized = String(audience || "").trim().toLowerCase();
  if (isParent && normalized === "student") {
    return { label: "For students", color: PALETTE.student, bg: PALETTE.studentBg };
  }
  if (normalized === "student") {
    return { label: "Students", color: PALETTE.student, bg: PALETTE.studentBg };
  }
  if (normalized === "tutor") {
    return { label: "Tutors", color: PALETTE.tutor, bg: PALETTE.tutorBg };
  }
  if (audience) {
    return { label: String(audience), color: PALETTE.tealDark, bg: PALETTE.tealSoft };
  }
  return null;
};

// Read-only list for students, tutors and parents. The API returns only their messages.
const AnnouncementsScreen = ({ navigation, route }) => {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;
  const isParent = route?.params?.role === "parent";

  const state = useLoad(() => api("Announcement"), []);
  const [query, setQuery] = useState("");

  const renderContent = (items) => {
    const list = Array.isArray(items) ? items : [];
    const trimmed = query.trim().toLowerCase();

    const visible = trimmed
      ? list.filter(
          (a) =>
            String(a.title || "").toLowerCase().includes(trimmed) ||
            String(a.message || "").toLowerCase().includes(trimmed)
        )
      : list;

    return (
      <View style={[styles.container, isTablet && styles.responsiveContainer]}>
        {/* Summary & Search */}
        {list.length > 0 && (
          <View style={styles.toolbar}>
            <View style={styles.searchWrap}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search announcements…"
                placeholderTextColor={PALETTE.textMuted}
                style={styles.searchInput}
                returnKeyType="search"
                clearButtonMode="while-editing"
                accessibilityLabel="Search announcements"
              />
              {!!query && (
                <TouchableOpacity
                  onPress={() => setQuery("")}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel="Clear search"
                >
                  <Text style={styles.clearIcon}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.countRow}>
              <Text style={styles.countText}>
                {visible.length}{" "}
                {visible.length === 1 ? "announcement" : "announcements"}
                {trimmed ? ` matching “${query.trim()}”` : ""}
              </Text>
            </View>
          </View>
        )}

        {/* Empty States */}
        {list.length === 0 ? (
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Text style={styles.emptyIcon}>📢</Text>
            </View>
            <Text style={styles.emptyTitle}>No announcements yet</Text>
            <Text style={styles.emptySub}>
              Updates and important notices will appear here as soon as they are posted.
            </Text>
          </View>
        ) : visible.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>No matching announcements</Text>
            <Text style={styles.emptySub}>
              Try a different keyword or clear your search filter.
            </Text>
            <TouchableOpacity
              onPress={() => setQuery("")}
              activeOpacity={0.8}
              style={styles.resetBtn}
            >
              <Text style={styles.resetBtnText}>Clear Search</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* Announcement Cards */
          visible.map((a, index) => {
            const audienceMeta = getAudienceMeta(a.audience, isParent);
            const isRecent = index === 0 && !trimmed;

            return (
              <View
                key={a.announcementId ?? index}
                style={[
                  styles.card,
                  isRecent && styles.cardFeatured,
                ]}
              >
                <View style={styles.cardHeader}>
                  <View style={styles.titleBlock}>
                    <View style={styles.metaTopRow}>
                      <Text style={styles.dateText}>
                        {niceDate(a.createdDate)}
                      </Text>
                      {isRecent && (
                        <View style={styles.latestBadge}>
                          <Text style={styles.latestBadgeText}>LATEST</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.title}>
                      {a.title || "Announcement"}
                    </Text>
                  </View>

                  {audienceMeta && (
                    <View
                      style={[
                        styles.audienceBadge,
                        { backgroundColor: audienceMeta.bg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.audienceText,
                          { color: audienceMeta.color },
                        ]}
                      >
                        {audienceMeta.label}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.divider} />

                <Text style={styles.message}>
                  {a.message || "No additional details provided."}
                </Text>
              </View>
            );
          })
        )}
      </View>
    );
  };

  return (
    <Screen navigation={navigation} title="Announcements" state={state}>
      {renderContent}
    </Screen>
  );
};

const styles = StyleSheet.create({
  container: {
    paddingBottom: 24,
  },
  responsiveContainer: {
    width: "100%",
    maxWidth: 740,
    alignSelf: "center",
  },
  toolbar: {
    marginBottom: 14,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PALETTE.surface,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 44,
  },
  searchIcon: {
    fontSize: 18,
    color: PALETTE.textMuted,
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: PALETTE.text,
    paddingVertical: 0,
  },
  clearIcon: {
    fontSize: 13,
    color: PALETTE.textMuted,
    fontWeight: "700",
    paddingLeft: 8,
  },
  countRow: {
    marginTop: 8,
    paddingHorizontal: 2,
  },
  countText: {
    fontSize: 12,
    fontWeight: "600",
    color: PALETTE.textMuted,
  },
  card: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    borderLeftWidth: 4,
    borderLeftColor: PALETTE.tealBorder,
    padding: 16,
    marginBottom: 12,
    shadowColor: "#0F2925",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardFeatured: {
    borderLeftColor: PALETTE.teal,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 10,
  },
  titleBlock: {
    flex: 1,
  },
  metaTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "600",
    color: PALETTE.textMuted,
    fontVariant: ["tabular-nums"],
  },
  latestBadge: {
    backgroundColor: PALETTE.tealSoft,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  latestBadgeText: {
    fontSize: 10,
    fontWeight: "800",
    color: PALETTE.tealDark,
    letterSpacing: 0.4,
  },
  title: {
    fontSize: 16.5,
    fontWeight: "800",
    color: PALETTE.text,
    lineHeight: 22,
  },
  audienceBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  audienceText: {
    fontSize: 11.5,
    fontWeight: "700",
  },
  divider: {
    height: 1,
    backgroundColor: PALETTE.border,
    marginVertical: 12,
  },
  message: {
    fontSize: 14,
    lineHeight: 21,
    color: PALETTE.textSecondary,
  },
  emptyCard: {
    backgroundColor: PALETTE.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: PALETTE.border,
    padding: 28,
    alignItems: "center",
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: PALETTE.tealSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyIcon: {
    fontSize: 24,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: PALETTE.text,
    textAlign: "center",
  },
  emptySub: {
    fontSize: 13,
    lineHeight: 19,
    color: PALETTE.textMuted,
    textAlign: "center",
    marginTop: 6,
    maxWidth: 320,
  },
  resetBtn: {
    marginTop: 16,
    backgroundColor: PALETTE.teal,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetBtnText: {
    color: PALETTE.surface,
    fontSize: 13.5,
    fontWeight: "700",
  },
});

export default AnnouncementsScreen;
















































// import React from "react";
// import { api, useLoad, niceDate } from "../Attendance/api";
// import { Screen, Card, Title, Sub, Empty, Section } from "../Attendance/ui";

// // Read-only list for students, tutors and parents. The API returns only their messages.
// const AnnouncementsScreen = ({ navigation, route }) => {
//   const isParent = route?.params?.role === "parent";
//   const state = useLoad(() => api("Announcement"), []);
//   return (
//     <Screen navigation={navigation} title="Announcements" state={state}>
//       {items => items.length === 0 ? <Empty>No announcements yet.</Empty> : items.map(a => (
//         <Card key={a.announcementId}>
//           <Title>{a.title}</Title>
//           <Sub>{niceDate(a.createdDate)}{isParent && a.audience === "Student" ? " · For students" : ""}</Sub>
//           <Section>{a.message}</Section>
//         </Card>
//       ))}
//     </Screen>
//   );
// };

// export default AnnouncementsScreen;
