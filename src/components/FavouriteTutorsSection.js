import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Avatar from "./Avatar";
import { useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import {
  favouriteTutorsStore,
  useFavouriteIds,
} from "../services/favouriteTutorsStore";

// ===========================================================================
// FavouriteTutorsSection - React Native port of FavouriteTutorsSection from
// the group member's FavouriteTutorWidgets.dart.
//
// "Favourite Tutors" block on the student dashboard: horizontal list of the
// saved tutors (initials avatar, name, qualification, rating, subjects
// summary) with a "See all" link that opens the StudentFavouriteTutors
// screen. Reloads automatically whenever a heart is tapped anywhere.
//
// Optional dashboard block - add inside StudentHome.js <ScrollView>:
//   import FavouriteTutorsSection from "../../components/FavouriteTutorsSection";
//   <FavouriteTutorsSection navigation={navigation} />
// ===========================================================================

const PRIMARY = "#1E8E7E";
const TEXT = "#263238";
const MUTED = "#607D8B";
const CARD_BORDER = "#E7EDF2";
const HEART = "#E25555";
const HEART_OUTLINE = "#90A4AE";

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

const subjectSummary = (favourite) => {
  const subjects = favourite && Array.isArray(favourite.subjects) ? favourite.subjects : [];
  if (subjects.length === 0) return "No subjects yet";
  const first = String(subjects[0] || "");
  return subjects.length === 1 ? first : `${first} +${subjects.length - 1}`;
};

export default function FavouriteTutorsSection({ navigation: navigationProp }) {
  const hookNavigation = useNavigation();
  const navigation = navigationProp || hookNavigation;

  const [favourites, setFavourites] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Any heart toggle anywhere in the app refreshes this section.
  const ids = useFavouriteIds();

  const load = useCallback(async () => {
    try {
      await favouriteTutorsStore.ensureLoaded();
      const rows = await favouriteTutorsStore.fetchMyFavourites();
      setFavourites(rows);
    } catch (error) {
      // Keep the previous rows; the section simply stays as-is.
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, ids]);

  const openAll = () => {
    navigation.navigate("StudentFavouriteTutors");
  };

  const openProfile = (favourite) => {
    if (!favourite || typeof favourite !== "object") return;
    const tutorId = Number(favourite.tutor_id);
    if (!Number.isInteger(tutorId) || tutorId <= 0) return;
    navigation.navigate("StudentFavouriteTutors");
  };

  const renderCard = (favourite, index) => {
    if (!favourite || typeof favourite !== "object") return null;

    const name = String(favourite.tutor_name || "Tutor");
    const qualification = String(favourite.qualification || "Not provided");
    const rating = Number(favourite.average_rating) || 0;
    const reviews = Number(favourite.total_reviews) || 0;

    return (
      <TouchableOpacity
        key={String(favourite.favourite_id ?? favourite.tutor_id ?? index)}
        style={styles.card}
        activeOpacity={0.8}
        onPress={() => openProfile(favourite)}
        accessibilityRole="button"
        accessibilityLabel={`${name} profile`}
      >
        <View style={styles.cardTopRow}>
          {favourite.profile_picture_url ? (
            <Avatar url={favourite.profile_picture_url} name={name} size={34} />
          ) : (
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initialsOf(name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <Icon name="favorite" size={15} color={HEART} />
        </View>

        <Text style={styles.cardName} numberOfLines={1}>
          {name}
        </Text>
        <Text style={styles.cardQualification} numberOfLines={1}>
          {qualification}
        </Text>

        <View style={styles.ratingRow}>
          <Icon name="star" size={14} color="#F59E0B" />
          <Text style={styles.ratingText}>
            {reviews > 0 ? `${rating.toFixed(1)} (${reviews})` : "New"}
          </Text>
        </View>

        <View style={{ flex: 1 }} />
        <Text style={styles.subjectSummary} numberOfLines={1}>
          {subjectSummary(favourite)}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.wrap}>
      {/* TITLE ROW */}
      <View style={styles.titleRow}>
        <Text style={styles.title}>Favourite Tutors</Text>
        <TouchableOpacity onPress={openAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Text style={styles.seeAll}>See all</Text>
        </TouchableOpacity>
      </View>

      {/* CONTENT */}
      {isLoading ? (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={PRIMARY} />
        </View>
      ) : favourites.length === 0 ? (
        <View style={styles.emptyBox}>
          <Icon name="favorite-border" size={20} color={HEART_OUTLINE} />
          <Text style={styles.emptyText} numberOfLines={2}>
            Tap the heart on any tutor to save them here.
          </Text>
          <TouchableOpacity onPress={openAll} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.openLink}>Open</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cardsRow}
        >
          {favourites.map(renderCard)}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 18 },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  title: { fontSize: 17, fontWeight: "800", color: TEXT, flex: 1 },
  seeAll: { color: PRIMARY, fontWeight: "700", fontSize: 14 },
  loadingRow: { paddingVertical: 18, alignItems: "center" },
  emptyBox: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CARD_BORDER,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  emptyText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 12.5,
    color: MUTED,
  },
  openLink: { color: PRIMARY, fontWeight: "700", fontSize: 13 },
  cardsRow: { paddingRight: 6 },
  card: {
    width: 168,
    height: 148,
    marginRight: 10,
    padding: 12,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: CARD_BORDER,
  },
  cardTopRow: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "#E8F5F2",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: PRIMARY, fontWeight: "bold", fontSize: 12 },
  cardName: {
    marginTop: 8,
    fontSize: 12.5,
    fontWeight: "800",
    color: TEXT,
  },
  cardQualification: {
    marginTop: 3,
    fontSize: 10.5,
    color: MUTED,
  },
  ratingRow: { flexDirection: "row", alignItems: "center", marginTop: 5 },
  ratingText: {
    marginLeft: 3,
    fontSize: 10.5,
    fontWeight: "700",
    color: TEXT,
  },
  subjectSummary: {
    marginTop: 6,
    fontSize: 10,
    fontWeight: "600",
    color: PRIMARY,
  },
});
