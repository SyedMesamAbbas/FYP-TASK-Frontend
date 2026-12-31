import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Avatar from "../../components/Avatar";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import FavouriteHeartButton from "../../components/FavouriteHeartButton";
import { favouriteTutorsStore, useFavouriteIds } from "../../services/favouriteTutorsStore";

// ===========================================================================
// StudentFavouriteTutors - React Native port of the group member's
// StudentFavouriteTutors.dart.
//
// One place with every tutor the student has saved with the heart icon.
// Each card shows initials avatar, name, rating, qualification, experience
// and subject chips; the heart removes the tutor again. Data comes from
// GET /api/FavouriteTutor/my-favourites.
//
// Register in src/navigation/StudentStack.js:
//   import StudentFavouriteTutors from "../screens/Student/StudentFavouriteTutors";
//   <Stack.Screen name="StudentFavouriteTutors" component={StudentFavouriteTutors} />
// ===========================================================================

const PRIMARY = "#1E8E7E";
const BG = "#F4F6F8";
const TEXT = "#263238";
const MUTED = "#607D8B";
const HEART = "#E25555";

const initialsOf = (name) => {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "T";
  return words
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
};

const intOf = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : 0;
};

const doubleOf = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
};

const textOf = (value, fallback = "Not provided") => {
  const text = String(value ?? "").trim();
  if (!text || text.toLowerCase() === "null") return fallback;
  return text;
};

