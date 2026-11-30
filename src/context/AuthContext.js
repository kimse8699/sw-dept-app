import AsyncStorage from "@react-native-async-storage/async-storage";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import api, { setUnauthorizedHandler } from "../services/api";

/**
 * 전시용: 로그인 없이 바로 사용
 * 처음 접속하면 서버에서 관람객 계정(예: "관람객 1234")을 자동으로 받아
 * 이 기기(브라우저)에 저장해 두고 계속 사용한다.
 * → 투표는 한 사람당 한 번, 채팅 이름 표시, "내 예약" 구분이 그대로 동작
 */
const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const busy = useRef(false); // 동시에 여러 번 계정 발급하지 않도록

  const startGuest = useCallback(async () => {
    await AsyncStorage.removeItem("token");
    const res = await api.post("/auth/guest");
    await AsyncStorage.setItem("token", res.data.token);
    setUser(res.data.user);
    setProfile(res.data.user);
  }, []);

  // 저장된 관람객 계정으로 시작, 없거나 무효하면 새로 발급
  const init = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const token = await AsyncStorage.getItem("token");
      if (token) {
        try {
          const res = await api.get("/users/me", { skipAuthHandler: true });
          setUser(res.data);
          setProfile(res.data);
          return;
        } catch {
          // 토큰이 무효(서버 초기화 등) → 아래에서 새로 발급
        }
      }
      await startGuest();
    } catch {
      setError("서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, [startGuest]);

  useEffect(() => {
    init();
  }, [init]);

  // 사용 중 토큰이 무효해지면 새 관람객 계정으로 다시 시작
  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setProfile(null);
      init();
    });
    return () => setUnauthorizedHandler(null);
  }, [init]);

  // ── 프로필 새로고침
  const refreshProfile = async () => {
    try {
      const res = await api.get("/users/me");
      setProfile(res.data);
      setUser(res.data);
    } catch {}
  };

  // ── 닉네임 변경
  const updateName = async (name) => {
    await api.patch("/users/me", { name });
    await refreshProfile();
  };

  return (
    <AuthContext.Provider value={{ user, profile, loading, error, retry: init, refreshProfile, updateName }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
