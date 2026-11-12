import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        tabBarActiveTintColor: '#C9A77A',
        tabBarInactiveTintColor: '#77736D',

        tabBarStyle: {
          height: 76,
          paddingTop: 6,
          paddingBottom: 8,
          backgroundColor: '#191815',
          borderTopColor: 'rgba(255,255,255,0.12)',
          borderTopWidth: 1,
        },

        tabBarLabelStyle: {
          fontSize: 10,
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: '홈',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={typeof color === 'string' ? color : '#77736D'} />
          ),
        }}
      />

      <Tabs.Screen
        name="library"
        options={{
          title: '내 서재',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="book-outline" size={size} color={typeof color === 'string' ? color : '#77736D'} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: '내 정보',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={typeof color === 'string' ? color : '#77736D'} />
          ),
        }}
      />
    </Tabs>
  );
}
