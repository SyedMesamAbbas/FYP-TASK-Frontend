import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  View,
  StyleSheet,
  SafeAreaView,
  Text,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
  Keyboard,
  StatusBar,
  Platform,
} from "react-native";
import MapView, { Marker, UrlTile } from "react-native-maps";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Icon from "react-native-vector-icons/MaterialIcons";
import {BASE_URL, apiFetch} from "../../config/api";
import colors from "../utils/colors";

// react-native-maps only fills in {x}, {y} and {z}. OpenStreetMap's own tile
// server blocks requests from this app, so Esri's street map is used.
const MAP_TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";

const PRIMARY_COLOR = colors?.primary || "#4F46E5";

// Pakistan bounding box (approx.)
const PK_BOUNDS = {
  minLat: 23.6,
  maxLat: 37.1,
  minLng: 60.8,
  maxLng: 77.9,
};

const isInPakistan = (lat, lng) =>
  lat >= PK_BOUNDS.minLat &&
  lat <= PK_BOUNDS.maxLat &&
  lng >= PK_BOUNDS.minLng &&
  lng <= PK_BOUNDS.maxLng;

const MapScreen = ({ navigation, route }) => {
  const mapRef = useRef(null);
  const searchRequestId = useRef(0);
  const debounceRef = useRef(null);

  const [region] = useState({
    latitude: 33.6844,
    longitude: 73.0479,
    latitudeDelta: 0.05,
    longitudeDelta: 0.05,
  });

  const [marker, setMarker] = useState({
    latitude: 33.6844,
    longitude: 73.0479,
  });

  const [loading, setLoading] = useState(false);

  // Search state
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [noResults, setNoResults] = useState(false);

  // ---------- Search (Pakistan only) ----------
  const searchPlaces = useCallback(async (text) => {
    const requestId = ++searchRequestId.current;

    try {
      setSearching(true);
      setNoResults(false);

      const url =
        `https://nominatim.openstreetmap.org/search?format=json` +
        `&q=${encodeURIComponent(text)}` +
        `&countrycodes=pk` +
        `&viewbox=${PK_BOUNDS.minLng},${PK_BOUNDS.maxLat},${PK_BOUNDS.maxLng},${PK_BOUNDS.minLat}` +
        `&bounded=1` +
        `&addressdetails=1` +
        `&accept-language=en` +
        `&limit=6`;

      const response = await apiFetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "TutorApp/1.0 (location-picker)",
        },
      });

      const data = await response.json();

      // Ignore stale responses
      if (requestId !== searchRequestId.current) return;

      // Extra safety: keep only results inside Pakistan
      const filtered = (Array.isArray(data) ? data : []).filter((item) => {
        const lat = parseFloat(item.lat);
        const lng = parseFloat(item.lon);
        const countryOk =
          !item.address?.country_code ||
          item.address.country_code.toLowerCase() === "pk";
        return countryOk && isInPakistan(lat, lng);
      });

      setResults(filtered);
      setNoResults(filtered.length === 0);
    } catch (error) {
      if (requestId !== searchRequestId.current) return;
      console.log("Search error:", error);
      setResults([]);
      setNoResults(false);
      Alert.alert("Search Error", "Could not search right now. Check your internet connection.");
    } finally {
      if (requestId === searchRequestId.current) {
        setSearching(false);
      }
    }
  }, []);

  // Debounced search while typing
  const handleQueryChange = (text) => {
    setQuery(text);
    setNoResults(false);

    if (debounceRef.current) clearTimeout(debounceRef.current);

    if (text.trim().length < 3) {
      searchRequestId.current++; // cancel pending
      setResults([]);
      setSearching(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      searchPlaces(text.trim());
    }, 700);
  };

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleSubmitSearch = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length >= 2) {
      searchPlaces(query.trim());
    }
  };

  const clearSearch = () => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    searchRequestId.current++;
    setQuery("");
    setResults([]);
    setNoResults(false);
    setSearching(false);
  };

  const handleSelectResult = (item) => {
    const latitude = parseFloat(item.lat);
    const longitude = parseFloat(item.lon);

    setMarker({ latitude, longitude });
    setQuery(item.display_name.split(",").slice(0, 2).join(",").trim());
    setResults([]);
    setNoResults(false);
    Keyboard.dismiss();

    mapRef.current?.animateToRegion(
      {
        latitude,
        longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      },
      600
    );
  };

  // ---------- Map press ----------
  const handleMapPress = (event) => {
    const { coordinate } = event.nativeEvent;

    if (!isInPakistan(coordinate.latitude, coordinate.longitude)) {
      Alert.alert("Outside Pakistan", "Please select a location within Pakistan.");
      return;
    }

    Keyboard.dismiss();
    setResults([]);
    setNoResults(false);
    setMarker(coordinate);
  };

  // ---------- Submit ----------
  const handleSubmit = async () => {
    try {
      setLoading(true);

      const userIdSafe = route?.params?.userId;

      console.log("UserId:", userIdSafe);
      console.log("Marker:", marker);

      if (!isInPakistan(marker.latitude, marker.longitude)) {
        Alert.alert("Outside Pakistan", "Please select a location within Pakistan.");
        return;
      }

      await AsyncStorage.setItem("latitude", marker.latitude.toString());
      await AsyncStorage.setItem("longitude", marker.longitude.toString());

      console.log("Saved Lat/Lng:", marker.latitude, marker.longitude);

      if (!userIdSafe) {
        Alert.alert("Error", "UserId not received from signup");
        return;
      }

      const response = await apiFetch(`${BASE_URL}/Auth/update-location`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId: userIdSafe,
          locationToken: route?.params?.locationToken,
          latitude: marker.latitude,
          longitude: marker.longitude,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        Alert.alert(
          "Success",
          `Location saved successfully!\n\n${data.address || ""}`,
          [
            {
              text: "OK",
              onPress: () => navigation.replace("Login"),
            },
          ]
        );
      } else {
        Alert.alert("Warning", data.message || "Saved locally but server failed");
      }
    } catch (error) {
      console.log("ERROR:", error);
      Alert.alert("Error", error.message);
    } finally {
      setLoading(false);
    }
  };

  const showDropdown = results.length > 0 || noResults;

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header + Search */}
      <View style={styles.headerCard}>
        <View style={styles.headerTextRow}>
          <View style={styles.headerIconCircle}>
            <Icon name="my-location" size={20} color={PRIMARY_COLOR} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Select Your Location</Text>
            <Text style={styles.subtitle}>
              Search or tap on the map to drop a pin (Pakistan only)
            </Text>
          </View>
        </View>

        <View style={styles.searchBar}>
          <Icon name="search" size={20} color="#64748B" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search city, area or address in Pakistan"
            placeholderTextColor="#94A3B8"
            value={query}
            onChangeText={handleQueryChange}
            onSubmitEditing={handleSubmitSearch}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {searching ? (
            <ActivityIndicator size="small" color={PRIMARY_COLOR} />
          ) : query.length > 0 ? (
            <TouchableOpacity onPress={clearSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
              <Icon name="close" size={20} color="#64748B" />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {/* Map */}
      <View style={styles.mapContainer}>
        <MapView
          ref={mapRef}
          style={styles.map}
          initialRegion={region}
          onPress={handleMapPress}
          showsUserLocation={false}
          mapType={Platform.OS === "android" ? "none" : "standard"}
          minZoomLevel={4}
          maxZoomLevel={17}
          onPanDrag={Keyboard.dismiss}
        >
          <UrlTile
            urlTemplate={MAP_TILE_URL}
            maximumZ={19}
            flipY={false}
          />

          <Marker coordinate={marker}>
            <View style={styles.customMarkerContainer}>
              <View style={styles.markerBadge}>
                <Icon name="location-on" size={28} color="#EF4444" />
              </View>
              <View style={styles.markerPinPulse} />
            </View>
          </Marker>
        </MapView>

        <View style={styles.mapCredit} pointerEvents="none">
          <Text style={styles.mapCreditText}>Tiles © Esri</Text>
        </View>

        {/* Instruction badge (hidden while results are open) */}
        {!showDropdown && (
          <View style={styles.instructionBadge} pointerEvents="none">
            <Icon name="touch-app" size={16} color="#475569" />
            <Text style={styles.instructionText}>
              Tap anywhere to update marker location
            </Text>
          </View>
        )}

        {/* Search results dropdown */}
        {showDropdown && (
          <View style={styles.resultsCard}>
            {results.map((item, index) => {
              const parts = item.display_name.split(",");
              const primary = parts[0]?.trim();
              const secondary = parts.slice(1).join(",").trim();
              return (
                <TouchableOpacity
                  key={`${item.place_id}-${index}`}
                  style={[
                    styles.resultRow,
                    index === results.length - 1 && styles.resultRowLast,
                  ]}
                  onPress={() => handleSelectResult(item)}
                  activeOpacity={0.7}
                >
                  <Icon name="place" size={20} color={PRIMARY_COLOR} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultPrimary} numberOfLines={1}>
                      {primary}
                    </Text>
                    {!!secondary && (
                      <Text style={styles.resultSecondary} numberOfLines={2}>
                        {secondary}
                      </Text>
                    )}
                  </View>
                </TouchableOpacity>
              );
            })}

            {noResults && (
              <View style={styles.noResultsRow}>
                <Icon name="search-off" size={20} color="#94A3B8" />
                <Text style={styles.noResultsText}>
                  No places found in Pakistan. Try a different name.
                </Text>
              </View>
            )}
          </View>
        )}
      </View>

      {/* Bottom Card */}
      <View style={styles.bottomCard}>
        <View style={styles.coordsRow}>
          <View style={styles.coordChip}>
            <Text style={styles.coordLabel}>LAT</Text>
            <Text style={styles.coordValue}>{marker.latitude.toFixed(4)}</Text>
          </View>
          <View style={styles.coordChip}>
            <Text style={styles.coordLabel}>LNG</Text>
            <Text style={styles.coordValue}>{marker.longitude.toFixed(4)}</Text>
          </View>
        </View>

        <TouchableOpacity
          style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
          onPress={handleSubmit}
          activeOpacity={0.85}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Icon name="check-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.confirmBtnText}>Confirm Location</Text>
            </>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
};

export default MapScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  // Header Card
  headerCard: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    zIndex: 10,
    elevation: 3,
  },
  headerTextRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#EEF2FF",
    borderWidth: 1,
    borderColor: "#C7D2FE",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },

  // Search bar
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    paddingHorizontal: 12,
    height: 46,
    marginTop: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    paddingVertical: 0,
  },

  // Results dropdown
  resultsCard: {
    position: "absolute",
    top: 8,
    left: 16,
    right: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 8,
    overflow: "hidden",
    zIndex: 20,
  },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  resultRowLast: {
    borderBottomWidth: 0,
  },
  resultPrimary: {
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
  },
  resultSecondary: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  noResultsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  noResultsText: {
    flex: 1,
    fontSize: 13,
    color: "#64748B",
  },

  // Map Canvas
  mapContainer: {
    flex: 1,
    position: "relative",
  },
  map: {
    flex: 1,
  },
  mapCredit: {
    position: "absolute",
    right: 6,
    bottom: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(255,255,255,0.8)",
  },
  mapCreditText: {
    fontSize: 10,
    color: "#475569",
  },
  customMarkerContainer: {
    alignItems: "center",
    justifyContent: "center",
  },
  markerBadge: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  markerPinPulse: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#EF4444",
    marginTop: 2,
  },

  // Instruction Badge
  instructionBadge: {
    position: "absolute",
    top: 14,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.92)",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  instructionText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
  },

  // Bottom Card & Action Button
  bottomCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 20 : 16,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 8,
  },
  coordsRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14,
  },
  coordChip: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  coordLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: "#64748B",
  },
  coordValue: {
    fontSize: 13,
    fontWeight: "700",
    color: PRIMARY_COLOR,
  },
  confirmBtn: {
    backgroundColor: PRIMARY_COLOR,
    borderRadius: 12,
    height: 50,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: PRIMARY_COLOR,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  confirmBtnDisabled: {
    opacity: 0.7,
  },
  confirmBtnText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
});



























































