/**
 * 실제 서버 API 클라이언트
 *
 * - 웹: 앱과 서버가 같은 주소에서 제공되므로 기본값 "/api"
 * - 다른 주소의 서버를 쓰려면 EXPO_PUBLIC_API_URL 설정 (예: http://192.168.0.10:3000/api)
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";

const api = axios.create({
  baseURL: process.env.EXPO_PUBLIC_API_URL || "/api",
  timeout: 10000,
});

// 저장된 로그인 토큰을 모든 요청에 붙인다
api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 토큰이 만료·무효(예: 서버 DB 초기화)이면 로그아웃 처리
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

api.interceptors.response.use(
  (res) => res,
  (error) => {
    const url = error.config?.url || "";
    if (error.response?.status === 401 && !url.startsWith("/auth/") && !error.config?.skipAuthHandler) {
      onUnauthorized?.();
    }
    if (!error.response) {
      error.response = { data: { error: "서버에 연결할 수 없습니다. 잠시 후 다시 시도해주세요." } };
    }
    return Promise.reject(error);
  }
);

// 서버 오류 메시지를 꺼내는 도우미
export const errorMessage = (error, fallback = "오류가 발생했습니다.") =>
  error?.response?.data?.error || fallback;

export default api;
