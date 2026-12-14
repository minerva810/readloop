import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function ProfileButton() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="마이페이지"
      onPress={() => {
        console.log('마이페이지 버튼 클릭');
        router.push('/(tabs)/profile');
      }}
      style={({ pressed }) => [s.button, pressed && { opacity: 0.65 }]}
      hitSlop={4}
    >
      <Ionicons name="person-outline" color="#59634F" size={22} />
    </Pressable>
  );
}

export function ProfileTopBar() {
  return (
    <SafeAreaView edges={['top']} style={s.safe}>
      <View style={s.header}>
        <Text style={s.brand}>ReadLoop</Text>
        <ProfileButton />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  scrollHeader: { width: '100%', minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'transparent' },
  safe: { backgroundColor: '#F5E9D8' },
  header: { width: '100%', maxWidth: 430, alignSelf: 'center', minHeight: 54,
    paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { color: '#89654C', fontSize: 13, fontWeight: '700' },
  button: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFF9F0',
    borderWidth: 1, borderColor: '#E5D5C5', alignItems: 'center', justifyContent: 'center' },
});


/**
 * Transparent header rendered INSIDE each screen's ScrollView.
 * It moves with the screen's content and does not cover the wallpaper.
 */
export function ScrollableProfileTopBar() {
  return (
    <View style={s.scrollHeader}>
      <Text style={s.brand}>ReadLoop</Text>
      <ProfileButton />
    </View>
  );
}
