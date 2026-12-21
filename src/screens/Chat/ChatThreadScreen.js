import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useNavigation, useRoute } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { Picker } from "@react-native-picker/picker";
import {
  connectChatHub,
  disconnectChatHub,
  getMessages,
  getMyUserId,
  sendMessage,
} from "../../services/chatService";
import ChatStateView from "./ChatStateView";

// ===========================================================================
// ChatThreadScreen - React Native port of ChatThreadScreen from the group
// member's ChatScreens.dart
//
// * Loads history (the API marks incoming messages read when opened).
// * SignalR (/hubs/chat) pushes NewMessage / MessagesRead in realtime.
// * 5-second REST polling recovers when the realtime transport is down.
// * Optional "related class" picker when the pair has several bookings.
//
// Register in BOTH src/navigation/StudentStack.js and TutorStack.js:
//   import ChatThreadScreen from "../screens/Chat/ChatThreadScreen";
//   <Stack.Screen name="ChatThread" component={ChatThreadScreen} />
// ===========================================================================

const TEAL = "#168E80";
const INK = "#1F2937";
const BG = "#F5F8F8";
const MUTED = "#607D8B";

const pad = (n) => String(n).padStart(2, "0");

// d/M/yyyy  HH:mm - same format as the Dart implementation.
const formatStamp = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return (
    `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}  ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}`
  );
};

const byTime = (a, b) =>
  a.sentAt.getTime() - b.sentAt.getTime() || a.messageId - b.messageId;

