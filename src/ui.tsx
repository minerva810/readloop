import React from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Book } from './domain';
export const C = {
  paper: '#191815',
  ink: '#E9E1D5',
  muted: '#B2A89B',
  line: '#443A30',
  accent: '#B49370',
  sage: '#A3B49F',
  sageLight: '#2F382E',
  navy: '#C9A77A',
  white: '#29241F',
};
export const serif = 'CormorantGaramond_500Medium';
export function Icon({
  name,
  size = 21,
  color = C.ink,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  size?: number;
  color?: string;
}) {
  return <Ionicons name={name} size={size} color={color} />;
}
export function Button({
  title,
  onPress,
  secondary = false,
  disabled = false,
  loading = false,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  loading?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        s.button,
        secondary && s.secondary,
        (disabled || loading) && { opacity: 0.45 },
        pressed && { opacity: 0.75 },
      ]}
    >
      {loading ? (
        <ActivityIndicator color={secondary ? C.ink : '#191815'} />
      ) : (
        <Text style={[s.buttonText, secondary && { color: C.ink }]}>{title}</Text>
      )}
    </Pressable>
  );
}
export function IconButton({
  name,
  label,
  onPress,
}: {
  name: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={s.iconButton}
    >
      <Icon name={name} />
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 7 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#AAA49B"
        {...props}
        style={[s.input, props.multiline && { height: 155, textAlignVertical: 'top' }, props.style]}
      />
    </View>
  );
}
export function Cover({
  book,
  width = 92,
  height = 134,
}: {
  book: Book;
  width?: number;
  height?: number;
}) {
  const [failedUri, setFailedUri] = React.useState<string | null>(null);
  const frame = { width, height, minWidth: width, maxWidth: width, minHeight: height, maxHeight: height, flexShrink: 0, flexGrow: 0, borderRadius: 4 };
  if (book.thumbnail && failedUri !== book.thumbnail)
    return (
      <Image
        accessibilityLabel={`${book.title} 표지`}
        source={{ uri: book.thumbnail }}
        onError={() => setFailedUri(book.thumbnail)}
        style={[frame, { backgroundColor: '#25211D' }]}
        resizeMode="contain"
      />
    );
  const color = book.color || ['#254B51', '#B96A4A', '#A58F5C', '#3C4D6B'][book.title.length % 4];
  return (
    <View
      accessibilityLabel={`${book.title} 타이포그래피 표지`}
      style={[s.cover, frame, { padding: Math.max(4, width * 0.09), backgroundColor: color }]}
    >
      <View style={s.coverFrame} />
      <View style={s.coverSpine} />
      <Text
        numberOfLines={width < 60 ? 2 : 3}
        ellipsizeMode="tail"
        maxFontSizeMultiplier={1.15}
        style={{
          fontSize: Math.max(9, Math.min(16, width * 0.12)),
          color: '#F7E7C3',
          textAlign: 'center',
          lineHeight: Math.max(13, Math.min(24, width * 0.18)),
          flexShrink: 1,
        }}
      >
        {book.title}
      </Text>
      <View
        style={{
          width: width * 0.25,
          height: width * 0.25,
          flexShrink: 0,
          borderWidth: 1,
          borderColor: '#E7D3A177',
          borderRadius: width,
          alignItems: 'center',
          justifyContent: 'center',
          marginVertical: height * 0.055,
        }}
      >
        <Text maxFontSizeMultiplier={1} style={{ color: '#E7D3A1', fontSize: width * 0.15 }}>✦</Text>
      </View>
      {width >= 80 && <Text
        numberOfLines={2}
        maxFontSizeMultiplier={1.15}
        style={{
          fontSize: Math.max(10, width * 0.07),
          lineHeight: 15,
          color: '#F7E7C3',
          textAlign: 'center',
        }}
      >
        {book.author || '저자 정보 없음'}
      </Text>}
    </View>
  );
}
export function Progress({ value, color = C.sage }: { value: number; color?: string }) {
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(Math.max(0, Math.min(1, value)) * 100),
      }}
      style={s.progress}
    >
      <View
        style={{
          height: 3,
          width: `${Math.max(0, Math.min(1, value)) * 100}%`,
          backgroundColor: color,
          borderRadius: 5,
        }}
      />
    </View>
  );
}
export function Section({
  label,
  detail,
  action,
  onPress,
}: {
  label: string;
  detail?: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={[s.row, { marginTop: 25, marginBottom: 13 }]}>
      <View style={[s.row, { justifyContent: 'flex-start', gap: 8, flex: 1 }]}>
        <Text style={s.eyebrow}>{label}</Text>
        {detail && (
          <Text style={{ fontFamily: serif, fontSize: 18, color: C.muted, fontStyle: 'italic' }}>
            {detail}
          </Text>
        )}
      </View>
      {action && (
        <Pressable
          accessibilityRole="button"
          onPress={onPress}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={s.link}>{action} ›</Text>
        </Pressable>
      )}
    </View>
  );
}
export function Empty({
  title,
  body,
  action,
  onPress,
}: {
  title: string;
  body: string;
  action?: string;
  onPress?: () => void;
}) {
  return (
    <View style={[s.card, { alignItems: 'center', padding: 28, gap: 13 }]}>
      <Icon name="book-outline" size={32} color={C.sage} />
      <Text style={s.subtitle}>{title}</Text>
      <Text style={[s.body, { textAlign: 'center' }]}>{body}</Text>
      {action && <Button title={action} onPress={onPress!} />}
    </View>
  );
}
export const s = StyleSheet.create({
  page: { paddingHorizontal: 24, paddingBottom: 28 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: serif, fontSize: 36, color: C.ink, lineHeight: 42 },
  subtitle: { fontFamily: serif, fontSize: 23, color: C.ink },
  body: { fontSize: 13, color: C.muted, lineHeight: 21 },
  small: { fontSize: 11, color: C.muted, lineHeight: 17 },
  label: { fontSize: 12, color: C.ink, fontWeight: '500' },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.6, color: C.ink },
  link: { fontSize: 10, fontWeight: '600', letterSpacing: 0.5, color: C.accent },
  card: {
    backgroundColor: C.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.line,
    padding: 16,
  },
  input: {
    backgroundColor: C.white,
    borderColor: C.line,
    borderWidth: 1,
    borderRadius: 10,
    padding: 13,
    fontSize: 14,
    color: C.ink,
    minHeight: 48,
  },
  button: {
    backgroundColor: C.accent,
    borderRadius: 28,
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: { backgroundColor: '#352D26' },
  buttonText: { color: '#191815', fontSize: 13, fontWeight: '600' },
  iconButton: {
    height: 44,
    width: 44,
    borderRadius: 24,
    backgroundColor: '#352D26',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pill: {
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 20,
    backgroundColor: '#352D26',
    minHeight: 38,
    justifyContent: 'center',
  },
  pillText: { fontSize: 11, color: C.muted },
  progress: { height: 3, backgroundColor: '#443A30', borderRadius: 5, overflow: 'hidden' },
  cover: {
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
    overflow: 'hidden',
    boxShadow: '2px 5px 8px #00000018',
  },
  coverFrame: {
    position: 'absolute',
    top: 6,
    left: 7,
    right: 6,
    bottom: 6,
    borderWidth: 1,
    borderColor: '#E7D3A166',
  },
  coverSpine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 5,
    backgroundColor: '#00000020',
  },
});
