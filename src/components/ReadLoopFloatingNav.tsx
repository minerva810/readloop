import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';


const COLOR = {
  active: '#59634F',
  inactive: '#89654C',
  selected: '#E0E3D2',
  ink: '#493326',
};

const MENU = [
  { name: 'index', label: '홈', icon: 'home-outline', activeIcon: 'home', route: '/(tabs)' },
  { name: 'library', label: '서재', icon: 'library-outline', activeIcon: 'library', route: '/(tabs)/library' },
  { name: 'record', label: '독서기록', icon: 'reader-outline', activeIcon: 'reader', route: '/(tabs)/record' },
  { name: 'recommendations', label: '도서추천', icon: 'sparkles-outline', activeIcon: 'sparkles', route: '/(tabs)/recommendations' },
] as const;

type TabName = (typeof MENU)[number]['name'];

function selectedTab(pathname: string): TabName | null {
  if (pathname === '/library' || pathname === '/search') return 'library';
  if (pathname === '/record' || pathname === '/analysis' || pathname === '/portfolio' || pathname.startsWith('/book/')) return 'record';
  if (pathname === '/recommendations' || pathname === '/explore') return 'recommendations';
  return null;
}

export function ReadLoopFloatingNav() {
  // Expo Router는 경로 그룹 (tabs)을 보통 제거하지만, 두 형태 모두 대응합니다.
  const pathname = usePathname().replace(/^\/\(tabs\)/, '') || '/';

  // 로그인·초기 설정·홈 화면에서는 표시하지 않습니다.
  if (
    pathname === '/' ||
    pathname === '/index' ||
    pathname === '/login' ||
    pathname === '/onboarding'
  ) {
    return null;
  }

  const current = selectedTab(pathname);

  return (
    <View pointerEvents="box-none" style={styles.position}>
      <View style={styles.shadow}>
        <BlurView intensity={55} tint="light" style={styles.bar}>
          {MENU.map((item) => {
            const focused = current === item.name;
            return (
              <Pressable
                key={item.name}
                style={styles.tabItem}
                accessibilityRole="button"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={`${item.label} 화면으로 이동`}
                onPress={() => router.navigate(item.route)}
              >
                <View style={[styles.iconContainer, focused && styles.activeIcon]}>
                  <Ionicons
                    name={focused ? item.activeIcon : item.icon}
                    size={24}
                    color={focused ? COLOR.active : COLOR.inactive}
                  />
                </View>
                <Text style={[styles.label, focused && styles.activeLabel]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </BlurView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  position: {
    position: 'absolute',
    bottom: 12,
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    paddingHorizontal: 16,
    zIndex: 1000,
    elevation: 12,
  },
  shadow: {
    borderRadius: 26,
    backgroundColor: 'transparent',
    shadowColor: COLOR.ink,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 8,
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.65)',
    backgroundColor: 'rgba(255,249,240,0.30)',
    paddingVertical: 9,
    overflow: 'hidden',
  },
  tabItem: {
    flex: 1,
    minHeight: 55,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  iconContainer: {
    width: 48,
    height: 35,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeIcon: {
    backgroundColor: COLOR.selected,
  },
  label: {
    fontSize: 11,
    color: COLOR.inactive,
    fontWeight: '500',
  },
  activeLabel: {
    color: COLOR.active,
    fontWeight: '700',
  },
});
