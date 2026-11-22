import { Ionicons } from '@expo/vector-icons';
import { useMemo, useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Snapshot } from '../domain';
import { achievementImages } from './achievement-images';
import { getAchievementProgress, type AchievementProgress, type AchievementId } from './achievements';

const C = {
  paper: '#F5E9D8', card: '#FFF9F0', ink: '#493326', muted: '#89654C',
  sage: '#59634F', sageLight: '#E0E3D2', orange: '#D99560', line: '#E5D5C5',
};

function BadgeArt({ badge, large = false }: { badge: AchievementProgress; large?: boolean }) {
  const image = achievementImages[badge.id];
  return (
    <View style={[s.artWrap, large && s.largeArtWrap, !badge.unlocked && s.artLocked]}>
      <View style={[s.artCircle, large && s.largeArtCircle, badge.unlocked ? s.artUnlocked : s.artUnavailable]}>
        {image ? (
          <Image source={image} resizeMode="contain" style={large ? s.largeImage : s.image} />
        ) : (
          <Ionicons name={badge.icon} size={large ? 55 : 35} color={badge.unlocked ? C.sage : '#A9A89B'} />
        )}
      </View>
      {!badge.unlocked && (
        <View style={[s.lockBubble, large && s.largeLockBubble]}>
          <Ionicons name="lock-closed" size={large ? 15 : 11} color={C.muted} />
        </View>
      )}
    </View>
  );
}

