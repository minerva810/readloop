
import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { Notice } from '../components/connected';
import { WallpaperScreen } from '../components/WallpaperScreen';
import { useReadLoop } from '../store';
import { Button, C, Field } from '../ui';


export default function LoginScreen() {
  const { authenticate, enterDemo, signedIn } = useReadLoop();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');

  async function submit() {
    setPending(true);
    setMessage('');

    try {
      const notice = await authenticate(email, password, signup);

      if (notice) {
        setMessage(notice);
      } else {
        router.replace(signup ? '/onboarding' : '/(tabs)');
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function demoLogin() {
    setPending(true);
    setMessage('');

    try {
      await enterDemo();
      router.replace('/(tabs)');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <WallpaperScreen>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* 상단 헤더 */}
          <View style={styles.topLabel}>
            <Text style={styles.topLabelText}>RL · login · 로그인</Text>
          </View>

          {/* 로고 및 소개 */}
          <View style={styles.intro}>
            <Text style={styles.logo}>ReadLoop</Text>

            <Text style={styles.heading}>
              한 권의 책에서 시작되는
              {'\n'}
              나만의 독서 이야기
            </Text>

            <Text style={styles.description}>
              기록하고, 취향을 발견하고, 다음 책을 만나보세요.
            </Text>
          </View>

          {/* 로그인 폼 */}
          <View style={styles.formCard}>
            <Text style={styles.formTitle}>
              {signup ? '나의 독서 여정을 시작해요' : '로그인'}
            </Text>

            <View style={styles.fields}>
              <Field
                label="이메일"
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                autoComplete="email"
              />

              <Field
                label="비밀번호"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoComplete={signup ? 'new-password' : 'current-password'}
                onSubmitEditing={() => !pending && void submit()}
              />
            </View>

            <Notice text={message} />

            <View style={styles.buttons}>
              <Button
                title={signup ? '회원가입' : '로그인'}
                loading={pending}
                onPress={() => void submit()}
              />

              <Button
                secondary
                title={
                  signup
                    ? '기존 계정으로 로그인'
                    : '이메일로 회원가입'
                }
                disabled={pending}
                onPress={() => {
                  setSignup(!signup);
                  setMessage('');
                }}
              />

              <Button
                secondary
                title="데모로 먼저 둘러보기"
                disabled={pending}
                onPress={() => void demoLogin()}
              />

              {signedIn && (
                <Button
                  secondary
                  title="내 서재로 돌아가기"
                  onPress={() => router.replace('/(tabs)')}
                />
              )}
            </View>

            <Text style={styles.helper}>
              데모는 기기에만 저장됩니다. 실제 계정으로 로그인하면
              기존 기록을 이어서 볼 수 있어요.
            </Text>
          </View>

          {/* 하단 문구 */}
          <Text style={styles.footer}>
            오늘의 기록이 내일의 취향이 됩니다.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </WallpaperScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 30,
  },

  topLabel: {
    marginBottom: 34,
  },

  topLabelText: {
    fontSize: 11,
    color: C.muted,
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  intro: {
    marginBottom: 28,
  },

  logo: {
    fontSize: 29,
    fontWeight: '800',
    color: C.ink,
    letterSpacing: -0.8,
    marginBottom: 18,
  },

  heading: {
    fontSize: 22,
    fontWeight: '700',
    color: C.ink,
    lineHeight: 32,
    marginBottom: 9,
  },

  description: {
    fontSize: 12,
    color: C.muted,
    lineHeight: 19,
  },

  formCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 249, 240, 0.96)',
    borderRadius: 18,
    padding: 19,
    gap: 15,
    borderWidth: 1,
    borderColor: 'rgba(178, 185, 149, 0.35)',
  },

  formTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: C.ink,
    marginBottom: 2,
  },

  fields: {
    gap: 13,
  },

  buttons: {
    gap: 9,
  },

  helper: {
    fontSize: 10,
    color: C.muted,
    lineHeight: 16,
    marginTop: 2,
  },

  footer: {
    fontSize: 11,
    color: C.muted,
    textAlign: 'center',
    marginTop: 30,
    marginBottom: 12,
  },
});
