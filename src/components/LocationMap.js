import React, { useEffect, useRef } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import MapView, { Marker, UrlTile } from "react-native-maps";
import colors from "../screens/utils/colors";

const TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}";
const PAKISTAN = { minLat: 23.6, maxLat: 37.1, minLng: 60.8, maxLng: 77.9 };
const START = { latitude: 33.6844, longitude: 73.0479 };

export const isInPakistan = (lat, lng) =>
  lat >= PAKISTAN.minLat && lat <= PAKISTAN.maxLat && lng >= PAKISTAN.minLng && lng <= PAKISTAN.maxLng;

// A saved location as numbers, or null when there is none.
export const toPoint = (latitude, longitude) => {
  const point = { latitude: Number(latitude), longitude: Number(longitude) };
  return latitude === null || latitude === "" || longitude === null || longitude === "" ||
    !Number.isFinite(point.latitude) || !Number.isFinite(point.longitude) ||
    (point.latitude === 0 && point.longitude === 0)
    ? null
    : point;
};

const Map = ({ point, onPress, height, still }) => {
  const map = useRef(null);
  const center = point || START;
  // A profile can load after the map is drawn.
  useEffect(() => {
    if (point) {
      map.current?.animateToRegion?.({ ...point, latitudeDelta: 0.02, longitudeDelta: 0.02 }, 300);
    }
  }, [point?.latitude, point?.longitude]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={[styles.box, { height }]}>
      <MapView
        ref={map}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...center, latitudeDelta: 0.02, longitudeDelta: 0.02 }}
        onPress={onPress}
        scrollEnabled={!still}
        zoomEnabled={!still}
        rotateEnabled={false}
        pitchEnabled={false}
        toolbarEnabled={false}
        mapType={Platform.OS === "android" ? "none" : "standard"}
        minZoomLevel={4}
        maxZoomLevel={17}>
        <UrlTile urlTemplate={TILES} maximumZ={19} flipY={false} />
        {point ? <Marker coordinate={point} pinColor="red" /> : null}
      </MapView>
      <Text style={styles.credit}>Tiles © Esri</Text>
    </View>
  );
};

// Shows a saved location with a red pin.
export const LocationView = ({ latitude, longitude, height = 170 }) => {
  const point = toPoint(latitude, longitude);
  return point ? <Map point={point} height={height} /> : <Text style={styles.none}>Location not set.</Text>;
};

// Tap anywhere to move the red pin.
export const LocationPicker = ({ latitude, longitude, onChange, height = 240 }) => {
  const press = (event) => {
    const { coordinate } = event.nativeEvent;
    if (!isInPakistan(coordinate.latitude, coordinate.longitude)) {
      Alert.alert("Outside Pakistan", "Please select a location within Pakistan.");
      return;
    }
    onChange(coordinate);
  };
  return (
    <View>
      <Text style={styles.hint}>Tap the map to place your location pin.</Text>
      <Map point={toPoint(latitude, longitude)} onPress={press} height={height} />
    </View>
  );
};

const styles = StyleSheet.create({
  box: { borderRadius: 12, overflow: "hidden", marginVertical: 6, backgroundColor: colors.lightGray },
  credit: { position: "absolute", right: 6, bottom: 2, fontSize: 9, color: "#475569" },
  none: { color: colors.muted, marginVertical: 4 },
  hint: { color: colors.muted, fontSize: 13 },
});
