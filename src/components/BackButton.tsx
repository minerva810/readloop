
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

type BackButtonProps = {
  onPress?: () => void;
};

export default function BackButton({
  onPress,
}: BackButtonProps) {
  return (
    <Pressable
      onPress={onPress ?? (() => router.back())}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel="뒤로 가기"
      hitSlop={8}
    >
      <Ionicons
        name="chevron-back"
        size={26}
        color="#59634F"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    backgroundColor: 'transparent',
    borderWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
