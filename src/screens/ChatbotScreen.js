import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Linking,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

const PRIMARY = "#1B3080";
const API_BASE = process.env.EXPO_PUBLIC_API_URL || "/api";

// 학과 홈페이지 자료로 답하는 AI 챗봇 (chatbot-service) 에게 물어볼 만한 질문
const QUICK_REPLIES = ["학과 사무실 전화번호랑 위치", "장학금 제도", "졸업작품전 일정", "정기현 교수님 연구실", "대학원 교육과정"];

let msgId = 100;
const now = () => new Date().toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" });

const BOT_INTRO = {
  id: 1,
  from: "bot",
  text: "안녕하세요! 소프트웨어융합학과 AI 챗봇입니다 😊\n학과 홈페이지 자료를 바탕으로 답해드려요. 궁금한 내용을 질문하거나 아래 버튼을 눌러보세요.",
  time: now(),
};

// AI가 가끔 쓰는 마크다운 기호(**굵게**, # 제목)를 화면용으로 정리
const tidy = (text) => text.replace(/\*\*/g, "").replace(/^#{1,6}\s*/gm, "");

/**
 * 서버의 /api/chatbot 은 SSE 형식으로 답을 조금씩 보내준다.
 * event: token(답 조각) / sources(참고 자료) / error / done
 */
async function askChatbot(question, history, onEvent) {
  const token = await AsyncStorage.getItem("token");
  const res = await fetch(`${API_BASE}/chatbot`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ question, history }),
  });
  if (!res.ok) {
    let msg = "챗봇에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.";
    try {
      msg = (await res.json()).error || msg;
    } catch {}
    throw new Error(msg);
  }

  const handleFrame = (frame) => {
    let kind = "";
    let data = "";
    for (const line of frame.split("\n")) {
      if (line.startsWith("event: ")) kind = line.slice(7);
      if (line.startsWith("data: ")) data = line.slice(6);
    }
    if (kind && data) onEvent(kind, JSON.parse(data));
  };

  // 브라우저: 실시간으로 조금씩 읽기 / 그 밖의 환경: 다 받은 뒤 한 번에 처리
  if (res.body && res.body.getReader) {
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let pos;
      while ((pos = buffer.indexOf("\n\n")) >= 0) {
        handleFrame(buffer.slice(0, pos));
        buffer = buffer.slice(pos + 2);
      }
    }
    if (buffer.trim()) handleFrame(buffer);
  } else {
    (await res.text()).split("\n\n").forEach(handleFrame);
  }
}