// import React, { useState, useRef, useEffect, useCallback } from "react";
// import {
//   View,
//   StyleSheet,
//   SafeAreaView,
//   Text,
//   Alert,
//   ActivityIndicator,
//   TouchableOpacity,
//   TextInput,
//   Keyboard,
//   StatusBar,
//   Platform,
// } from "react-native";
// import MapView, { Marker, UrlTile } from "react-native-maps";
// import AsyncStorage from "@react-native-async-storage/async-storage";
// import Icon from "react-native-vector-icons/MaterialIcons";
// import { BASE_URL } from "../../config/api";
// import colors from "../utils/colors";

// const PRIMARY_COLOR = colors?.primary || "#4F46E5";

// // Pakistan bounding box (approx.)
// const PK_BOUNDS = {
//   minLat: 23.6,
//   maxLat: 37.1,
//   minLng: 60.8,
//   maxLng: 77.9,
// };

// const isInPakistan = (lat, lng) =>
//   lat >= PK_BOUNDS.minLat &&
//   lat <= PK_BOUNDS.maxLat &&
//   lng >= PK_BOUNDS.minLng &&
//   lng <= PK_BOUNDS.maxLng;

// const MapScreen = ({ navigation, route }) => {
//   const mapRef = useRef(null);
//   const searchRequestId = useRef(0);
//   const debounceRef = useRef(null);

