import AsyncStorage from "@react-native-async-storage/async-storage";
import * as signalR from "@microsoft/signalr";
import { BASE_URL, apiFetch } from "../config/api";

// ===========================================================================
// Chat service - React Native port of the group member's chat_service.dart
//
// Endpoints (backend: Controllers/ChatController.cs, Hubs/ChatHub.cs):
//   GET  /api/Chat/conversations          -> { conversations: [...] }
//   GET  /api/Chat/messages/{otherUserId} -> { messages: [...] } (marks read)
//   POST /api/Chat/messages               -> ChatMessageDto (broadcasts NewMessage)
//   GET  /api/Chat/unread-count           -> { count }
//   Hub  /hubs/chat                       -> JoinConversation / LeaveConversation
// ===========================================================================

// ---------------------------------------------------------------------------
// Small parsers. ASP.NET Core serializes camelCase, but the payloads are also
// accepted in PascalCase (same tolerance as the Dart implementation).
// ---------------------------------------------------------------------------
const toInt = (value) => {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.trunc(num) : null;
};

const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const toIntList = (value) =>
  Array.isArray(value) ? value.map(toInt).filter((n) => n !== null) : [];

const toStrList = (value) =>
  Array.isArray(value)
    ? value.map((x) => (x === null || x === undefined ? "" : String(x))).filter((x) => x.length > 0)
    : [];

export function normalizeConversation(json = {}) {
  return {
    otherUserId: toInt(json.otherUserId ?? json.OtherUserId) ?? 0,
    otherName: String(json.otherName ?? json.OtherName ?? "User"),
    otherRole: String(json.otherRole ?? json.OtherRole ?? ""),
    lastMessage: json.lastMessage ?? json.LastMessage ?? null,
    lastMessageAt: toDate(json.lastMessageAt ?? json.LastMessageAt),
    unreadCount: toInt(json.unreadCount ?? json.UnreadCount) ?? 0,
    requestIds: toIntList(json.requestIds ?? json.RequestIds),
    subjects: toStrList(json.subjects ?? json.Subjects),
  };
}

export function normalizeMessage(json = {}) {
  return {
    messageId: toInt(json.messageId ?? json.MessageId) ?? 0,
    senderUserId: toInt(json.senderUserId ?? json.SenderUserId) ?? 0,
    receiverUserId: toInt(json.receiverUserId ?? json.ReceiverUserId) ?? 0,
    relatedRequestId: toInt(json.relatedRequestId ?? json.RelatedRequestId),
    messageText: String(json.messageText ?? json.MessageText ?? ""),
    senderName: String(json.senderName ?? json.SenderName ?? "User"),
    sentAt: toDate(json.sentAt ?? json.SentAt) ?? new Date(),
    isRead: Boolean(json.isRead ?? json.IsRead),
  };
}

// ---------------------------------------------------------------------------
// Authenticated JSON request helper (same pattern as notificationApi.js).
// ---------------------------------------------------------------------------
const chatEndpoint = (path) => `${BASE_URL}/Chat${path}`;

async function chatFetch(path, options = {}) {
  const token = await AsyncStorage.getItem("token");
  if (!token) {
    throw new Error("Your login session has expired. Please sign in again.");
  }

  const response = await apiFetch(chatEndpoint(path), {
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
        `Chat request failed (${response.status}).`
    );
  }
  return body;
}

// ---------------------------------------------------------------------------
// REST API
// ---------------------------------------------------------------------------

/** Conversation list for the signed-in student or tutor. */
export async function getConversations() {
  const data = await chatFetch("/conversations");
  const rows = Array.isArray(data)
    ? data
    : (data && (data.conversations || data.Conversations)) || [];
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((row) => row && typeof row === "object")
    .map(normalizeConversation);
}

/**
 * Message history for one conversation (chronological order).
 * Opening a thread marks all incoming messages read on the server.
 */
