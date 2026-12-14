import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

const COLOR = {
  active: '#59634F',
  inactive: '#89654C',
  ink: '#493326',
};

const MENU = [
  { name: 'index', label: '홈', icon: 'home-outline', activeIcon: 'home', route: '/(tabs)' },
  {
    name: 'library',
    label: '서재',
    icon: 'library-outline',
    activeIcon: 'library',
    route: '/(tabs)/library',
  },
  {
    name: 'record',
    label: '독서기록',
    icon: 'reader-outline',
    activeIcon: 'reader',
    route: '/(tabs)/record',
  },
  {
    name: 'recommendations',
    label: '도서추천',
    icon: 'sparkles-outline',
    activeIcon: 'sparkles',
    route: '/(tabs)/recommendations',
  },
] as const;

type TabName = (typeof MENU)[number]['name'];

function selectedTab(pathname: string): TabName | null {
  if (pathname === '/library' || pathname === '/search') return 'library';
  if (
    pathname === '/record' ||
    pathname === '/analysis' ||
    pathname === '/portfolio' ||
    pathname.startsWith('/book/')
  )
    return 'record';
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
      <View style={styles.bar}>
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
              <View style={styles.iconContainer}>
                {/* Android에서 탭 전환 시 부모의 모서리 클리핑에 의존하지 않도록 합니다. */}
                <Image
                  accessible={false}
                  pointerEvents="none"
                  source={require('../../assets/images/tab-highlight.png')}
                  fadeDuration={0}
                  style={[styles.highlight, !focused && styles.hidden]}
                />
                <Ionicons
                  name={focused ? item.activeIcon : item.icon}
                  size={24}
                  color={focused ? COLOR.active : COLOR.inactive}
                />
              </View>
              <Text style={[styles.label, focused && styles.activeLabel]}>{item.label}</Text>
            </Pressable>
          );
        })}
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
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    borderRadius: 26,
    borderWidth: 1,
    borderColor: '#FFF9F0',
    backgroundColor: '#FAF0E3',
    paddingVertical: 9,
    shadowColor: COLOR.ink,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
    elevation: 8,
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlight: {
    position: 'absolute',
    width: 48,
    height: 35,
  },
  hidden: { opacity: 0 },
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