//   const [region] = useState({
//     latitude: 33.6844,
//     longitude: 73.0479,
//     latitudeDelta: 0.05,
//     longitudeDelta: 0.05,
//   });

//   const [marker, setMarker] = useState({
//     latitude: 33.6844,
//     longitude: 73.0479,
//   });

//   const [loading, setLoading] = useState(false);

//   // Search state
//   const [query, setQuery] = useState("");
//   const [results, setResults] = useState([]);
//   const [searching, setSearching] = useState(false);
//   const [noResults, setNoResults] = useState(false);

//   // ---------- Search (Pakistan only) ----------
//   const searchPlaces = useCallback(async (text) => {
//     const requestId = ++searchRequestId.current;

//     try {
//       setSearching(true);
//       setNoResults(false);

//       const url =
//         `https://nominatim.openstreetmap.org/search?format=json` +
//         `&q=${encodeURIComponent(text)}` +
//         `&countrycodes=pk` +
//         `&viewbox=${PK_BOUNDS.minLng},${PK_BOUNDS.maxLat},${PK_BOUNDS.maxLng},${PK_BOUNDS.minLat}` +
//         `&bounded=1` +
//         `&addressdetails=1` +
//         `&accept-language=en` +
//         `&limit=6`;

//       const response = await fetch(url, {
//         headers: {
//           Accept: "application/json",
//           "User-Agent": "TutorApp/1.0 (location-picker)",
//         },
//       });

//       const data = await response.json();

//       // Ignore stale responses
//       if (requestId !== searchRequestId.current) return;

//       // Extra safety: keep only results inside Pakistan
//       const filtered = (Array.isArray(data) ? data : []).filter((item) => {
//         const lat = parseFloat(item.lat);
//         const lng = parseFloat(item.lon);
//         const countryOk =
//           !item.address?.country_code ||
//           item.address.country_code.toLowerCase() === "pk";
//         return countryOk && isInPakistan(lat, lng);
//       });

