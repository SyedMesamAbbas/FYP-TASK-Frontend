import React, { useCallback, useState } from "react";
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, SafeAreaView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { api, useLoad } from "../Attendance/api";
import { styles as ui } from "../Attendance/ui";
import { localDateTime } from "../utils/complaintFormat";
import colors from "../utils/colors";

const REFRESH_MS = 5000;

export default function ParentChatThread({ navigation, route }) {
  const { otherUserId } = route.params;
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const state = useLoad(() => api(`ParentChat/messages/${otherUserId}`), [otherUserId]);
  const { reload } = state;

  // New messages are fetched only while this screen is open.
  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(reload, REFRESH_MS);
      return () => clearInterval(timer);
    }, [reload]),
  );

  const send = async () => {
    const messageText = text.trim();
    if (!messageText || sending) return;
    setSending(true);
    try {
      await api("ParentChat/messages", "POST", { otherUserId, messageText });
      setText("");
      await reload();
    } catch (e) {
      Alert.alert("Not sent", e.message);
    } finally {
      setSending(false);
    }
  };

  const renderItem = ({ item }) => (
    <View style={[local.bubble, item.isMine ? local.mine : local.theirs]}>
      <Text style={[local.text, item.isMine && local.mineText]}>{item.messageText}</Text>
      <Text style={[local.time, item.isMine && local.mineText]}>{localDateTime(item.sentAt)}</Text>
    </View>
  );

  return (
    <SafeAreaView style={ui.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.white} />
      <View style={ui.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={ui.back}
          accessibilityLabel="Back">
          <Icon name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={ui.headerTitle} numberOfLines={1}>{state.data?.otherName || "Messages"}</Text>
        <View style={ui.back} />
      </View>
      <KeyboardAvoidingView style={ui.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}>
        {state.error ? <Text style={[ui.error, local.notice]}>{state.error}</Text> : null}
        {!state.data ? (
          <View style={ui.flex}>
            {state.loading ? <ActivityIndicator size="large" color={colors.primary} /> : null}
          </View>
        ) : (
          <FlatList
            inverted={state.data.messages.length > 0}
            data={[...state.data.messages].reverse()}
            keyExtractor={item => String(item.messageId)}
            renderItem={renderItem}
            contentContainerStyle={local.list}
            ListEmptyComponent={<Text style={ui.empty}>Write the first message.</Text>}
          />
        )}
        <View style={local.bar}>
          <TextInput style={local.input} value={text} onChangeText={setText} multiline
            maxLength={1000} placeholder="Write a message"
            placeholderTextColor={colors.placeholder} />
          <TouchableOpacity onPress={send} disabled={!text.trim() || sending}
            accessibilityLabel="Send" style={(!text.trim() || sending) && ui.disabled}>
            <Icon name="send" size={26} color={colors.primary} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const local = StyleSheet.create({
  list: { padding: 14 },
  notice: { padding: 14 },
  bubble: { maxWidth: "80%", borderRadius: 14, padding: 10, marginBottom: 8 },
  mine: { alignSelf: "flex-end", backgroundColor: colors.primary },
  theirs: { alignSelf: "flex-start", backgroundColor: colors.white },
  text: { fontSize: 15, color: colors.text },
  mineText: { color: colors.white },
  time: { fontSize: 11, color: colors.muted, marginTop: 4 },
  bar: {
    flexDirection: "row", alignItems: "center", gap: 10, padding: 10,
    backgroundColor: colors.white, borderTopWidth: 1, borderTopColor: colors.border,
  },
  input: {
    flex: 1, maxHeight: 110, borderWidth: 1, borderColor: colors.border, borderRadius: 18,
    paddingHorizontal: 14, paddingVertical: 8, color: colors.text,
  },
});
