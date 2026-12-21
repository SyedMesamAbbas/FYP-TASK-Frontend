import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import Icon from "react-native-vector-icons/MaterialIcons";
import { getConversations } from "../../services/chatService";
import ChatStateView from "./ChatStateView";

// ===========================================================================
// ChatListScreen - React Native port of ChatListScreen from the group
// member's ChatScreens.dart. Shared by the Student and Tutor dashboards.
//
// Register in BOTH src/navigation/StudentStack.js and TutorStack.js:
//   import ChatListScreen from "../screens/Chat/ChatListScreen";
//   <Stack.Screen name="ChatList" component={ChatListScreen} />
// ===========================================================================

const TEAL = "#168E80";
const INK = "#1F2937";
const BG = "#F5F8F8";
const MUTED = "#607D8B";

const pad = (n) => String(n).padStart(2, "0");

// Same rule as the Dart code: time for today, otherwise d/M/yyyy.
const formatWhen = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
};

export default function ChatListScreen() {
  const navigation = useNavigation();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const mountedRef = useRef(true);

  const load = useCallback(async ({ silent = false } = {}) => {
    try {
      const rows = await getConversations();
      if (!mountedRef.current) return;
      setItems(rows);
      setError(null);
    } catch (e) {
      if (!mountedRef.current) return;
      setError(e.message || String(e));
    } finally {
      if (mountedRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    load();
    // Silent poll so the list stays fresh while the screen is open (12s).
    const timer = setInterval(() => load({ silent: true }), 12000);
    return () => {
      mountedRef.current = false;
      clearInterval(timer);
    };
  }, [load]);

  // Refresh when returning from a thread (same as awaiting Navigator.push).
  useFocusEffect(
    useCallback(() => {
      load({ silent: true });
    }, [load])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    load();
  }, [load]);

  const openThread = async (item) => {
    // Dates are passed as ISO strings to keep route params serializable.
    navigation.navigate("ChatThread", {
      conversation: {
        ...item,
        lastMessageAt: item.lastMessageAt ? item.lastMessageAt.toISOString() : null,
      },
    });
  };

  const renderItem = ({ item }) => {
    const trimmed = (item.otherName || "").trim();
    const initial = trimmed.length > 0 ? trimmed[0].toUpperCase() : "?";
    const subtitle = item.subjects.length > 0 ? item.subjects.join(" · ") : item.otherRole;
    const preview =
      item.lastMessage && String(item.lastMessage).length > 0
        ? String(item.lastMessage)
        : "Start a conversation about classes, timing, or topics.";
    const unread = item.unreadCount > 0;

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.75}
        onPress={() => openThread(item)}
        accessibilityRole="button"
        accessibilityLabel={`Chat with ${item.otherName}`}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.name} numberOfLines={1} ellipsizeMode="tail">
              {item.otherName}
            </Text>
            <Text style={styles.time}>{formatWhen(item.lastMessageAt)}</Text>
          </View>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1} ellipsizeMode="tail">
              {subtitle}
            </Text>
          ) : null}
          <Text
            style={[styles.preview, unread && styles.previewUnread]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {preview}
          </Text>
        </View>
        {unread ? (
          <View style={styles.unreadPill}>
            <Text style={styles.unreadText}>
              {item.unreadCount > 99 ? "99+" : item.unreadCount}
            </Text>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const body = () => {
    if (loading) {
      return (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={TEAL} />
        </View>
      );
    }
    if (error && items.length === 0) {
      return (
        <ChatStateView
          icon="cloud-off"
          title="Could not load chats"
          message={error}
          onAction={() => {
            setLoading(true);
            load();
          }}
        />
      );
    }
    if (items.length === 0) {
      return (
        <ChatStateView
          icon="forum"
          title="No eligible chats yet"
          message="Once you have an accepted or previous class booking, you can message your student or tutor here."
          onAction={null}
        />
      );
    }
    return (
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.otherUserId)}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[TEAL]} tintColor={TEAL} />
        }
      />
    );
  };

  return (
    <View style={styles.screen}>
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
        <Text style={styles.headerTitle}>Chats</Text>
        <TouchableOpacity
          style={styles.headerIcon}
          onPress={() => {
            setLoading(items.length === 0);
            load();
          }}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityRole="button"
          accessibilityLabel="Refresh"
        >
          <Icon name="refresh" size={22} color={INK} />
        </TouchableOpacity>
      </View>
      {body()}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: BG },
  header: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 10,
    elevation: 2,
    shadowColor: "#000",
    shadowOpacity: 0.06,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  headerIcon: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    color: INK,
    fontSize: 18,
    fontWeight: "800",
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  listContent: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 24 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginBottom: 9,
    elevation: 1,
    shadowColor: "#000",
    shadowOpacity: 0.04,
    shadowRadius: 3,
    shadowOffset: { width: 0, height: 1 },
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: "#E2F3EF",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { color: TEAL, fontWeight: "800", fontSize: 18 },
  cardBody: { flex: 1, marginLeft: 12 },
  cardTopRow: { flexDirection: "row", alignItems: "center" },
  name: { flex: 1, color: INK, fontWeight: "800", fontSize: 15 },
  time: { marginLeft: 8, color: MUTED, fontSize: 11 },
  subtitle: { marginTop: 5, color: TEAL, fontWeight: "600", fontSize: 11 },
  preview: { marginTop: 4, color: MUTED, fontSize: 13, fontWeight: "400" },
  previewUnread: { color: INK, fontWeight: "700" },
  unreadPill: {
    marginLeft: 8,
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    backgroundColor: TEAL,
    alignItems: "center",
    justifyContent: "center",
  },
  unreadText: { color: "#FFFFFF", fontSize: 10, fontWeight: "800" },
});