//       setResults(filtered);
//       setNoResults(filtered.length === 0);
//     } catch (error) {
//       if (requestId !== searchRequestId.current) return;
//       console.log("Search error:", error);
//       setResults([]);
//       setNoResults(false);
//       Alert.alert("Search Error", "Could not search right now. Check your internet connection.");
//     } finally {
//       if (requestId === searchRequestId.current) {
//         setSearching(false);
//       }
//     }
//   }, []);

//   // Debounced search while typing
//   const handleQueryChange = (text) => {
//     setQuery(text);
//     setNoResults(false);

//     if (debounceRef.current) clearTimeout(debounceRef.current);

//     if (text.trim().length < 3) {
//       searchRequestId.current++; // cancel pending
//       setResults([]);
//       setSearching(false);
//       return;
//     }

//     debounceRef.current = setTimeout(() => {
//       searchPlaces(text.trim());
//     }, 700);
//   };

//   useEffect(() => {
//     return () => {
//       if (debounceRef.current) clearTimeout(debounceRef.current);
//     };
//   }, []);

//   const handleSubmitSearch = () => {
//     if (debounceRef.current) clearTimeout(debounceRef.current);
//     if (query.trim().length >= 2) {
//       searchPlaces(query.trim());
//     }
//   };

//   const clearSearch = () => {
//     if (debounceRef.current) clearTimeout(debounceRef.current);
//     searchRequestId.current++;
//     setQuery("");
//     setResults([]);
//     setNoResults(false);
//     setSearching(false);
//   };

//   const handleSelectResult = (item) => {
//     const latitude = parseFloat(item.lat);
//     const longitude = parseFloat(item.lon);

//     setMarker({ latitude, longitude });
//     setQuery(item.display_name.split(",").slice(0, 2).join(",").trim());
//     setResults([]);
//     setNoResults(false);
//     Keyboard.dismiss();

//     mapRef.current?.animateToRegion(
//       {
//         latitude,
//         longitude,
//         latitudeDelta: 0.02,
//         longitudeDelta: 0.02,
//       },
//       600
//     );
//   };

//   // ---------- Map press ----------
//   const handleMapPress = (event) => {
//     const { coordinate } = event.nativeEvent;

//     if (!isInPakistan(coordinate.latitude, coordinate.longitude)) {
//       Alert.alert("Outside Pakistan", "Please select a location within Pakistan.");
//       return;
//     }

//     Keyboard.dismiss();
//     setResults([]);
//     setNoResults(false);
//     setMarker(coordinate);
//   };

//   // ---------- Submit ----------
//   const handleSubmit = async () => {
//     try {
//       setLoading(true);

//       const userIdSafe = route?.params?.userId;

//       console.log("UserId:", userIdSafe);
//       console.log("Marker:", marker);

//       if (!isInPakistan(marker.latitude, marker.longitude)) {
//         Alert.alert("Outside Pakistan", "Please select a location within Pakistan.");
//         return;
//       }

//       await AsyncStorage.setItem("latitude", marker.latitude.toString());
//       await AsyncStorage.setItem("longitude", marker.longitude.toString());

//       console.log("Saved Lat/Lng:", marker.latitude, marker.longitude);

//       if (!userIdSafe) {
//         Alert.alert("Error", "UserId not received from signup");
//         return;
//       }

//       const response = await fetch(`${BASE_URL}/Auth/update-location`, {
//         method: "POST",
//         headers: {
//           "Content-Type": "application/json",
//         },
//         body: JSON.stringify({
//           userId: userIdSafe,
//           latitude: marker.latitude,
//           longitude: marker.longitude,
//         }),
//       });

//       const data = await response.json();

//       if (response.ok) {
//         Alert.alert(
//           "Success",
//           `Location saved successfully!\n\n${data.address || ""}`,
//           [
//             {
//               text: "OK",
//               onPress: () => navigation.replace("Login"),
//             },
//           ]
//         );
//       } else {
//         Alert.alert("Warning", data.message || "Saved locally but server failed");
//       }
//     } catch (error) {
//       console.log("ERROR:", error);
//       Alert.alert("Error", error.message);
//     } finally {
//       setLoading(false);
//     }
//   };

//   const showDropdown = results.length > 0 || noResults;

//   return (
//     <SafeAreaView style={styles.container}>
//       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

//       {/* Header + Search */}
//       <View style={styles.headerCard}>
//         <View style={styles.headerTextRow}>
//           <View style={styles.headerIconCircle}>
//             <Icon name="my-location" size={20} color={PRIMARY_COLOR} />
//           </View>
//           <View style={{ flex: 1 }}>
//             <Text style={styles.title}>Select Your Location</Text>
//             <Text style={styles.subtitle}>
//               Search or tap on the map to drop a pin (Pakistan only)
//             </Text>
//           </View>
//         </View>

