import React from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ReadLoopProvider, useReadLoop } from '../store';
import { DialogProvider, Loading } from '../components/connected';
import { C, s } from '../ui';
import { RecommendationPrompt } from '../components/recommendation-prompt';
function Routes() {
  const { ready, signedIn, demo, error, clearError } = useReadLoop();
  if (!ready) return <Loading />;
  return (
    <View
      style={{
        flex: 1,
        width: '100%',
        maxWidth: 560,
        alignSelf: 'center',
        backgroundColor: C.paper,
      }}
    >
      {demo && (
        <Text style={[s.small, { padding: 8, textAlign: 'center', backgroundColor: '#352D26' }]}>
          체험 모드 · 이 기기에만 저장돼요
        </Text>
      )}
      {!!error && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="오류 안내 닫기"
          onPress={clearError}
          style={{ padding: 14, backgroundColor: '#493629' }}
        >
          <Text accessibilityRole="alert" style={{ color: C.ink }}>
            {error}　×
          </Text>
        </Pressable>
      )}
      <RecommendationPrompt />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.paper } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="onboarding" />
          <Stack.Screen name="search" />
          <Stack.Screen name="analysis" />
          <Stack.Screen name="recommendations" />
          <Stack.Screen name="book/[id]" />
        </Stack.Protected>
      </Stack>
    </View>
  );
}
export default function RootLayout() {
  const [fonts, error] = useFonts({
    CormorantGaramond_500Medium: require('@expo-google-fonts/cormorant-garamond/500Medium/CormorantGaramond_500Medium.ttf'),
  });
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#12110F' }}>
        <StatusBar style="light" />
        <ReadLoopProvider>
          <DialogProvider>{fonts || error ? <Routes /> : <Loading />}</DialogProvider>
        </ReadLoopProvider>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
