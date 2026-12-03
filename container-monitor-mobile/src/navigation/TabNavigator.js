// src/navigation/TabNavigator.js
import React, { useState, useEffect, useCallback } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useSocket } from '../context/SocketContext';
import { alertApi } from '../api/alertApi';
import { chatApi } from '../api/chatApi';

import DashboardScreen from '../screens/dashboard/DashboardScreen';
import ContainerListScreen from '../screens/containers/ContainerListScreen';
import ContainerDetailScreen from '../screens/containers/ContainerDetailScreen';
import SensorChartsScreen from '../screens/containers/SensorChartsScreen';
import MapScreen from '../screens/map/MapScreen';
import AlertListScreen from '../screens/alerts/AlertListScreen';
import ChatListScreen from '../screens/chat/ChatListScreen';
import ChatRoomScreen from '../screens/chat/ChatRoomScreen';
import ProfileScreen from '../screens/profile/ProfileScreen';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const defaultScreenOptions = {
  headerStyle: { backgroundColor: '#1e293b' },
  headerTintColor: '#f8fafc',
  headerTitleStyle: { fontWeight: 'bold', fontSize: 16 },
  headerShadowVisible: false,
};

// Stack: Container (List → Detail → Charts / Map)
function ContainerStack() {
  return (
    <Stack.Navigator screenOptions={defaultScreenOptions}>
      <Stack.Screen name="ContainerList" component={ContainerListScreen} options={{ title: 'Container' }} />
      <Stack.Screen name="ContainerDetail" component={ContainerDetailScreen} options={{ title: 'Chi Tiết Container' }} />
      <Stack.Screen name="SensorCharts" component={SensorChartsScreen} options={{ title: 'Biểu Đồ Cảm Biến' }} />
      <Stack.Screen name="GPSMap" component={MapScreen} options={{ title: 'Bản Đồ GPS' }} />
    </Stack.Navigator>
  );
}

// Stack: Chat (List → Room)
function ChatStack() {
  return (
    <Stack.Navigator screenOptions={defaultScreenOptions}>
      <Stack.Screen name="ChatList" component={ChatListScreen} options={{ title: 'Tin Nhắn' }} />
      <Stack.Screen
        name="ChatRoom"
        component={ChatRoomScreen}
        options={({ route }) => ({ title: route.params?.otherUser?.name || 'Chat' })}
      />
    </Stack.Navigator>
  );
}

const TAB_ICONS = {
  Dashboard:     { focused: 'grid',          unfocused: 'grid-outline' },
  ContainersTab: { focused: 'cube',          unfocused: 'cube-outline' },
  Alerts:        { focused: 'warning',       unfocused: 'warning-outline' },
  ChatTab:       { focused: 'chatbubbles',   unfocused: 'chatbubbles-outline' },
  Profile:       { focused: 'person-circle', unfocused: 'person-circle-outline' },
};

export default function TabNavigator() {
  const insets = useSafeAreaInsets();
  const { socket } = useSocket();
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [unreadMsg, setUnreadMsg] = useState(0);

  const refreshCounts = useCallback(() => {
    alertApi.getSummary().then((res) => setActiveAlerts(res?.data?.active || 0)).catch(() => {});
    chatApi.getTotalUnread().then((res) => setUnreadMsg(res?.unread || 0)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshCounts();
    if (!socket) return undefined;
    let timer = null;
    const debounced = () => {
      clearTimeout(timer);
      timer = setTimeout(refreshCounts, 350);
    };
    socket.on('alert:new', debounced);
    socket.on('alert:updated', debounced);
    socket.on('chat:newMessage', debounced);
    socket.on('chat:unreadUpdate', debounced);
    return () => {
      clearTimeout(timer);
      socket.off('alert:new', debounced);
      socket.off('alert:updated', debounced);
      socket.off('chat:newMessage', debounced);
      socket.off('chat:unreadUpdate', debounced);
    };
  }, [socket, refreshCounts]);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        ...defaultScreenOptions,
        freezeOnBlur: true, // tab đang ẩn thì không render lại theo dữ liệu socket
        tabBarStyle: {
          backgroundColor: '#1e293b',
          borderTopColor: '#334155',
          borderTopWidth: 1,
          height: 56 + insets.bottom, // cộng vùng an toàn (thanh Home / cử chỉ)
          paddingBottom: Math.max(insets.bottom, 8),
          paddingTop: 6,
        },
        tabBarActiveTintColor: '#38bdf8',
        tabBarInactiveTintColor: '#64748b',
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
        tabBarIcon: ({ focused, color }) => {
          const icons = TAB_ICONS[route.name] || { focused: 'help', unfocused: 'help-outline' };
          return <Ionicons name={focused ? icons.focused : icons.unfocused} size={22} color={color} />;
        },
      })}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ title: 'Tổng Quan' }} />
      <Tab.Screen name="ContainersTab" component={ContainerStack} options={{ title: 'Container', headerShown: false }} />
      <Tab.Screen
        name="Alerts"
        component={AlertListScreen}
        options={{
          title: 'Cảnh Báo',
          tabBarBadge: activeAlerts > 0 ? (activeAlerts > 99 ? '99+' : activeAlerts) : undefined,
          tabBarBadgeStyle: { backgroundColor: '#ef4444', color: '#fff', fontSize: 10, fontWeight: 'bold' },
        }}
      />
      <Tab.Screen
        name="ChatTab"
        component={ChatStack}
        options={{
          title: 'Tin Nhắn',
          headerShown: false,
          tabBarBadge: unreadMsg > 0 ? (unreadMsg > 99 ? '99+' : unreadMsg) : undefined,
          tabBarBadgeStyle: { backgroundColor: '#0284c7', color: '#fff', fontSize: 10, fontWeight: 'bold' },
        }}
      />
      <Tab.Screen name="Profile" component={ProfileScreen} options={{ title: 'Tài Khoản' }} />
    </Tab.Navigator>
  );
}