export default function StudentFavouriteTutors() {
  const navigation = useNavigation();

  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [favourites, setFavourites] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [profileFavourite, setProfileFavourite] = useState(null);

  const mountedRef = useRef(true);
  const firstIdsRunRef = useRef(true);

  const loadFavourites = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true);
      setErrorMessage("");
    }
    try {
      const rows = await favouriteTutorsStore.fetchMyFavourites();
      if (!mountedRef.current) return;
      setFavourites(rows);
      setErrorMessage("");
    } catch (error) {
      if (!mountedRef.current) return;
      setFavourites([]);
      setErrorMessage(error.message || String(error));
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    loadFavourites();
    return () => {
      mountedRef.current = false;
    };
  }, [loadFavourites]);

  // A heart toggle happened somewhere (probably this screen's cards):
  // refresh so removed tutors disappear (same as the Dart store listener).
  const ids = useFavouriteIds();
  useEffect(() => {
    if (firstIdsRunRef.current) {
      firstIdsRunRef.current = false;
      return;
    }
    loadFavourites({ silent: true });
  }, [ids, loadFavourites]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadFavourites({ silent: true });
  }, [loadFavourites]);

  // -----------------------------------------------------------------------
  // TUTOR CARD
  // -----------------------------------------------------------------------
  const renderFavouriteCard = ({ item }) => {
    if (!item || typeof item !== "object") return null;

    const name = textOf(item.tutor_name, "Tutor");
    const qualification = textOf(item.qualification);
    const experience = textOf(item.experience, "0");
    const rating = doubleOf(item.average_rating);
    const reviews = intOf(item.total_reviews);
    const tutorId = intOf(item.tutor_id);
    const subjects = (Array.isArray(item.subjects) ? item.subjects : [])
      .map((subject) => String(subject ?? "").trim())
      .filter(Boolean);

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => setProfileFavourite(item)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${name} profile`}
      >
        {/* HEADER: avatar, name, rating, heart */}
        <View style={styles.cardHeader}>
          {item.profile_picture_url ? (
            <Avatar url={item.profile_picture_url} name={name} size={48} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsOf(name)}</Text>
            </View>
          )}

          <View style={styles.headerInfo}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <View style={styles.ratingRow}>
              <Icon name="star" size={17} color="#F59E0B" />
              <Text style={styles.ratingText} numberOfLines={1}>
                {reviews > 0
                  ? `${rating.toFixed(1)} (${reviews} reviews)`
                  : "New tutor - no reviews yet"}
              </Text>
            </View>
          </View>

          {/* Heart = remove from favourites. */}
          <FavouriteHeartButton tutorId={tutorId > 0 ? tutorId : null} tutorName={name} />
        </View>

        {/* QUALIFICATION */}
        <View style={styles.infoRow}>
          <Icon name="school" size={17} color={PRIMARY} />
          <Text style={styles.infoText} numberOfLines={2}>
            {qualification}
          </Text>
        </View>

        {/* EXPERIENCE */}
        <View style={styles.infoRow}>
          <Icon name="workspace-premium" size={17} color={PRIMARY} />
          <Text style={styles.infoText}>
            {`${experience} ${experience === "1" ? "year" : "years"} of experience`}
          </Text>
        </View>

        {/* SUBJECTS */}
        <Text style={styles.subjectsLabel}>SUBJECTS</Text>
        {subjects.length === 0 ? (
          <Text style={styles.noSubjects}>No subjects added yet.</Text>
        ) : (
          <View style={styles.chipsWrap}>
            {subjects.map((subject) => (
              <View key={subject} style={styles.chip}>
                <Text style={styles.chipText}>{subject}</Text>
              </View>
            ))}
          </View>
        )}

        {/* OPEN PROFILE HINT */}
        <View style={styles.profileHint}>
          <Text style={styles.profileHintText}>View complete profile</Text>
          <Icon name="arrow-forward" size={15} color={PRIMARY} />
        </View>
      </TouchableOpacity>
    );
  };

  // -----------------------------------------------------------------------
  // EMPTY / ERROR VIEWS
  // -----------------------------------------------------------------------
  const renderEmptyView = () => (
    <View style={styles.stateWrap}>
      <View style={styles.emptyCircle}>
        <Icon name="favorite" size={44} color={HEART} />
      </View>
      <Text style={styles.stateTitle}>No favourite tutors yet</Text>
      <Text style={styles.stateMessage}>
        Tap the heart icon on any tutor to save them here for quick access.
      </Text>
      <TouchableOpacity
        style={styles.primaryButton}
        activeOpacity={0.85}
        onPress={() => navigation.goBack()}
        accessibilityRole="button"
      >
        <Icon name="search" size={18} color="#FFFFFF" />
        <Text style={styles.primaryButtonText}>Find tutors</Text>
      </TouchableOpacity>
    </View>
  );

  const renderErrorView = () => (
    <View style={styles.stateWrap}>
      <Icon name="error-outline" size={48} color="#FCA5A5" />
      <Text style={styles.stateMessage}>
        {errorMessage || "Unable to load favourite tutors."}
      </Text>
      <TouchableOpacity
        style={styles.primaryButton}
        activeOpacity={0.85}
        onPress={() => loadFavourites()}
        accessibilityRole="button"
      >
        <Icon name="refresh" size={18} color="#FFFFFF" />
        <Text style={styles.primaryButtonText}>Try again</Text>
      </TouchableOpacity>
    </View>
  );

  // -----------------------------------------------------------------------
  // TUTOR PROFILE MODAL
  //
  // The Flutter app pushes its TutorProfile screen here; your project has
  // no student-facing tutor-profile screen yet, so the full profile opens
  // in a modal built from the my-favourites fields.
  // -----------------------------------------------------------------------
  const renderProfileModal = () => {
    const favourite = profileFavourite;
    if (!favourite) return null;

    const name = textOf(favourite.tutor_name, "Tutor");
    const qualification = textOf(favourite.qualification);
    const experience = textOf(favourite.experience, "0");
    const teachingMode = textOf(favourite.teaching_mode, "Teaching mode unavailable");
    const location = textOf(favourite.location, "Location unavailable");
    const rating = doubleOf(favourite.average_rating);
    const reviews = intOf(favourite.total_reviews);
    const subjects = (Array.isArray(favourite.subjects) ? favourite.subjects : [])
      .map((subject) => String(subject ?? "").trim())
      .filter(Boolean);

    return (
      <Modal
        visible
        transparent
        animationType="fade"
        onRequestClose={() => setProfileFavourite(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Tutor Profile</Text>
              <TouchableOpacity
                onPress={() => setProfileFavourite(null)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel="Close tutor profile"
              >
                <Icon name="close" size={24} color={MUTED} />
              </TouchableOpacity>
            </View>

            <ScrollView
              contentContainerStyle={styles.modalScroll}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.modalHero}>
                <View style={styles.modalAvatar}>
                  <Text style={styles.modalAvatarText}>{initialsOf(name)}</Text>
                </View>
                <Text style={styles.modalName}>{name}</Text>
                <Text style={styles.modalMeta}>
                  {teachingMode} · {location}
                </Text>
                <View style={styles.ratingRow}>
                  <Icon name="star" size={18} color="#F59E0B" />
                  <Text style={styles.modalRating}>
                    {reviews > 0
                      ? `${rating.toFixed(1)} (${reviews} reviews)`
                      : "No ratings yet"}
                  </Text>
                </View>
              </View>

              <View style={styles.modalDivider} />

              <View style={styles.infoRow}>
                <Icon name="school" size={17} color={PRIMARY} />
                <Text style={styles.infoText} numberOfLines={2}>
                  {qualification}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Icon name="workspace-premium" size={17} color={PRIMARY} />
                <Text style={styles.infoText}>
                  {`${experience} ${experience === "1" ? "year" : "years"} of experience`}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Icon name="place" size={17} color={PRIMARY} />
                <Text style={styles.infoText} numberOfLines={2}>
                  {location}
                </Text>
              </View>

              <Text style={styles.subjectsLabel}>SUBJECTS</Text>
              {subjects.length === 0 ? (
                <Text style={styles.noSubjects}>No subjects added yet.</Text>
              ) : (
                <View style={styles.chipsWrap}>
                  {subjects.map((subject) => (
                    <View key={subject} style={styles.chip}>
                      <Text style={styles.chipText}>{subject}</Text>
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  };

  // -----------------------------------------------------------------------
  // BODY
  // -----------------------------------------------------------------------
  const body = () => {
    if (isLoading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={PRIMARY} />
        </View>
      );
    }
    if (favourites.length === 0) {
      return errorMessage ? renderErrorView() : renderEmptyView();
    }
    return (
      <FlatList
        data={favourites}
        keyExtractor={(item, index) =>
          String(item?.favourite_id ?? item?.tutor_id ?? index)
        }
        renderItem={renderFavouriteCard}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[PRIMARY]} tintColor={PRIMARY} />
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
      {/* APP BAR */}
      <View style={styles.appBar}>
        <TouchableOpacity
          style={styles.appBarIcon}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={24} color={TEXT} />
        </TouchableOpacity>
        <Text style={styles.appBarTitle}>Favourite Tutors</Text>
        <View style={styles.appBarIcon} />
      </View>
      <View style={styles.appBarDivider} />

      {body()}
      {renderProfileModal()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  appBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 6,
    paddingVertical: 8,
  },
  appBarIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  appBarTitle: {
    flex: 1,
    textAlign: "center",
    color: TEXT,
    fontSize: 17,
    fontWeight: "800",
  },
  appBarDivider: {
    height: 1,
    backgroundColor: "#E7EDF2",
  },

  listContent: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },

  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#EEF2F5",
    padding: 16,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOpacity: 0.035,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  cardHeader: { flexDirection: "row", alignItems: "center" },
  avatar: {
    height: 52,
    width: 52,
    borderRadius: 14,
    backgroundColor: "#E0F2F1",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontSize: 18, fontWeight: "bold", color: PRIMARY },
  headerInfo: { flex: 1, marginLeft: 12, marginRight: 4 },
  name: { fontSize: 16, fontWeight: "bold", color: TEXT },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 5,
    flexShrink: 1,
  },
  ratingText: {
    marginLeft: 4,
    fontSize: 11,
    color: "rgba(0,0,0,0.7)",
    fontWeight: "600",
    flexShrink: 1,
  },

  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginTop: 8,
  },
  infoText: {
    flex: 1,
    marginLeft: 6,
    fontSize: 12.5,
    color: "rgba(0,0,0,0.87)",
    lineHeight: 18,
  },

  subjectsLabel: {
    marginTop: 12,
    fontSize: 10.5,
    letterSpacing: 1.1,
    fontWeight: "700",
    color: MUTED,
  },
  noSubjects: { marginTop: 7, fontSize: 12, color: MUTED },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    marginTop: 7,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    backgroundColor: "#E8F5F2",
    marginRight: 7,
    marginBottom: 7,
  },
  chipText: { fontSize: 11, fontWeight: "600", color: PRIMARY },

  profileHint: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    marginTop: 12,
  },
  profileHintText: {
    fontSize: 11.5,
    fontWeight: "700",
    color: PRIMARY,
    marginRight: 4,
  },

  // EMPTY / ERROR
  stateWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 30,
  },
  emptyCircle: {
    height: 86,
    width: 86,
    borderRadius: 43,
    backgroundColor: "#E0F2F1",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  stateTitle: {
    fontSize: 18,
    fontWeight: "bold",
    color: TEXT,
    marginBottom: 8,
    textAlign: "center",
  },
  stateMessage: {
    fontSize: 13,
    color: MUTED,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 8,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: PRIMARY,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 12,
    marginTop: 12,
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
    marginLeft: 8,
  },

  // PROFILE MODAL
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.45)",
    justifyContent: "flex-end",
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "88%",
    paddingBottom: 18,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 10,
  },
  modalTitle: { fontSize: 16, fontWeight: "800", color: TEXT },
  modalScroll: { paddingHorizontal: 18, paddingBottom: 12 },
  modalHero: { alignItems: "center", paddingVertical: 8 },
  modalAvatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: "#E0F2F1",
    alignItems: "center",
    justifyContent: "center",
  },
  modalAvatarText: { fontSize: 30, fontWeight: "bold", color: PRIMARY },
  modalName: {
    marginTop: 12,
    fontSize: 19,
    fontWeight: "800",
    color: TEXT,
    textAlign: "center",
  },
  modalMeta: {
    marginTop: 4,
    fontSize: 12.5,
    color: MUTED,
    textAlign: "center",
  },
  modalRating: {
    marginLeft: 4,
    fontSize: 13,
    fontWeight: "700",
    color: TEXT,
  },
  modalDivider: {
    height: 1,
    backgroundColor: "#E7EDF2",
    marginVertical: 14,
  },
});