export function AchievementSection({ snapshot }: { snapshot: Snapshot }) {
  const badges = useMemo(() => getAchievementProgress(snapshot), [snapshot]);
  const [selectedId, setSelectedId] = useState<AchievementId | null>(null);
  const selected = badges.find((badge) => badge.id === selectedId);
  const earned = badges.filter((badge) => badge.unlocked).length;
  const overall = badges.length ? earned / badges.length : 0;

  return (
    <View style={s.section}>
      <View style={s.sectionHeading}>
        <View style={s.headingCopy}>
          <Text style={s.eyebrow}>READING ACHIEVEMENTS</Text>
          <Text style={s.title}>나의 업적 배지</Text>
          <Text style={s.subtitle}>읽고 기록하며 모은 작은 성취들</Text>
        </View>
        <View style={s.counter}>
          <Ionicons name="ribbon-outline" size={16} color={C.sage} />
          <Text style={s.counterText}>{earned} / {badges.length}</Text>
        </View>
      </View>

      <View style={s.track} accessibilityLabel={`획득한 업적 ${earned}개, 전체 ${badges.length}개`}>
        <View style={[s.fill, { width: `${Math.round(overall * 100)}%` as `${number}%` }]} />
      </View>

      <View style={s.grid}>
        {badges.map((badge) => (
          <Pressable
            key={badge.id}
            onPress={() => setSelectedId(badge.id)}
            accessibilityRole="button"
            accessibilityLabel={`${badge.title}, ${badge.unlocked ? '획득 완료' : `미획득, ${badge.current}/${badge.target}`}, 상세 보기`}
            style={({ pressed }) => [s.badgeCard, !badge.unlocked && s.badgeCardLocked, pressed && s.pressed]}
          >
            <BadgeArt badge={badge} />
            <Text style={[s.badgeTitle, !badge.unlocked && s.badgeTitleLocked]} numberOfLines={2}>{badge.title}</Text>
            <Text style={[s.status, badge.unlocked && s.statusUnlocked]}>
              {badge.unlocked ? '획득 완료' : `${Math.min(badge.current, badge.target)} / ${badge.target}`}
            </Text>
          </Pressable>
        ))}
      </View>
      <Text style={s.footnote}>배지를 누르면 획득 조건과 진행 상황을 볼 수 있어요.</Text>

      <Modal
        visible={selectedId !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedId(null)}
      >
        <View style={s.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedId(null)} accessibilityLabel="업적 상세 닫기" />
          {selected && (
            <View style={s.modalCard}>
              <Pressable style={s.modalClose} onPress={() => setSelectedId(null)} accessibilityRole="button" accessibilityLabel="닫기">
                <Ionicons name="close" size={21} color={C.muted} />
              </Pressable>
              <BadgeArt badge={selected} large />
              <Text style={s.modalEyebrow}>{selected.unlocked ? 'ACHIEVEMENT UNLOCKED' : 'ACHIEVEMENT LOCKED'}</Text>
              <Text style={s.modalTitle}>{selected.title}</Text>
              <Text style={s.modalDescription}>{selected.description}</Text>
              <View style={s.progressTextRow}>
                <Text style={s.progressLabel}>나의 진행 상황</Text>
                <Text style={s.progressValue}>{selected.current} / {selected.target}</Text>
              </View>
              <View style={s.track}>
                <View style={[s.fill, { width: `${Math.round(selected.ratio * 100)}%` as `${number}%` }]} />
              </View>
              <Text style={s.modalStatus}>
                {selected.unlocked ? '이 업적을 달성했어요!' : '조금씩 읽고 기록하다 보면 얻을 수 있어요.'}
              </Text>
              <Pressable style={s.doneButton} onPress={() => setSelectedId(null)} accessibilityRole="button">
                <Text style={s.doneText}>확인</Text>
              </Pressable>
            </View>
          )}
        </View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  section: { backgroundColor: C.card, borderRadius: 20, padding: 16, gap: 13 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  headingCopy: { flex: 1, gap: 5 },
  eyebrow: { color: C.muted, fontSize: 9, letterSpacing: 1.2, fontWeight: '700' },
  title: { color: C.ink, fontSize: 17, fontWeight: '700' },
  subtitle: { color: C.muted, fontSize: 12, lineHeight: 17 },
  counter: { flexDirection: 'row', gap: 5, backgroundColor: C.sageLight, borderRadius: 20, alignItems: 'center', paddingHorizontal: 11, paddingVertical: 7 },
  counterText: { color: C.sage, fontSize: 12, fontWeight: '700' },
  track: { height: 7, borderRadius: 10, overflow: 'hidden', backgroundColor: '#E8E0D4' },
  fill: { height: '100%', backgroundColor: C.sage, borderRadius: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, columnGap: 4 },
  badgeCard: { width: '31%', minHeight: 135, paddingHorizontal: 4, paddingVertical: 12, borderRadius: 15, alignItems: 'center', justifyContent: 'flex-start', gap: 6, backgroundColor: '#F7F1E6', borderWidth: 1, borderColor: '#E8D7C5' },
  badgeCardLocked: { backgroundColor: '#F5F0E7', borderColor: '#EEE4D9' },
  pressed: { opacity: 0.7 },
  artWrap: { width: 67, height: 67, alignItems: 'center', justifyContent: 'center', marginBottom: 1 },
  artLocked: { opacity: 0.68 },
  artCircle: { width: 62, height: 62, borderRadius: 33, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  artUnlocked: { backgroundColor: '#E7EAD9', borderColor: '#B2B995' },
  artUnavailable: { backgroundColor: '#ECE9E3', borderColor: '#DDD6CC' },
  image: { width: 55, height: 55 },
  lockBubble: { position: 'absolute', bottom: 0, right: -1, width: 23, height: 23, borderRadius: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  badgeTitle: { color: C.ink, fontSize: 11, fontWeight: '700', textAlign: 'center', lineHeight: 15 },
  badgeTitleLocked: { color: '#91877E' },
  status: { color: '#A3998B', fontSize: 10, textAlign: 'center' },
  statusUnlocked: { color: C.sage, fontWeight: '700' },
  footnote: { fontSize: 10, color: C.muted, textAlign: 'center', lineHeight: 15 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(39,32,24,0.44)', justifyContent: 'center', alignItems: 'center', padding: 26 },
  modalCard: { backgroundColor: C.card, width: '100%', maxWidth: 350, borderRadius: 24, padding: 24, alignItems: 'center', gap: 11 },
  modalClose: { position: 'absolute', right: 12, top: 12, zIndex: 1, width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  largeArtWrap: { width: 122, height: 122 },
  largeArtCircle: { width: 112, height: 112, borderRadius: 58 },
  largeImage: { width: 105, height: 105 },
  largeLockBubble: { width: 29, height: 29, borderRadius: 15, right: 1 },
  modalEyebrow: { color: C.sage, fontSize: 10, letterSpacing: 1.3, fontWeight: '700', marginTop: 2 },
  modalTitle: { color: C.ink, fontWeight: '700', fontSize: 20, textAlign: 'center' },
  modalDescription: { color: C.muted, fontSize: 13, textAlign: 'center', lineHeight: 19, marginBottom: 7 },
  progressTextRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' },
  progressLabel: { color: C.muted, fontSize: 12 },
  progressValue: { color: C.ink, fontSize: 12, fontWeight: '700' },
  modalStatus: { color: C.muted, fontSize: 11, lineHeight: 17, textAlign: 'center' },
  doneButton: { backgroundColor: C.sage, borderRadius: 24, paddingVertical: 12, width: '100%', alignItems: 'center', marginTop: 5 },
  doneText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
