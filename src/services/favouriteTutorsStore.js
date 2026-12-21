import { useSyncExternalStore } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { BASE_URL, apiFetch } from "../config/api";

// ===========================================================================
// Favourite Tutors store - React Native port of the group member's
// favourite_tutors_service.dart (FavouriteTutorsStore).
//
// Shared, lightweight cache of the tutors the logged-in student has marked
// as favourite (the heart icons across every tutor screen). A single store
// keeps all screens (find tutor, non-visiting, top tutors, favourites list)
// in sync - the same role the ChangeNotifier singleton plays in Flutter.
// The pattern mirrors compareSelectionStore.js (subscribe/getSnapshot).
//
// Source of truth is the database, via:
//   GET    /api/FavouriteTutor/favourite-ids   -> { tutor_ids: [...] }
//   POST   /api/FavouriteTutor/add            { tutor_id }
//   DELETE /api/FavouriteTutor/remove/{tutorId}
//   GET    /api/FavouriteTutor/my-favourites  -> { favourites: [...] }
// ===========================================================================

export const FavouriteToggleResult = Object.freeze({
  ADDED: "added",
  REMOVED: "removed",
  ERROR: "error",
});

const endpoint = `${BASE_URL}/FavouriteTutor`;

let favouriteIds = new Set();
let loadedUserId = null;
let isLoading = false;
let snapshot = Object.freeze([]);
const listeners = new Set();

const emit = () => listeners.forEach((listener) => listener());

const commit = () => {
  snapshot = Object.freeze([...favouriteIds].sort((a, b) => a - b));
  emit();
};

// Authenticated JSON request helper (same pattern as notificationApi.js).
async function request(path, options = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) {
    throw new Error("Your login session has expired. Please sign in again.");
  }

  const response = await apiFetch(`${endpoint}${path}`, {
    ...options,
    headers: {
      Accept: "application/json",
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (e) {
    body = { message: text };
  }

  if (!response.ok) {
    throw new Error(
      (body && (body.message || body.title || body.detail)) ||
        `Favourite tutors request failed (${response.status}).`
    );
  }
  return body;
}

export const favouriteTutorsStore = {
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },

  /** Frozen array of favourited tutor ids - stable for useSyncExternalStore. */
  getSnapshot() {
    return snapshot;
  },

  isFavourite(tutorId) {
    return favouriteIds.has(Number(tutorId));
  },

  /**
   * Loads the favourited tutor ids once per login.
   * Set `force` to re-download (e.g. pull-to-refresh). Safe to call from
   * every screen - it no-ops when the cache is already warm.
   */
  async ensureLoaded({ force = false } = {}) {
    const rawUserId = await AsyncStorage.getItem("userId");
    const userId = rawUserId ? Number(rawUserId) : null;

    if (!force && loadedUserId !== null && loadedUserId === userId) return;
    if (isLoading) return;

    isLoading = true;
    try {
      const data = await request("/favourite-ids");
      const raw = (data && (data.tutor_ids ?? data.TutorIds)) || [];
      const ids = new Set();
      (Array.isArray(raw) ? raw : []).forEach((value) => {
        const parsed = Number(value);
        if (Number.isFinite(parsed)) ids.add(parsed);
      });
      favouriteIds = ids;
      loadedUserId = userId;
      commit();
    } catch (error) {
      // Keep any previously cached ids - the hearts just stay on their last
      // known state until the next successful load (same as the Dart code).
    } finally {
      isLoading = false;
    }
  },

  /**
   * Adds / removes a tutor with an optimistic heart update. The icon flips
   * immediately; if the API call fails the previous state is restored and
   * FavouriteToggleResult.ERROR is returned.
   */
  async toggle(tutorId) {
    const key = Number(tutorId);
    if (!Number.isInteger(key) || key <= 0) return FavouriteToggleResult.ERROR;

    await this.ensureLoaded();

    const wasFavourite = favouriteIds.has(key);

    // ---- optimistic update (heart flips instantly) ----
    if (wasFavourite) favouriteIds.delete(key);
    else favouriteIds.add(key);
    commit();

    try {
      if (wasFavourite) {
        await request(`/remove/${key}`, { method: "DELETE" });
      } else {
        await request("/add", {
          method: "POST",
          body: JSON.stringify({ tutor_id: key }),
        });
      }
      return wasFavourite
        ? FavouriteToggleResult.REMOVED
        : FavouriteToggleResult.ADDED;
    } catch (error) {
      if (wasFavourite) favouriteIds.add(key);
      else favouriteIds.delete(key);
      commit();
      return FavouriteToggleResult.ERROR;
    }
  },

  /**
   * Full favourite tutor rows for the Favourite Tutors screen and the
   * dashboard section: tutor name, qualification, experience, rating,
   * teaching mode, location and subjects.
   */
  async fetchMyFavourites() {
    const data = await request("/my-favourites");
    if (Array.isArray(data)) return data;
    const rows = (data && (data.favourites ?? data.Favourites)) || [];
    return Array.isArray(rows) ? rows : [];
  },

  /** Drops the cache (call on logout so the next student starts clean). */
  reset() {
    favouriteIds = new Set();
    loadedUserId = null;
    isLoading = false;
    commit();
  },
};

/** Reactive list of favourited tutor ids (frozen array, safe for memo). */
export function useFavouriteIds() {
  return useSyncExternalStore(
    favouriteTutorsStore.subscribe,
    favouriteTutorsStore.getSnapshot,
    favouriteTutorsStore.getSnapshot
  );
}
