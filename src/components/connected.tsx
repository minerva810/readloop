import React, { createContext, useContext, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useReadLoop } from '../store';
import { Button, C, Icon, s } from '../ui';
type Prompt = { title: string; message: string; confirm?: string; action?: () => Promise<unknown> };
const DialogContext = createContext<(prompt: Prompt) => void>(() => {});
export const useDialog = () => useContext(DialogContext);
export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return (
    <DialogContext.Provider
      value={(value) => {
        setError('');
        setPrompt(value);
      }}
    >
      {children}
      <Modal
        visible={!!prompt}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!pending) setPrompt(null);
        }}
      >
        <View
          style={{ flex: 1, backgroundColor: '#000000AA', justifyContent: 'center', padding: 24 }}
        >
          <View
            accessibilityViewIsModal
            style={[
              s.card,
              { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 18, padding: 24 },
            ]}
          >
            <Icon name="book-outline" color={C.accent} size={28} />
            <Text accessibilityRole="header" style={s.subtitle}>
              {prompt?.title}
            </Text>
            <Text style={s.body}>{prompt?.message}</Text>
            {!!error && <Notice text={error} />}
            {prompt?.action && (
              <Button
                title={prompt.confirm || '확인'}
                loading={pending}
                onPress={async () => {
                  setPending(true);
                  setError('');
                  try {
                    await prompt.action?.();
                    setPrompt(null);
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setPending(false);
                  }
                }}
              />
            )}
            <Button
              secondary
              disabled={pending}
              title={prompt?.action ? '취소' : '닫기'}
              onPress={() => setPrompt(null)}
            />
          </View>
        </View>
      </Modal>
    </DialogContext.Provider>
  );
}
export function Notice({ text }: { text: string }) {
  if (!text) return null;
  return (
    <View accessibilityRole="alert" style={[s.card, { borderColor: C.accent, marginVertical: 10 }]}>
      <Text style={[s.body, { color: C.ink }]}>{text}</Text>
    </View>
  );
}
export function Screen({
  title,
  subtitle,
  children,
  back = true,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  back?: boolean;
}) {
  const { refresh } = useReadLoop();
  const [refreshing, setRefreshing] = useState(false);
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: C.paper }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 22, paddingBottom: 48, gap: 16 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={C.accent}
            onRefresh={async () => {
              setRefreshing(true);
              try {
                await refresh();
              } finally {
                setRefreshing(false);
              }
            }}
          />
        }
      >
        {back && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="뒤로"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))}
            style={{ width: 44, height: 44, justifyContent: 'center' }}
          >
            <Icon name="arrow-back" />
          </Pressable>
        )}
        <Text style={s.eyebrow}>리드루프 · 읽고, 기록하고, 다시 만나요</Text>
        <Text style={s.title}>{title}</Text>
        {!!subtitle && <Text style={s.body}>{subtitle}</Text>}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
export function Loading() {
  return (
    <View style={{ flex: 1, backgroundColor: C.paper, justifyContent: 'center' }}>
      <ActivityIndicator color={C.accent} />
    </View>
  );
}