//         <View style={styles.searchBar}>
//           <Icon name="search" size={20} color="#64748B" />
//           <TextInput
//             style={styles.searchInput}
//             placeholder="Search city, area or address in Pakistan"
//             placeholderTextColor="#94A3B8"
//             value={query}
//             onChangeText={handleQueryChange}
//             onSubmitEditing={handleSubmitSearch}
//             returnKeyType="search"
//             autoCorrect={false}
//             autoCapitalize="none"
//           />
//           {searching ? (
//             <ActivityIndicator size="small" color={PRIMARY_COLOR} />
//           ) : query.length > 0 ? (
//             <TouchableOpacity onPress={clearSearch} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
//               <Icon name="close" size={20} color="#64748B" />
//             </TouchableOpacity>
//           ) : null}
//         </View>
//       </View>

//       {/* Map */}
//       <View style={styles.mapContainer}>
//         <MapView
//           ref={mapRef}
//           style={styles.map}
//           initialRegion={region}
//           onPress={handleMapPress}
//           showsUserLocation={false}
//           mapType={Platform.OS === "android" ? "none" : "standard"}
//           minZoomLevel={4}
//           onPanDrag={Keyboard.dismiss}
//         >
//           <UrlTile
//             urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
//             maximumZ={19}
//             flipY={false}
//           />

//           <Marker coordinate={marker}>
//             <View style={styles.customMarkerContainer}>
//               <View style={styles.markerBadge}>
//                 <Icon name="location-on" size={28} color="#EF4444" />
//               </View>
//               <View style={styles.markerPinPulse} />
//             </View>
//           </Marker>
//         </MapView>

//         {/* Instruction badge (hidden while results are open) */}
//         {!showDropdown && (
//           <View style={styles.instructionBadge} pointerEvents="none">
//             <Icon name="touch-app" size={16} color="#475569" />
//             <Text style={styles.instructionText}>
//               Tap anywhere to update marker location
//             </Text>
//           </View>
//         )}

//         {/* Search results dropdown */}
//         {showDropdown && (
//           <View style={styles.resultsCard}>
//             {results.map((item, index) => {
//               const parts = item.display_name.split(",");
//               const primary = parts[0]?.trim();
//               const secondary = parts.slice(1).join(",").trim();
//               return (
//                 <TouchableOpacity
//                   key={`${item.place_id}-${index}`}
//                   style={[
//                     styles.resultRow,
//                     index === results.length - 1 && styles.resultRowLast,
//                   ]}
//                   onPress={() => handleSelectResult(item)}
//                   activeOpacity={0.7}
//                 >
//                   <Icon name="place" size={20} color={PRIMARY_COLOR} />
//                   <View style={{ flex: 1 }}>
//                     <Text style={styles.resultPrimary} numberOfLines={1}>
//                       {primary}
//                     </Text>
//                     {!!secondary && (
//                       <Text style={styles.resultSecondary} numberOfLines={2}>
//                         {secondary}
//                       </Text>
//                     )}
//                   </View>
//                 </TouchableOpacity>
//               );
//             })}

//             {noResults && (
//               <View style={styles.noResultsRow}>
//                 <Icon name="search-off" size={20} color="#94A3B8" />
//                 <Text style={styles.noResultsText}>
//                   No places found in Pakistan. Try a different name.
//                 </Text>
//               </View>
//             )}
//           </View>
//         )}
//       </View>

//       {/* Bottom Card */}
//       <View style={styles.bottomCard}>
//         <View style={styles.coordsRow}>
//           <View style={styles.coordChip}>
//             <Text style={styles.coordLabel}>LAT</Text>
//             <Text style={styles.coordValue}>{marker.latitude.toFixed(4)}</Text>
//           </View>
//           <View style={styles.coordChip}>
//             <Text style={styles.coordLabel}>LNG</Text>
//             <Text style={styles.coordValue}>{marker.longitude.toFixed(4)}</Text>
//           </View>
//         </View>

//         <TouchableOpacity
//           style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
//           onPress={handleSubmit}
//           activeOpacity={0.85}
//           disabled={loading}
//         >
//           {loading ? (
//             <ActivityIndicator size="small" color="#FFFFFF" />
//           ) : (
//             <>
//               <Icon name="check-circle-outline" size={20} color="#FFFFFF" />
//               <Text style={styles.confirmBtnText}>Confirm Location</Text>
//             </>
//           )}
//         </TouchableOpacity>
//       </View>
//     </SafeAreaView>
//   );
// };

// export default MapScreen;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     backgroundColor: "#F8FAFC",
//   },

