import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import { getFileLink } from "../services/fileLinks";

// An uploaded image that only some users may see (e.g. a payment proof).
const ProtectedImage = ({ path, style, resizeMode = "contain" }) => {
  const [state, setState] = useState({ uri: null, error: null });

  useEffect(() => {
    let active = true;
    setState({ uri: null, error: null });
    if (path) {
      getFileLink(path)
        .then((uri) => active && setState({ uri, error: null }))
        .catch((e) => active && setState({
          uri: null,
          error: e?.response?.data?.message || "Unable to load the image.",
        }));
    }
    return () => {
      active = false;
    };
  }, [path]);

  if (state.uri) {
    return (
      <Image
        source={{ uri: state.uri }}
        style={style}
        resizeMode={resizeMode}
        onError={() => setState({ uri: null, error: "Unable to load the image." })}
      />
    );
  }
  return (
    <View style={[style, { alignItems: "center", justifyContent: "center" }]}>
      {state.error
        ? <Text style={{ color: "#fff", textAlign: "center" }}>{state.error}</Text>
        : <ActivityIndicator color="#fff" />}
    </View>
  );
};

export default ProtectedImage;
