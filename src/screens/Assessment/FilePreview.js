// Shows a submitted PDF or image inside the app.
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Image, PanResponder, SafeAreaView, StatusBar, StyleSheet, Text, TouchableOpacity, View,
} from "react-native";
import Icon from "react-native-vector-icons/MaterialIcons";
import Pdf from "react-native-pdf";
import colors from "../utils/colors";
import { styles as ui } from "../Attendance/ui";
import { fetchPreview, isPdf, removePreview } from "./academicApi";

const MAX_ZOOM = 5;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const distance = ([a, b]) => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY);

const Control = ({ icon, label, onPress, disabled }) => (
  <TouchableOpacity style={[local.control, disabled && local.disabled]} onPress={onPress}
    disabled={disabled} accessibilityLabel={label}>
    <Icon name={icon} size={24} color={colors.primary} />
  </TouchableOpacity>
);

// Pinch to zoom, drag to move, or use the buttons.
const ZoomableImage = ({ uri, onError }) => {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const current = useRef(view);
  const size = useRef({ width: 0, height: 0 });
  const start = useRef(null);

  const move = (scale, x, y) => {
    const s = clamp(scale, 1, MAX_ZOOM);
    const limitX = (size.current.width * (s - 1)) / 2;
    const limitY = (size.current.height * (s - 1)) / 2;
    current.current = { scale: s, x: clamp(x, -limitX, limitX), y: clamp(y, -limitY, limitY) };
    setView(current.current);
  };

  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = null; },
    onPanResponderMove: (event, gesture) => {
      const touches = event.nativeEvent.touches;
      const fingers = touches.length >= 2 ? 2 : 1;
      // A finger was added or lifted: measure again from here.
      if (!start.current || start.current.fingers !== fingers) {
        start.current = {
          fingers, ...current.current, dx: gesture.dx, dy: gesture.dy,
          span: fingers === 2 ? distance(touches) : 0,
        };
        return;
      }
      const from = start.current;
      if (fingers === 2) move(from.scale * (distance(touches) / from.span), from.x, from.y);
      else move(from.scale, from.x + gesture.dx - from.dx, from.y + gesture.dy - from.dy);
    },
  })).current;

  const zoom = factor => move(current.current.scale * factor, current.current.x, current.current.y);

  return (
    <View style={local.flex}>
      <View style={local.canvas} onLayout={e => { size.current = e.nativeEvent.layout; }} {...pan.panHandlers}>
        <Image source={{ uri }} resizeMode="contain" onError={onError}
          style={[local.flex, { transform: [{ translateX: view.x }, { translateY: view.y }, { scale: view.scale }] }]} />
      </View>
      <View style={local.bar}>
        <Control icon="zoom-out" label="Zoom out" onPress={() => zoom(1 / 1.5)} disabled={view.scale <= 1} />
        <Control icon="fit-screen" label="Reset zoom" onPress={() => move(1, 0, 0)} />
        <Control icon="zoom-in" label="Zoom in" onPress={() => zoom(1.5)} disabled={view.scale >= MAX_ZOOM} />
      </View>
    </View>
  );
};

const PdfViewer = ({ uri, onError }) => {
  const pdf = useRef(null);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(0);

  return (
    <View style={local.flex}>
      <Pdf ref={pdf} source={{ uri }} style={local.pdf} minScale={1} maxScale={MAX_ZOOM} spacing={8}
        onLoadComplete={setPages} onPageChanged={setPage} onError={onError} />
      {pages > 0 ? (
        <View style={local.bar}>
          <Control icon="chevron-left" label="Previous page" disabled={page <= 1}
            onPress={() => pdf.current?.setPage(page - 1)} />
          <Text style={local.pageText}>Page {page} of {pages}</Text>
          <Control icon="chevron-right" label="Next page" disabled={page >= pages}
            onPress={() => pdf.current?.setPage(page + 1)} />
        </View>
      ) : null}
    </View>
  );
};

export default function FilePreview({ navigation, route }) {
  const { fileId, name } = route.params;
  const [uri, setUri] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let open = true;
    let target = null;
    fetchPreview(`academics/files/${fileId}`, name)
      .then(path => {
        if (!open) return removePreview(path);
        target = path;
        setUri(`file://${path}`);
      })
      .catch(e => open && setError(e.message));
    return () => {
      open = false;
      if (target) removePreview(target);
    };
  }, [fileId, name]);

  const unreadable = () => setError("This file could not be opened. It may be damaged; try downloading it.");
  const Viewer = isPdf(name) ? PdfViewer : ZoomableImage;

  return (
    <SafeAreaView style={ui.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <View style={ui.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={ui.back} accessibilityLabel="Back">
          <Icon name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={ui.headerTitle} numberOfLines={1}>{name}</Text>
        <View style={ui.back} />
      </View>
      {error ? <Text style={ui.error}>{error}</Text>
        : uri ? <Viewer uri={uri} onError={unreadable} />
          : <ActivityIndicator style={local.flex} size="large" color={colors.primary} />}
    </SafeAreaView>
  );
}

const local = StyleSheet.create({
  flex: { flex: 1 },
  canvas: { flex: 1, overflow: "hidden" },
  pdf: { flex: 1, width: "100%" },
  bar: { flexDirection: "row", justifyContent: "center", alignItems: "center", paddingVertical: 8, backgroundColor: colors.white },
  control: { paddingHorizontal: 24, paddingVertical: 6 },
  disabled: { opacity: 0.3 },
  pageText: { color: colors.text, fontWeight: "600" },
});