//   // Header Card
//   headerCard: {
//     backgroundColor: "#FFFFFF",
//     paddingHorizontal: 20,
//     paddingTop: 14,
//     paddingBottom: 12,
//     borderBottomWidth: 1,
//     borderBottomColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.04,
//     shadowRadius: 6,
//     zIndex: 10,
//     elevation: 3,
//   },
//   headerTextRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 12,
//   },
//   headerIconCircle: {
//     width: 40,
//     height: 40,
//     borderRadius: 12,
//     backgroundColor: "#EEF2FF",
//     borderWidth: 1,
//     borderColor: "#C7D2FE",
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   title: {
//     fontSize: 18,
//     fontWeight: "700",
//     color: "#0F172A",
//     letterSpacing: -0.3,
//   },
//   subtitle: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 2,
//   },

//   // Search bar
//   searchBar: {
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "#F1F5F9",
//     borderRadius: 12,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     paddingHorizontal: 12,
//     height: 46,
//     marginTop: 12,
//     gap: 8,
//   },
//   searchInput: {
//     flex: 1,
//     fontSize: 14,
//     color: "#0F172A",
//     paddingVertical: 0,
//   },

//   // Results dropdown
//   resultsCard: {
//     position: "absolute",
//     top: 8,
//     left: 16,
//     right: 16,
//     backgroundColor: "#FFFFFF",
//     borderRadius: 14,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: 6 },
//     shadowOpacity: 0.12,
//     shadowRadius: 12,
//     elevation: 8,
//     overflow: "hidden",
//     zIndex: 20,
//   },
//   resultRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 10,
//     paddingHorizontal: 14,
//     paddingVertical: 12,
//     borderBottomWidth: 1,
//     borderBottomColor: "#F1F5F9",
//   },
//   resultRowLast: {
//     borderBottomWidth: 0,
//   },
//   resultPrimary: {
//     fontSize: 14,
//     fontWeight: "600",
//     color: "#0F172A",
//   },
//   resultSecondary: {
//     fontSize: 12,
//     color: "#64748B",
//     marginTop: 2,
//   },
//   noResultsRow: {
//     flexDirection: "row",
//     alignItems: "center",
//     gap: 10,
//     paddingHorizontal: 14,
//     paddingVertical: 14,
//   },
//   noResultsText: {
//     flex: 1,
//     fontSize: 13,
//     color: "#64748B",
//   },

//   // Map Canvas
//   mapContainer: {
//     flex: 1,
//     position: "relative",
//   },
//   map: {
//     flex: 1,
//   },
//   customMarkerContainer: {
//     alignItems: "center",
//     justifyContent: "center",
//   },
//   markerBadge: {
//     backgroundColor: "#FFFFFF",
//     borderRadius: 20,
//     padding: 4,
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 3 },
//     shadowOpacity: 0.2,
//     shadowRadius: 5,
//     elevation: 5,
//   },
//   markerPinPulse: {
//     width: 8,
//     height: 8,
//     borderRadius: 4,
//     backgroundColor: "#EF4444",
//     marginTop: 2,
//   },

//   // Instruction Badge
//   instructionBadge: {
//     position: "absolute",
//     top: 14,
//     alignSelf: "center",
//     flexDirection: "row",
//     alignItems: "center",
//     backgroundColor: "rgba(255, 255, 255, 0.92)",
//     paddingHorizontal: 14,
//     paddingVertical: 8,
//     borderRadius: 20,
//     gap: 6,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//     shadowColor: "#000",
//     shadowOffset: { width: 0, height: 2 },
//     shadowOpacity: 0.08,
//     shadowRadius: 4,
//     elevation: 3,
//   },
//   instructionText: {
//     fontSize: 12,
//     fontWeight: "600",
//     color: "#334155",
//   },

//   // Bottom Card & Action Button
//   bottomCard: {
//     backgroundColor: "#FFFFFF",
//     borderTopLeftRadius: 20,
//     borderTopRightRadius: 20,
//     paddingHorizontal: 20,
//     paddingTop: 16,
//     paddingBottom: Platform.OS === "ios" ? 20 : 16,
//     borderTopWidth: 1,
//     borderTopColor: "#E2E8F0",
//     shadowColor: "#0F172A",
//     shadowOffset: { width: 0, height: -4 },
//     shadowOpacity: 0.06,
//     shadowRadius: 10,
//     elevation: 8,
//   },
//   coordsRow: {
//     flexDirection: "row",
//     gap: 12,
//     marginBottom: 14,
//   },
//   coordChip: {
//     flex: 1,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "space-between",
//     backgroundColor: "#F8FAFC",
//     borderRadius: 10,
//     paddingHorizontal: 12,
//     paddingVertical: 8,
//     borderWidth: 1,
//     borderColor: "#E2E8F0",
//   },
//   coordLabel: {
//     fontSize: 11,
//     fontWeight: "700",
//     color: "#64748B",
//   },
//   coordValue: {
//     fontSize: 13,
//     fontWeight: "700",
//     color: PRIMARY_COLOR,
//   },
//   confirmBtn: {
//     backgroundColor: PRIMARY_COLOR,
//     borderRadius: 12,
//     height: 50,
//     flexDirection: "row",
//     alignItems: "center",
//     justifyContent: "center",
//     gap: 8,
//     shadowColor: PRIMARY_COLOR,
//     shadowOffset: { width: 0, height: 4 },
//     shadowOpacity: 0.25,
//     shadowRadius: 8,
//     elevation: 4,
//   },
//   confirmBtnDisabled: {
//     opacity: 0.7,
//   },
//   confirmBtnText: {
//     color: "#FFFFFF",
//     fontSize: 15,
//     fontWeight: "700",
//   },
// });
















































// // import React, { useState } from "react";
// // import {
// //   View,
// //   StyleSheet,
// //   SafeAreaView,
// //   Text,
// //   Alert,
// //   ActivityIndicator,
// //   TouchableOpacity,
// //   StatusBar,
// //   Platform,
// // } from "react-native";
// // import MapView, { Marker, UrlTile } from "react-native-maps";
// // import AsyncStorage from "@react-native-async-storage/async-storage";
// // import Icon from "react-native-vector-icons/MaterialIcons";
// // import { BASE_URL } from "../../config/api";
// // import colors from "../utils/colors";

