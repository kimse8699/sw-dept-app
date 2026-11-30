import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import api, { errorMessage } from "../services/api";

const PRIMARY = "#1B3080";
const PRIMARY_LIGHT = "#1B308012";

const CAT_ICONS = {
  노트북: "laptop",
  빔프로젝터: "television-play",
  촬영장비: "camera",
  실습장비: "chip",
  "VR/AR": "glasses",
};

const TIME_SLOTS = ["09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00", "18:00"];
const HOUR = 60 * 60 * 1000;

// dayOffset(0=오늘, 1=내일)의 "HH:MM" 시각
function slotDate(dayOffset, time) {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  const [h, m] = time.split(":");
  d.setHours(Number(h), Number(m), 0, 0);
  return d;
}

// 이 시간대(1시간)를 다른 예약이 쓰고 있으면 그 예약을 돌려준다
function bookingAt(bookings, start) {
  const end = new Date(start.getTime() + HOUR);
  return (bookings || []).find((b) => {
    const bs = new Date(b.startTime);
    const be = new Date(bs.getTime() + (b.duration || 1) * HOUR);
    return bs < end && be > start;
  });
}

const fmtTime = (iso) => {
  const d = new Date(iso);
  const day = d.toDateString() === new Date().toDateString() ? "오늘" : "내일";
  return `${day} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function ReservationScreen({ navigation }) {
  const [dayOffset, setDayOffset] = useState(0);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState(["전체"]);
  const [cat, setCat] = useState("전체");
  const [modalItem, setModalItem] = useState(null);
  const [selectedTime, setSelectedTime] = useState(null);
  const [duration, setDuration] = useState("1");
  const [purpose, setPurpose] = useState("");
  const [reserving, setReserving] = useState(false);

  useEffect(() => {
    fetchItems();
  }, []);

  const fetchItems = async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const res = await api.get("/reservations/items");
      setItems(res.data);
      // 열려 있는 예약 창의 정보도 최신으로
      setModalItem((cur) => (cur ? res.data.find((i) => i.id === cur.id) || null : cur));
      const cats = ["전체", ...new Set(res.data.map((i) => i.category))];
      setCategories(cats);
    } catch (e) {
      console.error("기자재 로딩 실패:", e.message);
    } finally {
      setLoading(false);
    }
  };

  const filtered = cat === "전체" ? items : items.filter((i) => i.category === cat);

  const doReserve = async () => {
    if (!selectedTime) { Alert.alert("시간을 선택해주세요"); return; }

    const start = slotDate(dayOffset, selectedTime);

    setReserving(true);
    try {
      await api.post("/reservations", {
        itemId: modalItem.id,
        itemName: modalItem.name,
        startTime: start.toISOString(),
        duration: Number(duration),
        purpose,
      });
      Alert.alert(
        "예약 완료",
        `${modalItem.name} 예약이 완료되었습니다.\n시간: ${dayOffset ? "내일" : "오늘"} ${selectedTime} (${duration}시간)`
      );
      closeModal();
    } catch (e) {
      Alert.alert("예약 실패", errorMessage(e, "예약 중 오류가 발생했습니다."));
    } finally {
      setReserving(false);
      fetchItems(false);
    }
  };

  const cancelReservation = (booking) => {
    Alert.alert("예약 취소", `${fmtTime(booking.startTime)} 예약을 취소할까요?`, [
      { text: "아니요", style: "cancel" },
      {
        text: "취소하기",
        style: "destructive",
        onPress: async () => {
          try {
            await api.delete(`/reservations/${booking.id}`);
          } catch (e) {
            Alert.alert("취소 실패", errorMessage(e));
          }
          fetchItems(false);
        },
      },
    ]);
  };

  const openModal = (item) => {
    setModalItem(item);
    fetchItems(false); // 다른 사람이 방금 한 예약까지 반영
  };

  const closeModal = () => {
    setModalItem(null);
    setSelectedTime(null);
    setDuration("1");
    setPurpose("");
  };

  const myBookings = (modalItem?.bookings || []).filter((b) => b.mine);

  return (
    <SafeAreaView style={styles.safe}>
      {/* 헤더 */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#1e293b" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>기자재 예약</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* 카테고리 탭 */}
      <ScrollView
        horizontal showsHorizontalScrollIndicator={false}
        style={styles.catScroll} contentContainerStyle={styles.catContent}
      >
        {categories.map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.catBtn, cat === c && styles.catBtnActive]}
            onPress={() => setCat(c)}
          >
            {c !== "전체" && CAT_ICONS[c] && (
              <MaterialCommunityIcons
                name={CAT_ICONS[c]}
                size={15}
                color={cat === c ? "white" : "#64748b"}
                style={{ marginRight: 5 }}
              />
            )}
            <Text style={[styles.catText, cat === c && styles.catTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* 기자재 목록 */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={PRIMARY} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <View style={[styles.itemCard, !item.available && styles.itemCardDim]}>
              <View style={[styles.itemIcon, { backgroundColor: item.available ? PRIMARY_LIGHT : "#f1f5f9" }]}>
                <MaterialCommunityIcons
                  name={CAT_ICONS[item.category] || "cube-outline"}
                  size={28}
                  color={item.available ? PRIMARY : "#94a3b8"}
                />
              </View>
              <View style={styles.itemInfo}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemModel}>{item.description}</Text>
                {!item.available && item.reservedBy && (
                  <Text style={styles.reservedInfo}>지금 사용 중: {item.reservedBy}</Text>
                )}
                {item.bookings?.length > 0 && (
                  <Text style={styles.bookingCount}>
                    예약 {item.bookings.length}건
                    {item.bookings.some((b) => b.mine) ? " · 내 예약 있음" : ""}
                  </Text>
                )}
              </View>
              <TouchableOpacity style={styles.reserveBtn} onPress={() => openModal(item)}>
                <Text style={styles.reserveBtnText}>예약</Text>
              </TouchableOpacity>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.center}>
              <MaterialCommunityIcons name="cube-outline" size={48} color="#e2e8f0" />
              <Text style={styles.emptyText}>기자재가 없습니다</Text>
            </View>
          }
        />
      )}

      {/* 예약 모달 */}
      <Modal visible={!!modalItem} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{modalItem?.name} 예약</Text>
              <TouchableOpacity onPress={closeModal}>
                <Ionicons name="close" size={24} color="#64748b" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {myBookings.length > 0 && (
                <View style={styles.myBox}>
                  <Text style={styles.myBoxTitle}>내 예약</Text>
                  {myBookings.map((b) => (
                    <View key={b.id} style={styles.myRow}>
                      <Text style={styles.myRowText}>
                        {fmtTime(b.startTime)} · {b.duration}시간
                      </Text>
                      <TouchableOpacity onPress={() => cancelReservation(b)}>
                        <Text style={styles.cancelText}>취소</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              )}

              <Text style={styles.fieldLabel}>날짜</Text>
              <View style={styles.durationRow}>
                {["오늘", "내일"].map((label, idx) => (
                  <TouchableOpacity
                    key={label}
                    style={[styles.durBtn, dayOffset === idx && styles.durBtnActive]}
                    onPress={() => { setDayOffset(idx); setSelectedTime(null); }}
                  >
                    <Text style={[styles.durText, dayOffset === idx && { color: "white" }]}>{label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>예약 시간</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
                <View style={{ flexDirection: "row", gap: 8 }}>
                  {TIME_SLOTS.map((t) => {
                    const start = slotDate(dayOffset, t);
                    const past = start.getTime() + HOUR <= Date.now();
                    const taken = bookingAt(modalItem?.bookings, start);
                    const disabled = past || !!taken;
                    return (
                      <TouchableOpacity
                        key={t}
                        style={[
                          styles.timeSlot,
                          disabled && styles.timeSlotDisabled,
                          taken?.mine && styles.timeSlotMine,
                          selectedTime === t && styles.timeSlotActive,
                        ]}
                        onPress={() => !disabled && setSelectedTime(t)}
                        disabled={disabled}
                      >
                        <Text
                          style={[
                            styles.timeSlotText,
                            disabled && { color: "#cbd5e1" },
                            taken?.mine && { color: PRIMARY },
                            selectedTime === t && { color: "white" },
                          ]}
                        >
                          {t}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
              <Text style={styles.slotHint}>회색 시간은 지났거나 이미 예약된 시간입니다.</Text>

              <Text style={styles.fieldLabel}>사용 시간 (시간)</Text>
              <View style={styles.durationRow}>
                {["1", "2", "3", "4"].map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.durBtn, duration === d && styles.durBtnActive]}
                    onPress={() => setDuration(d)}
                  >
                    <Text style={[styles.durText, duration === d && { color: "white" }]}>{d}시간</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>사용 목적 (선택)</Text>
              <TextInput
                style={styles.purposeInput}
                placeholder="예: 캡스톤 영상 촬영"
                placeholderTextColor="#94a3b8"
                value={purpose}
                onChangeText={setPurpose}
              />

              <TouchableOpacity
                style={[styles.confirmBtn, reserving && { opacity: 0.7 }]}
                onPress={doReserve}
                disabled={reserving}
              >
                {reserving ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text style={styles.confirmBtnText}>예약 확정</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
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
    paddingHorizontal: 16,
    paddingTop: Platform.OS === "android" ? 20 : 10,
    paddingBottom: 12, backgroundColor: "white",
  },
  backBtn: { width: 40, height: 40, justifyContent: "center" },
  headerTitle: { fontSize: 18, fontWeight: "800", color: "#1e293b" },

  catScroll: { maxHeight: 56, backgroundColor: "white" },
  catContent: { paddingHorizontal: 16, paddingVertical: 10, gap: 8, alignItems: "center" },
  catBtn: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, backgroundColor: "#f1f5f9" },
  catBtnActive: { backgroundColor: PRIMARY },
  catText: { fontSize: 14, fontWeight: "600", color: "#64748b" },
  catTextActive: { color: "white" },

  center: { flex: 1, justifyContent: "center", alignItems: "center", paddingTop: 60 },
  list: { padding: 16, gap: 10 },
  emptyText: { marginTop: 12, fontSize: 15, color: "#94a3b8" },

  itemCard: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "white", borderRadius: 18, padding: 16,
    shadowColor: "#000", shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
  },
  itemCardDim: { opacity: 0.8 },
  itemIcon: { width: 52, height: 52, borderRadius: 16, justifyContent: "center", alignItems: "center", marginRight: 14 },
  itemInfo: { flex: 1 },
  itemName: { fontSize: 16, fontWeight: "700", color: "#1e293b", marginBottom: 4 },
  itemModel: { fontSize: 13, color: "#64748b" },
  reservedInfo: { fontSize: 12, color: "#ef4444", marginTop: 4 },
  bookingCount: { fontSize: 12, color: "#64748b", marginTop: 4 },

  reserveBtn: { backgroundColor: PRIMARY, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 12 },
  reserveBtnDisabled: { backgroundColor: "#f1f5f9" },
  reserveBtnText: { fontSize: 14, fontWeight: "700", color: "white" },

  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalCard: { backgroundColor: "white", borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, maxHeight: "80%" },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: "800", color: "#1e293b" },

  fieldLabel: { fontSize: 14, fontWeight: "700", color: "#64748b", marginBottom: 10 },
  timeSlot: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1.5, borderColor: "#e2e8f0" },
  timeSlotActive: { backgroundColor: PRIMARY, borderColor: PRIMARY },
  timeSlotDisabled: { backgroundColor: "#f8fafc", borderColor: "#f1f5f9" },
  timeSlotMine: { borderColor: PRIMARY, backgroundColor: PRIMARY_LIGHT },
  slotHint: { fontSize: 12, color: "#94a3b8", marginBottom: 16 },
  myBox: { backgroundColor: PRIMARY_LIGHT, borderRadius: 14, padding: 14, marginBottom: 18, gap: 8 },
  myBoxTitle: { fontSize: 13, fontWeight: "800", color: PRIMARY },
  myRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  myRowText: { fontSize: 14, color: "#1e293b", fontWeight: "600" },
  cancelText: { fontSize: 13, color: "#ef4444", fontWeight: "700" },
  timeSlotText: { fontSize: 14, fontWeight: "600", color: "#374151" },

  durationRow: { flexDirection: "row", gap: 10, marginBottom: 20 },
  durBtn: { flex: 1, paddingVertical: 10, borderRadius: 12, backgroundColor: "#f1f5f9", alignItems: "center" },
  durBtnActive: { backgroundColor: PRIMARY },
  durText: { fontSize: 14, fontWeight: "700", color: "#64748b" },

  purposeInput: {
    backgroundColor: "#f8fafc", borderRadius: 14, padding: 14,
    fontSize: 15, color: "#1e293b", marginBottom: 20,
    borderWidth: 1, borderColor: "#e2e8f0",
  },
  confirmBtn: { backgroundColor: PRIMARY, borderRadius: 16, paddingVertical: 16, alignItems: "center", marginBottom: 8 },
  confirmBtnText: { fontSize: 16, fontWeight: "800", color: "white" },
});
