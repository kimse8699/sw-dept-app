import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { useAuth } from "../context/AuthContext";
import api, { errorMessage } from "../services/api";

const NAVY = "#1B3080";
const POLL_MS = 2500;

const fmtTime = (iso) =>
  new Date(iso).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" });

export default function ChatRoomScreen({ navigation, route }) {
  const { room } = route.params;
  const { profile } = useAuth();
  const [rawMessages, setRawMessages] = useState([]);
  const [canWrite, setCanWrite] = useState(true);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState("");
  const listRef = useRef(null);
  const lastIdRef = useRef(0);
  const PRIMARY = room.color || NAVY;

  // 받은 메시지를 id 기준으로 합치기 (중복 제거)
  const merge = (incoming) => {
    if (!incoming.length) return;
    setRawMessages((prev) => {
      const seen = new Set(prev.map((m) => m.id));
      const next = [...prev, ...incoming.filter((m) => !seen.has(m.id))].sort((a, b) => a.id - b.id);
      lastIdRef.current = next.length ? next[next.length - 1].id : 0;
      return next;
    });
  };

  // 처음 불러오기 + 2.5초마다 새 메시지 확인
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await api.get(`/chat/${room.id}/messages`, {
          params: lastIdRef.current ? { after: lastIdRef.current } : {},
        });
        if (!alive) return;
        setCanWrite(res.data.canWrite);
        merge(res.data.messages);
      } catch {
      } finally {
        if (alive) setLoading(false);
      }
    };
    load();
    const timer = setInterval(load, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [room.id]);

  const messages = rawMessages.map((m) => ({
    ...m,
    isMe: m.userId === profile?.id,
    time: fmtTime(m.createdAt),
  }));

  const sendMessage = async () => {
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setSending(true);
    try {
      const res = await api.post(`/chat/${room.id}/messages`, { text: trimmed });
      merge([res.data]);
      setInput("");
    } catch (e) {
      Alert.alert("전송 실패", errorMessage(e, "메시지를 보내지 못했습니다."));
    } finally {
      setSending(false);
    }
  };

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  }, [rawMessages.length]);

  const renderItem = ({ item, index }) => {
    const showSender = !item.isMe && (index === 0 || messages[index - 1]?.sender !== item.sender);

    return (
      <View style={[styles.msgRow, item.isMe && styles.msgRowMe]}>
        {!item.isMe && (
          <View style={[styles.senderAvatar, { backgroundColor: PRIMARY + "25" }]}>
            {showSender && <Ionicons name={room.icon} size={14} color={PRIMARY} />}
          </View>
        )}
        <View style={styles.msgGroup}>
          {showSender && <Text style={styles.senderName}>{item.sender}</Text>}
          <View style={styles.bubbleRow}>
            {item.isMe && <Text style={styles.timeText}>{item.time}</Text>}
            <View style={[styles.bubble, item.isMe ? [styles.bubbleMe, { backgroundColor: NAVY }] : styles.bubbleOther]}>
              <Text style={[styles.bubbleText, item.isMe && { color: "white" }]}>{item.text}</Text>
            </View>
            {!item.isMe && <Text style={styles.timeText}>{item.time}</Text>}
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* 헤더 */}
      <View style={[styles.header, { borderBottomColor: PRIMARY + "20" }]}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <View style={[styles.roomIcon, { backgroundColor: PRIMARY + "20" }]}>
            <Ionicons name={room.icon} size={18} color={PRIMARY} />
          </View>
          <View>
            <Text style={styles.headerTitle} numberOfLines={1}>{room.name}</Text>
            {room.desc && <Text style={[styles.headerSub, { color: PRIMARY }]}>{room.desc}</Text>}
          </View>
        </View>
        <TouchableOpacity style={styles.menuBtn}>
          <Ionicons name="ellipsis-vertical" size={20} color="#1e293b" />
        </TouchableOpacity>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={90}
      >
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.msgList}
          renderItem={renderItem}
          ListEmptyComponent={
            loading ? (
              <View style={styles.emptyChat}>
                <ActivityIndicator color={PRIMARY} />
              </View>
            ) : (
            <View style={styles.emptyChat}>
              <View style={[styles.emptyChatIcon, { backgroundColor: PRIMARY + "15" }]}>
                <Ionicons name={room.icon} size={32} color={PRIMARY} />
              </View>
              <Text style={styles.emptyChatText}>{room.name}</Text>
              <Text style={styles.emptyChatSub}>첫 메시지를 보내보세요!</Text>
            </View>
            )
          }
        />

        {/* 입력창 */}
        {!canWrite ? (
          <View style={styles.readOnlyBar}>
            <Ionicons name="lock-closed-outline" size={14} color="#94a3b8" />
            <Text style={styles.readOnlyText}>공지방은 관리자만 글을 쓸 수 있습니다</Text>
          </View>
        ) : (
        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            placeholder="메시지 입력..."
            placeholderTextColor="#94a3b8"
            value={input}
            onChangeText={setInput}
            onSubmitEditing={sendMessage}
            returnKeyType="send"
            blurOnSubmit={false}
            maxLength={500}
          />
          <TouchableOpacity
            style={[styles.sendBtn, { backgroundColor: input.trim() ? NAVY : "#e2e8f0" }]}
            onPress={sendMessage}
          >
            <Ionicons name="send" size={18} color={input.trim() ? "white" : "#94a3b8"} />
          </TouchableOpacity>
        </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: Platform.OS === "android" ? 20 : 10,
    paddingBottom: 12,
    backgroundColor: "white",
    borderBottomWidth: 1,
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerCenter: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  roomIcon: {
    width: 36, height: 36, borderRadius: 12,
    justifyContent: "center", alignItems: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#1e293b" },
  headerSub: { fontSize: 11, fontWeight: "600", marginTop: 1 },
  menuBtn: { width: 40, height: 40, justifyContent: "center", alignItems: "flex-end" },

  msgList: { padding: 16, gap: 10 },

  emptyChat: { alignItems: "center", paddingTop: 80, gap: 10 },
  emptyChatIcon: { width: 72, height: 72, borderRadius: 24, justifyContent: "center", alignItems: "center" },
  emptyChatText: { fontSize: 16, fontWeight: "800", color: "#1e293b" },
  emptyChatSub: { fontSize: 14, color: "#94a3b8" },

  msgRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  msgRowMe: { flexDirection: "row-reverse" },

  senderAvatar: {
    width: 32, height: 32, borderRadius: 12,
    justifyContent: "center", alignItems: "center", flexShrink: 0,
  },
  msgGroup: { maxWidth: "75%", gap: 3 },
  senderName: { fontSize: 12, fontWeight: "600", color: "#64748b", paddingHorizontal: 4 },

  bubbleRow: { flexDirection: "row", alignItems: "flex-end", gap: 5 },
  bubble: { padding: 12, borderRadius: 18, flexShrink: 1 },
  bubbleOther: {
    backgroundColor: "white", borderTopLeftRadius: 4,
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  bubbleMe: { borderTopRightRadius: 4 },
  bubbleText: { fontSize: 15, color: "#1e293b", lineHeight: 22 },
  timeText: { fontSize: 11, color: "#94a3b8", marginBottom: 2 },

  inputBar: {
    flexDirection: "row", alignItems: "flex-end",
    padding: 12, backgroundColor: "white",
    borderTopWidth: 1, borderTopColor: "#f1f5f9", gap: 10,
  },
  input: {
    flex: 1, backgroundColor: "#f8fafc", borderRadius: 22,
    paddingHorizontal: 16, paddingVertical: 10,
    fontSize: 15, color: "#1e293b", maxHeight: 100,
  },
  readOnlyBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
    padding: 16, backgroundColor: "white", borderTopWidth: 1, borderTopColor: "#f1f5f9",
  },
  readOnlyText: { fontSize: 13, color: "#94a3b8" },
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    justifyContent: "center", alignItems: "center",
  },
});