// // const PRIMARY_COLOR = colors?.primary || "#4F46E5";

// // const MapScreen = ({ navigation, route }) => {
// //   const userId = route.params?.userId;

// //   const [region] = useState({
// //     latitude: 33.6844,
// //     longitude: 73.0479,
// //     latitudeDelta: 0.05,
// //     longitudeDelta: 0.05,
// //   });

// //   const [marker, setMarker] = useState({
// //     latitude: 33.6844,
// //     longitude: 73.0479,
// //   });

// //   const [loading, setLoading] = useState(false);

// //   const handleMapPress = (event) => {
// //     const { coordinate } = event.nativeEvent;
// //     setMarker(coordinate);
// //   };

// //   const handleSubmit = async () => {
// //     try {
// //       setLoading(true);

// //       const userIdSafe = route?.params?.userId;

// //       console.log("UserId:", userIdSafe);
// //       console.log("Marker:", marker);

// //       await AsyncStorage.setItem("latitude", marker.latitude.toString());
// //       await AsyncStorage.setItem("longitude", marker.longitude.toString());

// //       console.log("Saved Lat/Lng:", marker.latitude, marker.longitude);

// //       if (!userIdSafe) {
// //         Alert.alert("Error", "UserId not received from signup");
// //         return;
// //       }

// //       // API call (unchanged logic)
// //       const response = await fetch(`${BASE_URL}/Auth/update-location`, {
// //         method: "POST",
// //         headers: {
// //           "Content-Type": "application/json",
// //         },
// //         body: JSON.stringify({
// //           userId: userIdSafe,
// //           latitude: marker.latitude,
// //           longitude: marker.longitude,
// //         }),
// //       });

// //       const data = await response.json();

// //       if (response.ok) {
// //         Alert.alert(
// //           "Success",
// //           `Location saved successfully!\n\n${data.address || ""}`,
// //           [
// //             {
// //               text: "OK",
// //               onPress: () => navigation.replace("Login"),
// //             },
// //           ]
// //         );
// //       } else {
// //         Alert.alert("Warning", data.message || "Saved locally but server failed");
// //       }
// //     } catch (error) {
// //       console.log("ERROR:", error);
// //       Alert.alert("Error", error.message);
// //     } finally {
// //       setLoading(false);
// //     }
// //   };

// //   return (
// //     <SafeAreaView style={styles.container}>
// //       <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

// //       {/* Floating Header Surface */}
// //       <View style={styles.headerCard}>
// //         <View style={styles.headerTextRow}>
// //           <View style={styles.headerIconCircle}>
// //             <Icon name="my-location" size={20} color={PRIMARY_COLOR} />
// //           </View>
// //           <View>
// //             <Text style={styles.title}>Select Your Location</Text>
// //             <Text style={styles.subtitle}>
// //               Tap on the map to drop pin at your home or tutor center
// //             </Text>
// //           </View>
// //         </View>
// //       </View>

// //       {/* Full Area Interactive Map */}
// //       <View style={styles.mapContainer}>
// //         <MapView
// //           style={styles.map}
// //           initialRegion={region}
// //           onPress={handleMapPress}
// //           showsUserLocation={false}
// //         >
// //           <UrlTile
// //             urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
// //             maximumZ={19}
// //           />

// //           <Marker coordinate={marker}>
// //             <View style={styles.customMarkerContainer}>
// //               <View style={styles.markerBadge}>
// //                 <Icon name="location-on" size={28} color="#EF4444" />
// //               </View>
// //               <View style={styles.markerPinPulse} />
// //             </View>
// //           </Marker>
// //         </MapView>

// //         {/* Dynamic Instruction Badge */}
// //         <View style={styles.instructionBadge}>
// //           <Icon name="touch-app" size={16} color="#475569" />
// //           <Text style={styles.instructionText}>
// //             Tap anywhere to update marker location
// //           </Text>
// //         </View>
// //       </View>

// //       {/* Bottom Action Sheet Card */}
// //       <View style={styles.bottomCard}>
// //         {/* Selected Coordinates Chip Row */}
// //         <View style={styles.coordsRow}>
// //           <View style={styles.coordChip}>
// //             <Text style={styles.coordLabel}>LAT</Text>
// //             <Text style={styles.coordValue}>
// //               {marker.latitude.toFixed(4)}
// //             </Text>
// //           </View>
// //           <View style={styles.coordChip}>
// //             <Text style={styles.coordLabel}>LNG</Text>
// //             <Text style={styles.coordValue}>
// //               {marker.longitude.toFixed(4)}
// //             </Text>
// //           </View>
// //         </View>

// //         {/* Action Button */}
// //         <TouchableOpacity
// //           style={[styles.confirmBtn, loading && styles.confirmBtnDisabled]}
// //           onPress={handleSubmit}
// //           activeOpacity={0.85}
// //           disabled={loading}
// //         >
// //           {loading ? (
// //             <ActivityIndicator size="small" color="#FFFFFF" />
// //           ) : (
// //             <>
// //               <Icon name="check-circle-outline" size={20} color="#FFFFFF" />
// //               <Text style={styles.confirmBtnText}>Confirm Location</Text>
// //             </>
// //           )}
// //         </TouchableOpacity>
// //       </View>
// //     </SafeAreaView>
// //   );
// // };