export default function ChatThreadScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const conversation = (route.params && route.params.conversation) || {};

  const otherUserId = conversation.otherUserId || 0;
  const otherName = conversation.otherName || "User";
  const otherRole = conversation.otherRole || "User";
  const subjects = Array.isArray(conversation.subjects) ? conversation.subjects : [];
  const requestIds = Array.isArray(conversation.requestIds) ? conversation.requestIds : [];

  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  // Auto-link the message when there is exactly one booking, otherwise let
  // the user choose (General conversation / Class #id) like the dropdown.
  const [relatedRequestId, setRelatedRequestId] = useState(
    requestIds.length === 1 ? requestIds[0] : null
  );

  const listRef = useRef(null);
  const hubRef = useRef(null);
  const myUserIdRef = useRef(null);
  const mountedRef = useRef(true);
  const noticeTimerRef = useRef(null);

  const showNotice = useCallback((message) => {
    if (!mountedRef.current) return;
    setNotice(message);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => {
      if (mountedRef.current) setNotice(null);
    }, 3500);
  }, []);

  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollToEnd({ animated });
    });
  }, []);

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!otherUserId) return;
      try {
        const rows = await getMessages(otherUserId);
        if (!mountedRef.current) return;
        setMessages(rows);
        setError(null);
        if (!silent) scrollToBottom(false);
      } catch (e) {
        if (!mountedRef.current) return;
        if (!silent) setError(e.message || String(e));
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    },
    [otherUserId, scrollToBottom]
  );

  // Initial load + 5s recovery polling (identical cadence to the Flutter app).
  useEffect(() => {
    mountedRef.current = true;
    load();
    const timer = setInterval(() => load({ silent: true }), 5000);
    return () => {
      mountedRef.current = false;
      clearInterval(timer);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [load]);

  // SignalR connection; falls back silently to REST polling when unreachable.
  useEffect(() => {
    if (!otherUserId) return undefined;
    let active = true;

    (async () => {
      myUserIdRef.current = await getMyUserId();
      const connection = await connectChatHub(otherUserId, {
        onNewMessage: (message) => {
          if (!mountedRef.current) return;
          setMessages((prev) => {
            if (prev.some((m) => m.messageId === message.messageId)) return prev;
            return [...prev, message].sort(byTime);
          });
          scrollToBottom();
          // Refreshing history also marks any inbound message read on the
          // server (and emits read receipts to the other participant).
          if (message.senderUserId !== myUserIdRef.current) {
            load({ silent: true });
          }
        },
        onMessagesRead: () => load({ silent: true }),
      });
      if (!active) {
        disconnectChatHub(connection, otherUserId);
        return;
      }
      hubRef.current = connection;
    })();

    return () => {
      active = false;
      const connection = hubRef.current;
      hubRef.current = null;
      disconnectChatHub(connection, otherUserId);
    };
  }, [otherUserId, load, scrollToBottom]);

  const send = async () => {
    const content = String(text || "").trim();
    if (!content || sending) return;
    setSending(true);
    try {
      const saved = await sendMessage(otherUserId, content, relatedRequestId);
      if (!mountedRef.current) return;
      setMessages((prev) => {
        if (prev.some((m) => m.messageId === saved.messageId)) return prev;
        return [...prev, saved].sort(byTime);
      });
      setText("");
      setError(null);
      scrollToBottom();
    } catch (e) {
      if (mountedRef.current) showNotice(e.message || String(e));
    } finally {
      if (mountedRef.current) setSending(false);
    }
  };

  const renderMessage = ({ item }) => {
    const mine = item.senderUserId === myUserIdRef.current;
    return (
      <View
        style={[
          styles.bubbleRow,
          { justifyContent: mine ? "flex-end" : "flex-start" },
        ]}
      >
        <View
          style={[
            styles.bubble,
            mine ? styles.bubbleMine : styles.bubbleTheirs,
          ]}
        >
          {!mine && item.senderName ? (
            <Text style={styles.senderName} numberOfLines={1}>
              {item.senderName}
            </Text>
          ) : null}
          <Text style={[styles.bubbleText, mine && styles.bubbleTextMine]}>
            {item.messageText}
          </Text>
          <Text style={[styles.stamp, mine && styles.stampMine]}>
            {formatStamp(item.sentAt)}
          </Text>
        </View>
      </View>
    );
  };

  const initial =
    otherName.trim().length > 0 ? otherName.trim()[0].toUpperCase() : "?";

  const body = () => {
    if (loading && messages.length === 0) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TEAL} />
        </View>
      );
    }
    if (messages.length === 0) {
      return (
        <ChatStateView
          icon="chat-bubble-outline"
          title="Start your conversation"
          message={`Ask about subjects, schedules, timings, or learning topics with ${otherName}.`}
          onAction={null}
        />
      );
    }
    return (
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => String(item.messageId)}
        renderItem={renderMessage}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollToBottom(false)}
      />
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={0}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.headerIcon}
          onPress={() => navigation.goBack()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Back"
        >
          <Icon name="arrow-back" size={24} color={INK} />
        </TouchableOpacity>
        <View style={styles.headerAvatar}>
          <Text style={styles.headerAvatarText}>{initial}</Text>
        </View>
        <View style={styles.headerTitles}>
          <Text style={styles.headerName} numberOfLines={1} ellipsizeMode="tail">
            {otherName}
          </Text>
          <Text style={styles.headerRole}>{otherRole}</Text>
        </View>
        <TouchableOpacity
          style={styles.headerIcon}
          onPress={() => load()}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Refresh"
        >
          <Icon name="refresh" size={22} color={INK} />
        </TouchableOpacity>
      </View>

      {/* CLASS TOPICS BANNER */}
      {subjects.length > 0 ? (
        <View style={styles.subjectsBanner}>
          <Icon name="library-books" size={16} color={TEAL} />
          <Text style={styles.subjectsText} numberOfLines={2}>
            {`Class topics: ${subjects.join(", ")}`}
          </Text>
        </View>
      ) : null}

      {/* RELATED-CLASS PICKER (only when several bookings exist) */}
      {requestIds.length > 1 ? (
        <View style={styles.pickerWrap}>
          <Text style={styles.pickerLabel}>Link new message to a class (optional)</Text>
          <View style={styles.pickerBox}>
            <Picker
              selectedValue={relatedRequestId}
              onValueChange={(value) => setRelatedRequestId(value)}
              style={styles.picker}
              dropdownIconColor={TEAL}
            >
              <Picker.Item label="General conversation" value={null} />
              {requestIds.map((id) => (
                <Picker.Item key={id} label={`Class / booking #${id}`} value={id} />
              ))}
            </Picker>
          </View>
        </View>
      ) : null}

      {/* MESSAGES */}
      <View style={styles.messagesArea}>{body()}</View>

      {/* LOAD ERROR LINE */}
      {error && !loading ? (
        <Text style={styles.errorLine} numberOfLines={2}>
          {error}
        </Text>
      ) : null}

      {/* TRANSIENT SEND ERROR (SnackBar equivalent) */}
      {notice ? (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      {/* COMPOSER */}
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={`Message your ${String(otherRole).toLowerCase()}…`}
          placeholderTextColor="#9AA9A6"
          multiline
          maxLength={2000}
          textCapitalization="sentences"
          editable={!sending}
        />
        <TouchableOpacity
          style={[styles.sendButton, sending && styles.sendButtonDisabled]}
          onPress={send}
          disabled={sending}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          {sending ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Icon name="send" size={20} color="#FFFFFF" />
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },

  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 6,
    paddingVertical: 8,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  headerIcon: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#E2F3EF",
    alignItems: "center",
    justifyContent: "center",
  },
  headerAvatarText: { color: TEAL, fontWeight: "700", fontSize: 14 },
  headerTitles: { flex: 1, marginLeft: 9, marginRight: 4 },
  headerName: { color: INK, fontSize: 15, fontWeight: "800" },
  headerRole: { color: MUTED, fontSize: 11 },

  subjectsBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#E7F4F1",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  subjectsText: {
    flex: 1,
    marginLeft: 7,
    color: TEAL,
    fontSize: 12,
    fontWeight: "600",
  },

  pickerWrap: { backgroundColor: "#E7F4F1", paddingHorizontal: 12, paddingBottom: 6 },
  pickerLabel: { color: TEAL, fontSize: 11, fontWeight: "600", marginTop: 4 },
  pickerBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 10,
    overflow: "hidden",
    marginTop: 4,
  },
  picker: { color: INK },

  messagesArea: { flex: 1 },
  listContent: { paddingHorizontal: 12, paddingTop: 12, paddingBottom: 16 },

  bubbleRow: { flexDirection: "row", marginVertical: 4 },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 16,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 5,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  bubbleMine: {
    backgroundColor: TEAL,
    borderTopRightRadius: 4,
    borderBottomLeftRadius: 16,
  },
  bubbleTheirs: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 4,
    borderBottomRightRadius: 16,
  },
  senderName: {
    marginBottom: 3,
    fontSize: 10,
    fontWeight: "800",
    color: TEAL,
  },
  bubbleText: { color: INK, fontSize: 14, lineHeight: 19 },
  bubbleTextMine: { color: "#FFFFFF" },
  stamp: { marginTop: 4, fontSize: 9, color: MUTED },
  stampMine: { color: "rgba(255,255,255,0.75)" },

  errorLine: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    color: "#DC2626",
    fontSize: 12,
    textAlign: "center",
  },
  noticeBar: {
    marginHorizontal: 12,
    marginBottom: 6,
    backgroundColor: "#FEE2E2",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  noticeText: { color: "#B91C1C", fontSize: 12, textAlign: "center" },

  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 8,
    paddingBottom: Platform.OS === "ios" ? 22 : 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    paddingHorizontal: 15,
    paddingVertical: 11,
    marginVertical: 0,
    fontSize: 14,
    color: INK,
    backgroundColor: BG,
    borderRadius: 22,
  },
  sendButton: {
    marginLeft: 8,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: TEAL,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: { opacity: 0.7 },
});
