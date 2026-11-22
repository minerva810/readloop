
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { useReadLoop } from '../../store';

const COLORS = {
  cream: '#F5E9D8',
  ink: '#493326',
  brown: '#89654C',
  white: '#FFF9F0',
};

const background = require('../../../assets/images/background.png');
const bookshelf = require('../../../assets/images/bookshelf.png');
const diary = require('../../../assets/images/diary.png');

const foxImages = [
  require('../../../assets/images/fox/fox_1.png'),
  require('../../../assets/images/fox/fox_2.png'),
  require('../../../assets/images/fox/fox_3.png'),
];

function getFoxLevel(count: number) {
  if (count >= 365) return 4;
  if (count >= 90) return 3;
  if (count >= 30) return 2;
  if (count >= 7) return 1;
  return 0;
}

export default function HomeScreen() {
  const { snapshot } = useReadLoop();

  const displayName =
    snapshot.profile?.name?.trim() || '독서 친구';

  // 독서 기록 수에 따른 여우 성장 단계
  const recordCount = snapshot.reflections.length;

  const foxLevel = Math.min(
    getFoxLevel(recordCount),
    foxImages.length - 1
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.canvas}>

        {/* 배경 이미지 */}
        <Image
          source={background}
          style={styles.fullImage}
          resizeMode="stretch"
        />

        {/* 책장 이미지 */}
        <Image
          source={bookshelf}
          style={styles.fullImage}
          resizeMode="stretch"
        />

        {/* 다이어리 이미지 */}
        <Image
          source={diary}
          style={styles.fullImage}
          resizeMode="stretch"
        />

        {/* 여우 이미지 */}
        <Image
          source={foxImages[foxLevel]}
          style={styles.fullImage}
          resizeMode="stretch"
        />

        {/* 공통 상단바 */}
        <View style={styles.homeTopBar}>
          <ScrollableProfileTopBar />
        </View>

        {/* 상단 인사말 */}
        <View style={styles.header}>
          <View style={styles.greetingContainer}>
            <Text style={styles.greeting}>
              안녕하세요!
            </Text>

            <Text style={styles.userName}>
              {displayName}님 📖
            </Text>
          </View>
        </View>

        {/* 책장 터치 영역 */}
        <Pressable
          style={styles.bookshelfTouch}
          onPress={() => router.navigate('/(tabs)/library')}
          accessibilityRole="button"
          accessibilityLabel="내 서재"
        />

        {/* 다이어리 터치 영역 */}
        <Pressable
          style={styles.diaryTouch}
          onPress={() => router.navigate('/(tabs)/record')}
          accessibilityRole="button"
          accessibilityLabel="독서 기록"
        />

        {/* 여우 터치 영역 */}
        <Pressable
          style={styles.foxTouch}
          onPress={() => router.push('/(tabs)/recommendations')}
          accessibilityRole="button"
          accessibilityLabel="추천 보기"
        />

        {/* 내 서재 버튼 */}
        <Pressable
          style={[styles.actionLabel, styles.bookshelfLabel]}
          onPress={() => router.navigate('/(tabs)/library')}
        >
          <Text style={styles.actionText}>내 서재</Text>
          <Ionicons
            name="chevron-forward"
            size={13}
            color={COLORS.ink}
          />
        </Pressable>

        {/* 독서 기록 버튼 */}
        <Pressable
          style={[styles.actionLabel, styles.diaryLabel]}
          onPress={() => router.navigate('/(tabs)/record')}
        >
          <Text style={styles.actionText}>독서 기록</Text>
          <Ionicons
            name="chevron-forward"
            size={13}
            color={COLORS.ink}
          />
        </Pressable>

        {/* 추천 버튼 */}
        <Pressable
          style={[styles.actionLabel, styles.foxLabel]}
          onPress={() => router.navigate('/(tabs)/recommendations')}
        >
          <Text style={styles.actionText}>추천 보기</Text>
          <Ionicons
            name="chevron-forward"
            size={13}
            color={COLORS.ink}
          />
        </Pressable>

      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.cream,
  },

  scrollContent: {
    alignItems: 'center',
  },

  // 원본 852 × 1846 비율 유지
  canvas: {
    width: '100%',
    maxWidth: 430,
    aspectRatio: 852 / 1846,
    position: 'relative',
    overflow: 'hidden',
  },

  // 모든 이미지를 동일한 크기로 겹침
  fullImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },

  // 다른 탭과 동일한 공통 상단바
  homeTopBar: {
    position: 'absolute',
    top: 16,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingHorizontal:20,
  },

  // 인사말 위치
  header: {
    position: 'absolute',
    top: '8%',
    left: '6%',
    right: '6%',
    alignItems: 'flex-start',
    zIndex: 5,
  },

  greetingContainer: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 4,
  },

  greeting: {
    fontSize: 16,
    lineHeight: 24,
    color: COLORS.ink,
    fontWeight: '500',
  },

  userName: {
    fontSize: 22,
    lineHeight: 30,
    color: COLORS.ink,
    fontWeight: '700',
  },

  // 책장 터치 영역
  bookshelfTouch: {
    position: 'absolute',
    left: '65%',
    top: '24%',
    width: '35%',
    height: '45%',
  },

  // 다이어리 터치 영역
  diaryTouch: {
    position: 'absolute',
    left: '0%',
    top: '64%',
    width: '62%',
    height: '20%',
  },

  // 여우 터치 영역
  foxTouch: {
    position: 'absolute',
    left: '20%',
    top: '78%',
    width: '80%',
    height: '13%',
  },

  // 하단 기능 라벨 공통 스타일
  actionLabel: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,

    minWidth: 112,
    minHeight: 40,
    paddingHorizontal: 17,

    borderRadius: 24,

    backgroundColor: 'rgba(255, 249, 240, 0.65)',

    borderWidth: 1,
    borderColor: 'rgba(137, 101, 76, 0.75)',
  },

  bookshelfLabel: {
    top: '53%',
    right: '9%',
  },

  diaryLabel: {
    top: '61%',
    left: '8%',
  },

  foxLabel: {
    top: '84%',
    right: '20%',
  },

  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
