import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
  type LayoutChangeEvent,
} from 'react-native';

import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { useReadLoop } from '../../store';

const COLORS = {
  cream: '#F5E9D8',
  ink: '#493326',
};

const CANVAS_ASPECT_RATIO = 852 / 1846;
const DESKTOP_MIN_WIDTH = 720;
const MAX_DESKTOP_CANVAS_WIDTH = 430;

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

function HomeIllustration({ fox }: { fox: ImageSourcePropType }) {
  return [background, bookshelf, diary, fox].map((source, index) => (
    <Image
      key={index}
      source={source}
      style={styles.fullImage}
      pointerEvents="none"
      resizeMode="stretch"
    />
  ));
}

export default function HomeScreen() {
  const { snapshot } = useReadLoop();
  const [{ width, height }, setViewport] = useState({ width: 0, height: 0 });
  const desktop = Platform.OS === 'web' && width >= DESKTOP_MIN_WIDTH;
  const homeWidth = desktop
    ? Math.min(height * CANVAS_ASPECT_RATIO, MAX_DESKTOP_CANVAS_WIDTH)
    : width;
  const homeHeight = desktop ? homeWidth / CANVAS_ASPECT_RATIO : height;
  const canvasWidth = desktop ? homeWidth : Math.max(width, height * CANVAS_ASPECT_RATIO);
  const canvasHeight = canvasWidth / CANVAS_ASPECT_RATIO;
  const compact = homeHeight < 550;

  function measureViewport(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setViewport({ width, height });
  }

  const displayName = snapshot.profile?.name?.trim() || '독서 친구';

  // 독서 기록 수에 따른 여우 성장 단계
  const recordCount = snapshot.reflections.length;

  const foxLevel = Math.min(getFoxLevel(recordCount), foxImages.length - 1);
  const fox = foxImages[foxLevel];

  return (
    <View style={styles.screen} onLayout={measureViewport}>
      {width > 0 && height > 0 && (
        <View style={[styles.home, { width: homeWidth, height: homeHeight }]}>
          <View
            pointerEvents="box-none"
            style={[
              styles.canvas,
              {
                width: canvasWidth,
                height: canvasHeight,
                left: (homeWidth - canvasWidth) / 2,
                top: (homeHeight - canvasHeight) / 2,
              },
            ]}
          >
            <HomeIllustration fox={fox} />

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
          </View>

          <View style={styles.homeTopBar}>
            <ScrollableProfileTopBar />
            <View style={styles.greetingContainer}>
              <Text style={styles.greeting}>안녕하세요!</Text>
              <Text style={styles.userName} numberOfLines={1}>
                {displayName}님 📖
              </Text>
            </View>
          </View>

          {/* 내 서재 버튼 */}
          <Pressable
            style={[styles.actionLabel, compact && styles.compactLabel, styles.bookshelfLabel]}
            onPress={() => router.navigate('/(tabs)/library')}
          >
            <Text style={[styles.actionText, compact && styles.compactActionText]}>내 서재</Text>
            <Ionicons name="chevron-forward" size={13} color={COLORS.ink} />
          </Pressable>

          {/* 독서 기록 버튼 */}
          <Pressable
            style={[
              styles.actionLabel,
              compact && styles.compactLabel,
              styles.diaryLabel,
              compact && styles.compactDiaryLabel,
            ]}
            onPress={() => router.navigate('/(tabs)/record')}
          >
            <Text style={[styles.actionText, compact && styles.compactActionText]}>독서 기록</Text>
            <Ionicons name="chevron-forward" size={13} color={COLORS.ink} />
          </Pressable>

          {/* 추천 버튼 */}
          <Pressable
            style={[
              styles.actionLabel,
              compact && styles.compactLabel,
              styles.foxLabel,
              desktop ? styles.desktopFoxLabel : styles.mobileFoxLabel,
            ]}
            onPress={() => router.navigate('/(tabs)/recommendations')}
          >
            <Text style={[styles.actionText, compact && styles.compactActionText]}>추천 보기</Text>
            <Ionicons name="chevron-forward" size={13} color={COLORS.ink} />
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    backgroundColor: COLORS.cream,
  },

  home: {
    position: 'relative',
    overflow: 'hidden',
  },

  canvas: {
    position: 'absolute',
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
    top: '2%',
    left: '6%',
    right: '6%',
    zIndex: 10,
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
    maxWidth: '100%',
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

  compactLabel: {
    minWidth: 0,
    minHeight: 32,
    paddingHorizontal: 10,
    gap: 5,
  },

  compactDiaryLabel: {
    top: '63%',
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
    right: '20%',
  },

  desktopFoxLabel: {
    top: '84%',
  },

  mobileFoxLabel: {
    bottom: '10%',
  },

  compactActionText: {
    fontSize: 12,
  },

  actionText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.ink,
  },
});
