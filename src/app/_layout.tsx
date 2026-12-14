import { Ionicons } from '@expo/vector-icons';
import { useFonts } from 'expo-font';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import { ReadLoopFloatingNav } from '../components/ReadLoopFloatingNav';

import { DialogProvider, Loading } from '../components/connected';
import { RecommendationPrompt } from '../components/recommendation-prompt';
import { ReadLoopProvider, useReadLoop } from '../store';
import { C } from '../ui';

const COLORS = {
  background: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  sage: '#59634F',
  lime: '#B2B995',
  orange: '#D99560',
};

// 공통 프로필 버튼
function ProfileButton() {
  return (
    <Pressable
      style={styles.profileButton}
      accessibilityRole="button"
      accessibilityLabel="마이페이지"
      onPress={() => router.push('/(tabs)/profile')}
    >
      <Ionicons
        name="person-outline"
        size={22}
        color={COLORS.sage}
      />
    </Pressable>
  );
}

// 탭 외부 화면에 적용할 공통 헤더
const commonHeader = {
  headerShown: true,
  headerTransparent: false,
  headerShadowVisible: false,

  headerStyle: {
    backgroundColor: COLORS.background,
  },

  headerTintColor: COLORS.ink,

  headerTitleStyle: {
    color: COLORS.ink,
    fontSize: 18,
    fontWeight: '600' as const,
  },

  headerRight: () => <ProfileButton />,
};

function Routes() {
  const [section, screen]: readonly string[] = useSegments();
  const isHome = section === '(tabs)' && screen === undefined;
  const {
    ready,
    signedIn,
    requiresOnboarding,
    error,
    clearError,
  } = useReadLoop();

  if (!ready) return <Loading />;

  return (
    <View style={[styles.container, !isHome && styles.constrainedContainer]}>

      {/* 오류 안내 */}
      {!!error && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="오류 안내 닫기"
          onPress={clearError}
          style={styles.errorNotice}
        >
          <Text
            accessibilityRole="alert"
            style={styles.errorText}
          >
            {error}　×
          </Text>
        </Pressable>
      )}

      {/* 기존 추천 안내 기능 유지 */}
      {signedIn && !requiresOnboarding && <RecommendationPrompt />}

      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: {
            backgroundColor: COLORS.background,
          },
        }}
      >
        {/* 로그인 전 접근 가능 */}
        <Stack.Screen
          name="index"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="login"
          options={{ headerShown: false }}
        />

        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="onboarding" options={{ headerShown: false }} />
        </Stack.Protected>

        <Stack.Protected guard={signedIn && !requiresOnboarding}>

          {/* 메인 탭의 헤더는 탭 내부에서 관리 */}
          <Stack.Screen
            name="(tabs)"
            options={{
              headerShown: false,
            }}
          />

          {/* 도서 검색 */}
          <Stack.Screen
            name="search"
            options={{
              ...commonHeader,
              title: '도서 검색',
            }}
          />

          {/* AI 독서 기록 분석 */}
          <Stack.Screen
            name="analysis"
            options={{
              ...commonHeader,
              title: '독서 기록 분석',
            }}
          />

          {/* 도서 상세 */}
          <Stack.Screen
            name="book/[id]"
            options={{
              ...commonHeader,
              title: '도서 상세',
            }}
          />

          {/* 탐색 화면 */}
          <Stack.Screen
            name="explore"
            options={{
              ...commonHeader,
              title: '도서 탐색',
            }}
          />

        </Stack.Protected>
      </Stack>

      {signedIn && !requiresOnboarding && <ReadLoopFloatingNav />}
    </View>
  );
}

export default function RootLayout() {
  const [fonts, error] = useFonts({
    CormorantGaramond_500Medium: require(
      '@expo-google-fonts/cormorant-garamond/500Medium/CormorantGaramond_500Medium.ttf'
    ),
    ...Ionicons.font,
  });

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeArea}>

        <StatusBar style="dark" />

        <ReadLoopProvider>
          <DialogProvider>
            {fonts || error ? (
              <Routes />
            ) : (
              <Loading />
            )}
          </DialogProvider>
        </ReadLoopProvider>

      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  container: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    backgroundColor: C.paper,
  },

  constrainedContainer: {
    maxWidth: 560,
  },

  profileButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.card,
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorNotice: {
    padding: 14,
    backgroundColor: '#F2D9CC',
  },

  errorText: {
    color: '#994D42',
    fontSize: 13,
    lineHeight: 20,
  },
});