export default function ChatbotScreen({ navigation }) {
  const [messages, setMessages] = useState([BOT_INTRO]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const historyRef = useRef([]); // AI에게 보내는 최근 대화 (질문·답변)
  const listRef = useRef(null);

  const updateMsg = (id, patch) =>
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));

  const sendMessage = async (text) => {
    const trimmed = text.trim();
    if (!trimmed || busy) return;

    const botId = ++msgId + 1;
    setMessages((prev) => [
      ...prev,
      { id: msgId, from: "user", text: trimmed, time: now() },
      { id: botId, from: "bot", text: "", time: now(), pending: true },
    ]);
    msgId = botId;
    setInput("");
    setBusy(true);

    let answer = "";
    let failed = false;
    try {
      await askChatbot(trimmed, historyRef.current, (kind, payload) => {
        if (kind === "token") {
          answer += payload.text;
          updateMsg(botId, { text: tidy(answer), pending: false });
        } else if (kind === "sources") {
          // 같은 페이지는 한 번만
          const seen = new Set();
          const sources = payload.filter((s) => s.url && !seen.has(s.url) && seen.add(s.url));
          updateMsg(botId, { sources });
        } else if (kind === "error") {
          failed = true;
          updateMsg(botId, { text: (answer ? tidy(answer) + "\n\n" : "") + payload.message, pending: false });
        }
      });
      if (!answer && !failed) updateMsg(botId, { text: "답변을 받지 못했어요. 다시 질문해 주세요.", pending: false });
      if (answer && !failed) {
        historyRef.current = [
          ...historyRef.current,
          { role: "user", content: trimmed },
          { role: "assistant", content: answer.slice(0, 2000) },
        ].slice(-8);
      }
    } catch (e) {
      updateMsg(botId, { text: e.message || "챗봇에 연결하지 못했어요.", pending: false });
    } finally {
      updateMsg(botId, { time: now() });
      setBusy(false);
    }
  };

  useEffect(() => {
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
  }, [messages]);

  return (
    <SafeAreaView style={styles.safe}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <View style={[styles.botAvatar, { backgroundColor: PRIMARY }]}>
            <Ionicons name="chatbubble-ellipses" size={18} color="white" />
          </View>
          <View>
            <Text style={styles.headerTitle}>학과 챗봇</Text>
            <Text style={styles.headerSub}>{busy ? "답변 작성 중…" : "학과 홈페이지 자료 기반 AI"}</Text>
          </View>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {/* 메시지 목록 */}
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.messages}
          renderItem={({ item }) => {
            const isUser = item.from === "user";
            return (
              <View style={[styles.msgRow, isUser && styles.msgRowUser]}>
                {!isUser && (
                  <View style={[styles.botAvatarSmall, { backgroundColor: PRIMARY }]}>
                    <Ionicons name="chatbubble-ellipses" size={12} color="white" />
                  </View>
                )}
                <View style={styles.msgGroup}>
                  <View style={[styles.bubble, isUser ? styles.bubbleUser : styles.bubbleBot]}>
                    {item.pending ? (
                      <View style={styles.pendingRow}>
                        <ActivityIndicator size="small" color={PRIMARY} />
                        <Text style={styles.pendingText}>학과 자료를 찾는 중…</Text>
                      </View>
                    ) : (
                      <Text style={[styles.bubbleText, isUser && { color: "white" }]}>
                        {item.text}
                      </Text>
                    )}
                    {!!item.sources?.length && (
                      <View style={styles.sourceBox}>
                        <Text style={styles.sourceTitle}>참고한 학과 홈페이지</Text>
                        {item.sources.map((src) => (
                          <TouchableOpacity key={src.url} onPress={() => Linking.openURL(src.url)}>
                            <Text style={styles.sourceLink} numberOfLines={1}>
                              • {(src.title || src.url).replace("국립경국대학교 소프트웨어융합학과", "").trim() || src.url}
                            </Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                    )}
                  </View>
                  <Text style={[styles.msgTime, isUser && { textAlign: "right" }]}>{item.time}</Text>
                </View>
              </View>
            );
          }}
        />

        {/* 빠른 답변 */}
        <View>
          <View style={styles.quickRow}>
            {QUICK_REPLIES.map((q) => (
              <TouchableOpacity
                key={q}
                style={styles.quickBtn}
                onPress={() => sendMessage(q)}
                disabled={busy}
              >
                <Text style={styles.quickText}>{q}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 입력창 */}
          <View style={styles.inputBar}>
            <TextInput
              style={styles.input}
              placeholder={busy ? "답변을 기다리는 중…" : "학과에 대해 물어보세요"}
              placeholderTextColor="#94a3b8"
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => sendMessage(input)}
              returnKeyType="send"
              blurOnSubmit={false}
              maxLength={500}
              editable={!busy}
            />
            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: input.trim() && !busy ? PRIMARY : "#e2e8f0" }]}
              onPress={() => sendMessage(input)}
              disabled={!input.trim() || busy}
            >
              <Ionicons name="send" size={18} color={input.trim() && !busy ? "white" : "#94a3b8"} />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },
  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 20 : 10,
    paddingBottom: 12, backgroundColor: "white",
    borderBottomWidth: 1, borderBottomColor: "#f1f5f9",
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerCenter: { flexDirection: "row", alignItems: "center", gap: 10 },
  botAvatar: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: "center", alignItems: "center",
  },
  headerTitle: { fontSize: 16, fontWeight: "800", color: "#1e293b" },
  headerSub: { fontSize: 12, color: "#22c55e", fontWeight: "600" },

  messages: { padding: 16, gap: 12 },

  msgRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  msgRowUser: { flexDirection: "row-reverse" },

  botAvatarSmall: {
    width: 28, height: 28, borderRadius: 14,
    justifyContent: "center", alignItems: "center",
    flexShrink: 0, alignSelf: "flex-start", marginTop: 2,
  },
  msgGroup: { maxWidth: "75%", gap: 4 },

  bubble: { padding: 12, borderRadius: 18 },
  bubbleBot: {
    backgroundColor: "white", borderTopLeftRadius: 4,
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 6, elevation: 1,
  },
  bubbleUser: { backgroundColor: PRIMARY, borderTopRightRadius: 4 },
  bubbleText: { fontSize: 15, color: "#1e293b", lineHeight: 22 },
  pendingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  pendingText: { fontSize: 14, color: "#64748b" },
  sourceBox: { marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: "#f1f5f9", gap: 3 },
  sourceTitle: { fontSize: 11, fontWeight: "700", color: "#94a3b8" },
  sourceLink: { fontSize: 12, color: PRIMARY },
  msgTime: { fontSize: 11, color: "#94a3b8", paddingHorizontal: 4 },

  quickRow: {
    flexDirection: "row", flexWrap: "wrap", gap: 8,
    paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: "white", borderTopWidth: 1, borderTopColor: "#f1f5f9",
  },
  quickBtn: {
    paddingHorizontal: 14, paddingVertical: 7,
    borderRadius: 20, borderWidth: 1.5, borderColor: PRIMARY,
  },
  quickText: { fontSize: 13, fontWeight: "600", color: PRIMARY },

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
  sendBtn: {
    width: 42, height: 42, borderRadius: 21,
    justifyContent: "center", alignItems: "center",
  },
});
