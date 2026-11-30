import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  TextInput,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";

const PRIMARY = "#1B3080";
const PRIMARY_LIGHT = "#1B308012";

const MENU_ITEMS = [
  {
    section: "나의 활동",
    items: [
      { icon: "calendar-check-outline", iconLib: "material", label: "내 예약 현황", badgeKey: "reservations", color: PRIMARY },
      { icon: "checkbox-outline", iconLib: "ion", label: "내 투표 현황", badgeKey: "votes", color: "#3b82f6" },
      { icon: "notifications-outline", iconLib: "ion", label: "알림 설정", color: "#f59e0b" },
    ],
  },
  {
    section: "학과 정보",
    items: [
      { icon: "document-text-outline", iconLib: "ion", label: "공지사항", color: "#64748b" },
      { icon: "calendar-outline", iconLib: "ion", label: "학사일정", color: "#64748b" },
      { icon: "school-outline", iconLib: "ion", label: "학과 소개", color: "#64748b" },
    ],
  },
  {
    section: "설정",
    items: [
      { icon: "shield-checkmark-outline", iconLib: "ion", label: "이용 약관 및 개인정보처리방침", color: "#64748b" },
      { icon: "help-circle-outline", iconLib: "ion", label: "문의하기", color: "#64748b" },
    ],
  },
];

