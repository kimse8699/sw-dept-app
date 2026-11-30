import "./src/utils/webAlert";
import { Ionicons } from "@expo/vector-icons";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { ActivityIndicator, Text, TouchableOpacity, View } from "react-native";

import { AuthProvider, useAuth } from "./src/context/AuthContext";

// 메인 화면
import CalendarScreen from "./src/screens/CalendarScreen";
import ChatRoomScreen from "./src/screens/ChatRoomScreen";
import ChatbotScreen from "./src/screens/ChatbotScreen";
import HomeScreen from "./src/screens/HomeScreen";
import MessengerScreen from "./src/screens/MessengerScreen";
import MyScreen from "./src/screens/MyScreen";
import NoticeScreen from "./src/screens/NoticeScreen";
import PollingScreen from "./src/screens/PollingScreen";
import ReservationScreen from "./src/screens/ReservationScreen";

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName;
          if (route.name === "홈") iconName = focused ? "home" : "home-outline";
          else if (route.name === "투표") iconName = focused ? "checkbox" : "checkbox-outline";
          else if (route.name === "채팅") iconName = focused ? "chatbubbles" : "chatbubbles-outline";
          else if (route.name === "마이") iconName = focused ? "person" : "person-outline";
          return <Ionicons name={iconName} size={size} color={color} />;
        },
        tabBarActiveTintColor: "#1B3080",
        tabBarInactiveTintColor: "#94a3b8",
        tabBarStyle: {
          borderTopWidth: 0,
          elevation: 10,
          shadowOpacity: 0.1,
          shadowRadius: 10,
          height: 60,
          paddingBottom: 8,
        },
      })}
    >
      <Tab.Screen name="홈" component={HomeScreen} />
      <Tab.Screen name="투표" component={PollingScreen} />
      <Tab.Screen name="채팅" component={MessengerScreen} />
      <Tab.Screen name="마이" component={MyScreen} />
    </Tab.Navigator>
  );
}

function AppStack() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false, animation: "slide_from_right" }}>
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen name="Notice" component={NoticeScreen} />
      <Stack.Screen name="Calendar" component={CalendarScreen} />
      <Stack.Screen name="Chatbot" component={ChatbotScreen} />
      <Stack.Screen name="Reservation" component={ReservationScreen} />
      <Stack.Screen name="ChatRoom" component={ChatRoomScreen} />
    </Stack.Navigator>
  );
}

function RootNavigator() {
  const { user, loading, error, retry } = useAuth();

  if (user) return <AppStack />;

  // 관람객 계정 준비 중 / 서버 연결 실패
  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#1B3080", padding: 32 }}>
      {loading || !error ? (
        <ActivityIndicator size="large" color="#5BC8EA" />
      ) : (
        <>
          <Text style={{ color: "white", fontSize: 16, textAlign: "center", marginBottom: 20, lineHeight: 24 }}>
            {error}
          </Text>
          <TouchableOpacity
            onPress={retry}
            style={{ backgroundColor: "#5BC8EA", paddingHorizontal: 28, paddingVertical: 12, borderRadius: 14 }}
          >
            <Text style={{ color: "#1B3080", fontWeight: "800", fontSize: 15 }}>다시 시도</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
    </AuthProvider>
  );
}