export async function getMessages(otherUserId) {
  const data = await chatFetch(`/messages/${otherUserId}`);
  const rows = Array.isArray(data)
    ? data
    : (data && (data.messages || data.Messages)) || [];
  if (!Array.isArray(rows)) return [];
  const messages = rows
    .filter((row) => row && typeof row === "object")
    .map(normalizeMessage);
  messages.sort(
    (a, b) => a.sentAt.getTime() - b.sentAt.getTime() || a.messageId - b.messageId
  );
  return messages;
}

/** Persist a text message; returns the saved message (also broadcast via SignalR). */
export async function sendMessage(otherUserId, text, relatedRequestId = null) {
  const data = await chatFetch("/messages", {
    method: "POST",
    body: JSON.stringify({
      otherUserId,
      messageText: text,
      relatedRequestId: relatedRequestId ?? null,
    }),
  });
  if (!data || typeof data !== "object") {
    throw new Error("Invalid message response.");
  }
  return normalizeMessage(data);
}

/** Total unread messages for the signed-in user (dashboard badge). */
export async function getUnreadCount() {
  const data = await chatFetch("/unread-count");
  const value =
    data && typeof data === "object" ? (data.count ?? data.Count) : data;
  return toInt(value) ?? 0;
}

/** Current signed-in user id (stored at login, see LoginScreen.js). */
export async function getMyUserId() {
  const raw = await AsyncStorage.getItem("userId");
  return toInt(raw);
}

// ---------------------------------------------------------------------------
// SignalR realtime (equivalent of ChatService.connect in chat_service.dart)
// BASE_URL ends with "/api"; the hub lives on the same origin at /hubs/chat.
// ---------------------------------------------------------------------------
export const CHAT_HUB_URL = `${BASE_URL.replace(/\/api\/?$/, "")}/hubs/chat`;

export async function connectChatHub(otherUserId, handlers = {}) {
  const { onNewMessage, onMessagesRead } = handlers;
  let connection = null;
  try {
    const token = await AsyncStorage.getItem("token");
    if (!token) return null;

    connection = new signalR.HubConnectionBuilder()
          connection = new signalR.HubConnectionBuilder()
      .withUrl(CHAT_HUB_URL, {
        accessTokenFactory: async () => token,
        transport: signalR.HttpTransportType.WebSockets,
        // *** React Native fix (do not remove) ***
        // RN's built-in URL class exposes `pathname` as a GETTER-ONLY
        // property. SignalR's negotiate step runs
        //   negotiateUrl.pathname += "/negotiate"
        // which throws: "TypeError: Cannot assign to property 'pathname'
        // which has only a getter" and the hub fails to start.
        // Skipping negotiation connects the WebSocket directly - the
        // transport still sends the JWT (Authorization header on RN,
        // access_token query as fallback) - and matches the WebSockets-only
        // transport the Flutter app uses. If the socket is unreachable,
        // connectChatHub returns null and REST polling keeps chat working.
        skipNegotiation: true,
      })
      .withAutomaticReconnect()
      .build();

    connection.on("NewMessage", (payload) => {
      if (payload && typeof payload === "object" && onNewMessage) {
        onNewMessage(normalizeMessage(payload));
      }
    });

    connection.on("MessagesRead", (payload) => {
      if (onMessagesRead) onMessagesRead(payload);
    });

    await connection.start();
    await connection.invoke("JoinConversation", otherUserId);
    return connection;
  } catch (error) {
    // REST polling continues if SignalR is not reachable (same fallback as Flutter).
    console.log("[chat] SignalR unavailable, using REST polling:", error?.message);
    try {
      if (connection) await connection.stop();
    } catch (e) {
      /* ignore */
    }
    return null;
  }
}

export async function disconnectChatHub(connection, otherUserId) {
  if (!connection) return;
  try {
    await connection.invoke("LeaveConversation", otherUserId);
  } catch (e) {
    /* ignore */
  }
  try {
    await connection.stop();
  } catch (e) {
    /* ignore */
  }
}