export default function MyScreen({ navigation }) {
  const { profile, updateName } = useAuth();
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState("");
  const [saving, setSaving] = useState(false);
  const displayName = profile?.name || "사용자";
  const isGuest = (profile?.studentId || "").startsWith("G");
  const studentId = isGuest ? "전시회 관람객" : profile?.studentId || "-";
  const [stats, setStats] = useState({ reservations: 0, votes: 0, notices: 0 });

  // 화면에 들어올 때마다 실제 활동 수 불러오기
  useFocusEffect(
    useCallback(() => {
      (async () => {
        try {
          const [r, active, ended, n] = await Promise.all([
            api.get("/reservations"),
            api.get("/polls", { params: { active: "true" } }),
            api.get("/polls", { params: { active: "false" } }),
            api.get("/notices"),
          ]);
          setStats({
            reservations: r.data.filter((x) => x.status === "active").length,
            votes: [...active.data, ...ended.data].filter((p) => p.myVote != null).length,
            notices: n.data.length,
          });
        } catch {}
      })();
    }, [])
  );
  const yearLabel = profile?.yearLabel || "";
  const initials = displayName.slice(-2);

  const openEdit = () => {
    setNameInput(displayName);
    setEditing(true);
  };

  const saveName = async () => {
    const trimmed = nameInput.trim();
    if (!trimmed) return Alert.alert("닉네임을 입력해주세요");
    setSaving(true);
    try {
      await updateName(trimmed);
      setEditing(false);
    } catch (e) {
      Alert.alert("변경 실패", e?.response?.data?.error || "닉네임을 바꾸지 못했습니다.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* 헤더 */}
        <View style={styles.header}>
          <Text style={styles.headerTitle}>마이페이지</Text>
          <TouchableOpacity>
            <Ionicons name="settings-outline" size={24} color="#1e293b" />
          </TouchableOpacity>
        </View>

        {/* 프로필 카드 */}
        <View style={styles.profileCard}>
          <View style={[styles.avatar, { backgroundColor: PRIMARY }]}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{displayName}</Text>
            <Text style={styles.profileSub}>소프트웨어융합학과 · {studentId}</Text>
            <View style={[styles.gradeBadge, { backgroundColor: PRIMARY_LIGHT }]}>
              <Text style={[styles.gradeText, { color: PRIMARY }]}>{isGuest ? yearLabel : `${yearLabel} 1학기`}</Text>
            </View>
          </View>
          <TouchableOpacity style={styles.editBtn} onPress={openEdit}>
            <Ionicons name="pencil-outline" size={18} color={PRIMARY} />
          </TouchableOpacity>
        </View>

        {/* 통계 */}
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: PRIMARY }]}>{stats.reservations}</Text>
            <Text style={styles.statLabel}>예약 중</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: "#3b82f6" }]}>{stats.votes}</Text>
            <Text style={styles.statLabel}>투표 참여</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={[styles.statNum, { color: "#f59e0b" }]}>{stats.notices}</Text>
            <Text style={styles.statLabel}>학과 공지</Text>
          </View>
        </View>

        {/* 메뉴 */}
        {MENU_ITEMS.map((section) => (
          <View key={section.section} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.section}</Text>
            <View style={styles.menuCard}>
              {section.items.map((item, idx) => (
                <TouchableOpacity
                  key={item.label}
                  style={[
                    styles.menuItem,
                    idx > 0 && styles.menuItemBorder,
                  ]}
                  onPress={() => {}}
                >
                  <View style={[styles.menuIconWrap, { backgroundColor: item.color + "18" }]}>
                    {item.iconLib === "material" ? (
                      <MaterialCommunityIcons name={item.icon} size={20} color={item.color} />
                    ) : (
                      <Ionicons name={item.icon} size={20} color={item.color} />
                    )}
                  </View>
                  <Text style={[styles.menuLabel, item.danger && { color: "#ef4444" }]}>
                    {item.label}
                  </Text>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {item.badgeKey && stats[item.badgeKey] > 0 && (
                      <View style={[styles.menuBadge, { backgroundColor: item.color }]}>
                        <Text style={styles.menuBadgeText}>{stats[item.badgeKey]}</Text>
                      </View>
                    )}
                    {!item.danger && (
                      <Ionicons name="chevron-forward" size={16} color="#cbd5e1" />
                    )}
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ))}

        <Text style={styles.version}>버전 1.0.0</Text>
        <View style={{ height: 40 }} />
      </ScrollView>
      {/* 닉네임 변경 */}
      <Modal visible={editing} transparent animationType="fade" onRequestClose={() => setEditing(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>닉네임 변경</Text>
            <Text style={styles.modalSub}>채팅에 이 이름으로 표시됩니다</Text>
            <TextInput
              style={styles.modalInput}
              value={nameInput}
              onChangeText={setNameInput}
              maxLength={20}
              autoFocus
              onSubmitEditing={saveName}
              placeholder="닉네임 (최대 20자)"
              placeholderTextColor="#94a3b8"
            />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={[styles.modalBtn, styles.modalBtnGhost]} onPress={() => setEditing(false)}>
                <Text style={styles.modalBtnGhostText}>취소</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalBtn} onPress={saveName} disabled={saving}>
                {saving ? <ActivityIndicator color="white" /> : <Text style={styles.modalBtnText}>저장</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f8fafc" },

  header: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "android" ? 24 : 16,
    paddingBottom: 16, backgroundColor: "#f8fafc",
  },
  headerTitle: { fontSize: 24, fontWeight: "900", color: "#1e293b" },

  profileCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "white", margin: 16, borderRadius: 24,
    padding: 20,
    shadowColor: "#000", shadowOpacity: 0.05, shadowRadius: 10, elevation: 3,
  },
  avatar: {
    width: 60, height: 60, borderRadius: 22,
    justifyContent: "center", alignItems: "center", marginRight: 14,
  },
  avatarText: { fontSize: 22, fontWeight: "800", color: "white" },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 20, fontWeight: "800", color: "#1e293b", marginBottom: 4 },
  profileSub: { fontSize: 13, color: "#64748b", marginBottom: 8 },
  gradeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: "flex-start" },
  gradeText: { fontSize: 12, fontWeight: "700" },
  editBtn: { padding: 8 },

  statsRow: {
    flexDirection: "row", backgroundColor: "white",
    marginHorizontal: 16, borderRadius: 20, padding: 16, marginBottom: 8,
    shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 8, elevation: 1,
  },
  statItem: { flex: 1, alignItems: "center" },
  statNum: { fontSize: 24, fontWeight: "900", marginBottom: 4 },
  statLabel: { fontSize: 12, color: "#94a3b8", fontWeight: "600" },
  statDivider: { width: 1, backgroundColor: "#f1f5f9", marginVertical: 4 },

  section: { paddingHorizontal: 16, marginTop: 16 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: "#94a3b8", marginBottom: 8, paddingLeft: 4 },
  menuCard: {
    backgroundColor: "white", borderRadius: 20,
    shadowColor: "#000", shadowOpacity: 0.03, shadowRadius: 8, elevation: 1,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 16, paddingVertical: 16,
  },
  menuItemBorder: { borderTopWidth: 1, borderTopColor: "#f8fafc" },
  menuIconWrap: {
    width: 36, height: 36, borderRadius: 12,
    justifyContent: "center", alignItems: "center", marginRight: 14,
  },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: "600", color: "#1e293b" },
  menuBadge: {
    minWidth: 20, height: 20, borderRadius: 10,
    justifyContent: "center", alignItems: "center", paddingHorizontal: 6,
  },
  menuBadgeText: { fontSize: 11, fontWeight: "700", color: "white" },

  version: { textAlign: "center", fontSize: 13, color: "#cbd5e1", marginTop: 20 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 28 },
  modalCard: { backgroundColor: "white", borderRadius: 22, padding: 22 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#1e293b" },
  modalSub: { fontSize: 13, color: "#94a3b8", marginTop: 4, marginBottom: 16 },
  modalInput: {
    backgroundColor: "#f8fafc", borderRadius: 14, padding: 14, fontSize: 16,
    color: "#1e293b", borderWidth: 1, borderColor: "#e2e8f0", marginBottom: 16,
  },
  modalBtns: { flexDirection: "row", gap: 10 },
  modalBtn: { flex: 1, backgroundColor: PRIMARY, borderRadius: 14, paddingVertical: 13, alignItems: "center" },
  modalBtnText: { color: "white", fontWeight: "800", fontSize: 15 },
  modalBtnGhost: { backgroundColor: "#f1f5f9" },
  modalBtnGhostText: { color: "#64748b", fontWeight: "700", fontSize: 15 },
});
