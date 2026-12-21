import React, { useEffect } from "react";
import { StyleSheet, TouchableOpacity } from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import {
  FavouriteToggleResult,
  favouriteTutorsStore,
  useFavouriteIds,
} from "../services/favouriteTutorsStore";
import { showToast } from "../screens/utils/toast";

// ===========================================================================
// FavouriteHeartButton - React Native port of FavouriteHeartButton from the
// group member's FavouriteTutorWidgets.dart.
//
// Heart icon that saves / removes a tutor from the student's favourites
// list. Used on tutor listing cards (Find Tutor, Find Non-Visiting Tutor,
// Top Tutors) and on the Favourite Tutors screen. Every instance subscribes
// to favouriteTutorsStore, so tapping one heart instantly updates the same
// tutor's heart everywhere else on screen.
//
// Usage:
//   <FavouriteHeartButton tutorId={item?.tutor_id} tutorName={item?.tutor_name} />
// ===========================================================================

export default function FavouriteHeartButton({
  tutorId,
  tutorName = "this tutor",
  iconSize = 24,
  style,
}) {
  // Subscribe BEFORE any early return (hooks rule).
  const ids = useFavouriteIds();

  useEffect(() => {
    // Warm the shared heart cache once per login.
    favouriteTutorsStore.ensureLoaded();
  }, []);

  const numericId = Number(tutorId);
  if (!Number.isInteger(numericId) || numericId <= 0) return null;

  const isFavourite = favouriteTutorsStore.isFavourite(numericId);

  const onToggle = async () => {
    const name = String(tutorName || "").trim() || "Tutor";
    const result = await favouriteTutorsStore.toggle(numericId);

    if (result === FavouriteToggleResult.ADDED) {
      showToast(`${name} added to your favourites.`);
    } else if (result === FavouriteToggleResult.REMOVED) {
      showToast(`${name} removed from your favourites.`);
    } else {
      showToast("Could not update favourites. Please try again.", {
        forceAlert: true,
      });
    }
  };

  return (
    <TouchableOpacity
      onPress={onToggle}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      activeOpacity={0.7}
      style={[styles.button, style]}
      testID={`favourite-heart-${numericId}`}
      accessibilityRole="button"
      accessibilityLabel={
        isFavourite ? "Remove from favourites" : "Add to favourites"
      }
      accessibilityState={{ selected: isFavourite }}
    >
      <Icon
        name={isFavourite ? "favorite" : "favorite-border"}
        size={iconSize}
        color={isFavourite ? "#E25555" : "#90A4AE"}
      />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 36,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
});
