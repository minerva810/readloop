import { Tabs } from 'expo-router';

// 하단 바는 src/components/ReadLoopFloatingNav.tsx 한 곳에서만 렌더링합니다.
export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
      tabBar={() => null}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="library" />
      <Tabs.Screen name="record" />
      <Tabs.Screen name="recommendations" />
      <Tabs.Screen name="profile" />
      <Tabs.Screen name="portfolio"/>
    </Tabs>
  );
}
