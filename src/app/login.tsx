import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useReadLoop } from '../store';
import { Button, Field, s } from '../ui';
import { Notice } from '../components/connected';
export default function LoginScreen() {
  const { authenticate, enterDemo, signedIn } = useReadLoop();
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [signup, setSignup] = useState(false),
    [pending, setPending] = useState(false),
    [message, setMessage] = useState('');
  async function submit() {
    setPending(true);
    setMessage('');
    try {
      const notice = await authenticate(email, password, signup);
      if (notice) setMessage(notice);
      else router.replace(signup ? '/onboarding' : '/(tabs)');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.logoContainer}>
          <View style={styles.logoIcon}>
            <Ionicons name="book-outline" size={32} color="#F4EDE4" />
          </View>
          <Text style={styles.logo}>ReadLoop</Text>
          <Text style={styles.subtitle}>나만의 독서 기록을 시작해 보세요.</Text>
        </View>
        <View style={[styles.form, { gap: 14 }]}>
          <Text style={styles.heading}>{signup ? '독서 여정의 시작' : '다시 만나요'}</Text>
          <Text style={styles.description}>기록이 쌓일수록 나를 닮아가는 서재.</Text>
          <Field
            label="이메일"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
          />
          <Field
            label="비밀번호 · 8자 이상"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={signup ? 'new-password' : 'current-password'}
            onSubmitEditing={() => !pending && void submit()}
          />
          <Notice text={message} />
          <Button
            title={signup ? '회원가입' : '로그인'}
            loading={pending}
            onPress={() => void submit()}
          />
          <Button
            secondary
            title={signup ? '기존 계정으로 로그인' : '처음 오셨나요? 회원가입'}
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
            onPress={async () => {
              setPending(true);
              try {
                await enterDemo();
                router.replace('/(tabs)');
              } catch (e) {
                setMessage((e as Error).message);
              } finally {
                setPending(false);
              }
            }}
          />
          {signedIn && (
            <Button
              secondary
              title="내 서재로 돌아가기"
              onPress={() => router.replace('/(tabs)')}
            />
          )}
          <Text style={s.small}>
            데모는 기기에만 저장됩니다. 실제 계정으로 로그인하면 기존 기록을 이어서 볼 수 있어요.
          </Text>
        </View>
        <Text style={styles.footer}>오늘의 기록이 내일의 취향이 됩니다.</Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
  },
  logoContainer: {
    alignItems: 'center',
    marginBottom: 42,
  },
  logoIcon: {
    width: 64,
    height: 64,
    borderRadius: 22,
    backgroundColor: '#93664F',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  logo: {
    fontSize: 30,
    fontWeight: '700',
    color: '#E9E1D5',
    letterSpacing: -0.8,
  },
  subtitle: {
    fontSize: 14,
    color: '#A69D91',
    marginTop: 8,
  },
  form: {
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
  },
  heading: {
    fontSize: 25,
    fontWeight: '700',
    color: '#E9E1D5',
    marginBottom: 8,
  },
  description: {
    fontSize: 14,
    color: '#A69D91',
    lineHeight: 21,
    marginBottom: 28,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#DDD5CA',
    marginBottom: 9,
  },
  input: {
    height: 52,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
    borderRadius: 12,
    backgroundColor: '#29241F',
    paddingHorizontal: 15,
    fontSize: 15,
    color: '#E9E1D5',
    marginBottom: 20,
  },
  loginButton: {
    height: 54,
    borderRadius: 14,
    backgroundColor: '#93664F',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    marginTop: 8,
  },
  buttonPressed: {
    opacity: 0.8,
  },
  loginButtonText: {
    color: '#F4EDE4',
    fontSize: 16,
    fontWeight: '700',
  },
  signupRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 24,
  },
  signupText: {
    fontSize: 13,
    color: '#8F887D',
  },
  signupButton: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B49370',
  },
  footer: {
    textAlign: 'center',
    fontSize: 12,
    color: '#77716A',
    marginTop: 44,
  },
});