// // export default MapScreen;

// // const styles = StyleSheet.create({
// //   container: {
// //     flex: 1,
// //     backgroundColor: "#F8FAFC",
// //   },

// //   // Header Card
// //   headerCard: {
// //     backgroundColor: "#FFFFFF",
// //     paddingHorizontal: 20,
// //     paddingVertical: 14,
// //     borderBottomWidth: 1,
// //     borderBottomColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: 2 },
// //     shadowOpacity: 0.04,
// //     shadowRadius: 6,
// //     zIndex: 10,
// //     elevation: 3,
// //   },
// //   headerTextRow: {
// //     flexDirection: "row",
// //     alignItems: "center",
// //     gap: 12,
// //   },
// //   headerIconCircle: {
// //     width: 40,
// //     height: 40,
// //     borderRadius: 12,
// //     backgroundColor: "#EEF2FF",
// //     borderWidth: 1,
// //     borderColor: "#C7D2FE",
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },
// //   title: {
// //     fontSize: 18,
// //     fontWeight: "700",
// //     color: "#0F172A",
// //     letterSpacing: -0.3,
// //   },
// //   subtitle: {
// //     fontSize: 12,
// //     color: "#64748B",
// //     marginTop: 2,
// //   },

// //   // Map Canvas
// //   mapContainer: {
// //     flex: 1,
// //     position: "relative",
// //   },
// //   map: {
// //     flex: 1,
// //   },
// //   customMarkerContainer: {
// //     alignItems: "center",
// //     justifyContent: "center",
// //   },
// //   markerBadge: {
// //     backgroundColor: "#FFFFFF",
// //     borderRadius: 20,
// //     padding: 4,
// //     shadowColor: "#000",
// //     shadowOffset: { width: 0, height: 3 },
// //     shadowOpacity: 0.2,
// //     shadowRadius: 5,
// //     elevation: 5,
// //   },
// //   markerPinPulse: {
// //     width: 8,
// //     height: 8,
// //     borderRadius: 4,
// //     backgroundColor: "#EF4444",
// //     marginTop: 2,
// //   },

// //   // Floating Instruction Badge
// //   instructionBadge: {
// //     position: "absolute",
// //     top: 14,
// //     alignSelf: "center",
// //     flexDirection: "row",
// //     alignItems: "center",
// //     backgroundColor: "rgba(255, 255, 255, 0.92)",
// //     paddingHorizontal: 14,
// //     paddingVertical: 8,
// //     borderRadius: 20,
// //     gap: 6,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //     shadowColor: "#000",
// //     shadowOffset: { width: 0, height: 2 },
// //     shadowOpacity: 0.08,
// //     shadowRadius: 4,
// //     elevation: 3,
// //   },
// //   instructionText: {
// //     fontSize: 12,
// //     fontWeight: "600",
// //     color: "#334155",
// //   },

// //   // Bottom Card & Action Button
// //   bottomCard: {
// //     backgroundColor: "#FFFFFF",
// //     borderTopLeftRadius: 20,
// //     borderTopRightRadius: 20,
// //     paddingHorizontal: 20,
// //     paddingTop: 16,
// //     paddingBottom: Platform.OS === "ios" ? 20 : 16,
// //     borderTopWidth: 1,
// //     borderTopColor: "#E2E8F0",
// //     shadowColor: "#0F172A",
// //     shadowOffset: { width: 0, height: -4 },
// //     shadowOpacity: 0.06,
// //     shadowRadius: 10,
// //     elevation: 8,
// //   },
// //   coordsRow: {
// //     flexDirection: "row",
// //     gap: 12,
// //     marginBottom: 14,
// //   },
// //   coordChip: {
// //     flex: 1,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "space-between",
// //     backgroundColor: "#F8FAFC",
// //     borderRadius: 10,
// //     paddingHorizontal: 12,
// //     paddingVertical: 8,
// //     borderWidth: 1,
// //     borderColor: "#E2E8F0",
// //   },
// //   coordLabel: {
// //     fontSize: 11,
// //     fontWeight: "700",
// //     color: "#64748B",
// //   },
// //   coordValue: {
// //     fontSize: 13,
// //     fontWeight: "700",
// //     color: PRIMARY_COLOR,
// //   },
// //   confirmBtn: {
// //     backgroundColor: PRIMARY_COLOR,
// //     borderRadius: 12,
// //     height: 50,
// //     flexDirection: "row",
// //     alignItems: "center",
// //     justifyContent: "center",
// //     gap: 8,
// //     shadowColor: PRIMARY_COLOR,
// //     shadowOffset: { width: 0, height: 4 },
// //     shadowOpacity: 0.25,
// //     shadowRadius: 8,
// //     elevation: 4,
// //   },
// //   confirmBtnDisabled: {
// //     opacity: 0.7,
// //   },
// //   confirmBtnText: {
// //     color: "#FFFFFF",
// //     fontSize: 15,
// //     fontWeight: "700",
// //   },
// // });
