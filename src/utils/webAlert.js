/**
 * 웹 환경용 Alert.alert 대체
 * react-native-web의 Alert.alert는 아무 동작도 하지 않으므로
 * 브라우저 기본 alert / confirm 으로 연결한다.
 */
import { Alert, Platform } from "react-native";

if (Platform.OS === "web" && typeof window !== "undefined") {
  Alert.alert = (title, message, buttons) => {
    const text = [title, message].filter(Boolean).join("\n\n");

    // 버튼이 2개 이상이면 확인/취소 대화상자
    if (Array.isArray(buttons) && buttons.length > 1) {
      const cancelBtn = buttons.find((b) => b.style === "cancel");
      const okBtn = [...buttons].reverse().find((b) => b.style !== "cancel");
      if (window.confirm(text)) okBtn?.onPress?.();
      else cancelBtn?.onPress?.();
      return;
    }

    window.alert(text);
    buttons?.[0]?.onPress?.();
  };
}
