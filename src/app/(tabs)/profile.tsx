import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useReadLoop } from '../../store';
import { Button, s as ui } from '../../ui';
import { useDialog } from '../../components/connected';
export default function ProfileScreen() {
  const { snapshot, logout, mutate, busy, refresh } = useReadLoop();
  const dialog = useDialog();
  const profile = {
    gender: snapshot.profile.gender || '미입력',
    ageGroup: snapshot.profile.age_range || '미입력',
    categories: snapshot.profile.favorite_genres,
  };
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.eyebrow}>내 정보</Text>
        <Text style={styles.title}>나의 프로필</Text>
        <Text style={styles.subtitle}>나를 알아가는 독서 취향 기록</Text>
      </View>

      {/* PROFILE CARD */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Ionicons name="person-outline" size={34} color="#B49370" />
        </View>

        <View style={styles.profileText}>
          <Text style={styles.profileName}>{snapshot.profile.name || '리드루프 독자'}</Text>
          <Text style={styles.profileDescription}>나만의 독서 여정을 만들어 가고 있어요.</Text>
        </View>

        <Pressable style={styles.editIcon} onPress={() => router.push('/onboarding')}>
          <Ionicons name="create-outline" size={21} color="#B49370" />
        </Pressable>
      </View>

      {/* BASIC INFORMATION */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>기본 정보</Text>

        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <View style={styles.infoLabel}>
              <Ionicons name="person-outline" size={18} color="#B49370" />
              <Text style={styles.labelText}>성별</Text>
            </View>
            <Text style={styles.infoValue}>{profile.gender}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.infoRow}>
            <View style={styles.infoLabel}>
              <Ionicons name="calendar-outline" size={18} color="#B49370" />
              <Text style={styles.labelText}>연령대</Text>
            </View>
            <Text style={styles.infoValue}>{profile.ageGroup}</Text>
          </View>
        </View>
      </View>

      {/* PREFERRED CATEGORIES */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>선호 도서 분야</Text>
        <Text style={styles.sectionDescription}>초기 설정에서 선택한 선호 분야예요.</Text>

        <View style={styles.categoryCard}>
          {!profile.categories.length && (
            <Text style={styles.sectionDescription}>아직 선택한 분야가 없어요.</Text>
          )}
          {profile.categories.map((category, index) => (
            <View
              key={category}
              style={[
                styles.categoryRow,
                index === profile.categories.length - 1 && styles.lastCategoryRow,
              ]}
            >
              <View style={styles.rankBadge}>
                <Text style={styles.rankText}>{index + 1}</Text>
              </View>

              <Text style={styles.categoryName}>{category}</Text>

              <Text style={styles.rankLabel}>
                {index === 0 ? '가장 선호' : index === 1 ? '두 번째' : `${index + 1}번째`}
              </Text>
            </View>
          ))}
        </View>
      </View>

      {/* READING TASTE */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>나의 독서 취향</Text>

        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="sparkles-outline" size={25} color="#B49370" />
          </View>

          <Text style={styles.emptyTitle}>
            {snapshot.ai_profile ? '기록에서 발견한 나의 취향' : '취향을 알아가는 중이에요'}
          </Text>
          <Text style={styles.emptyDescription}>
            {snapshot.ai_profile?.summary ||
              '독서 기록을 작성하고 분석하면 나만의 독서 취향을 확인할 수 있어요.'}
          </Text>
        </View>
      </View>

      {/* EDIT BUTTON */}
      <Pressable style={styles.editButton} onPress={() => router.push('/onboarding')}>
        <Ionicons name="options-outline" size={19} color="#F4EDE4" />
        <Text style={styles.editButtonText}>프로필 정보 수정하기</Text>
      </Pressable>

      <View style={{ gap: 12, marginTop: 24 }}>
        <Button secondary title="독서 분석·동의 관리" onPress={() => router.push('/analysis')} />
        <Button secondary title="내 데이터 새로고침" onPress={() => void refresh()} />
        <Button
          secondary
          title="로그아웃"
          disabled={busy}
          onPress={() =>
            dialog({
              title: '로그아웃할까요?',
              message: '저장한 기록은 계정에 남아 있습니다.',
              confirm: '로그아웃',
              action: async () => {
                await logout();
                router.replace('/login');
              },
            })
          }
        />
        <Button
          secondary
          title="내 독서 데이터 전체 삭제"
          disabled={busy}
          onPress={() =>
            dialog({
              title: '독서 데이터를 모두 삭제할까요?',
              message:
                '서재, 독후감, 분석과 추천 데이터가 삭제되며 복구할 수 없습니다. 계정은 유지됩니다.',
              confirm: '전체 데이터 삭제',
              action: () => mutate('clear-data'),
            })
          }
        />
        <Button
          secondary
          title="회원 탈퇴"
          disabled={busy}
          onPress={() =>
            dialog({
              title: 'ReadLoop를 탈퇴할까요?',
              message: '계정과 모든 독서 데이터가 영구 삭제되며 복구할 수 없습니다.',
              confirm: '계정 영구 삭제',
              action: async () => {
                await mutate('delete-account');
                router.replace('/login');
              },
            })
          }
        />
      </View>
      <Text style={styles.footer}>리드루프 · 읽고, 기록하고, 다시 만나요</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },
  content: {
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 25,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    color: '#B49370',
    marginBottom: 9,
  },
  title: {
    fontSize: 29,
    fontWeight: '700',
    color: '#E9E1D5',
  },
  subtitle: {
    fontSize: 14,
    color: '#8F887D',
    marginTop: 8,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#29241F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    padding: 18,
    marginBottom: 29,
  },
  avatar: {
    width: 62,
    height: 62,
    borderRadius: 22,
    backgroundColor: '#3A3028',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileText: {
    flex: 1,
    marginLeft: 14,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#E9E1D5',
  },
  profileDescription: {
    fontSize: 12,
    color: '#8F887D',
    marginTop: 6,
    lineHeight: 18,
  },
  editIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: '#3A3028',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    marginBottom: 28,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#EAE3D8',
    marginBottom: 13,
  },
  sectionDescription: {
    fontSize: 13,
    color: '#8F887D',
    marginTop: -5,
    marginBottom: 13,
  },
  infoCard: {
    backgroundColor: '#29241F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 17,
    paddingHorizontal: 17,
  },
  infoRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  infoLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  labelText: {
    fontSize: 14,
    color: '#B8AFA2',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#E9E1D5',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  categoryCard: {
    backgroundColor: '#29241F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 17,
    paddingHorizontal: 16,
    paddingVertical: 5,
  },
  categoryRow: {
    minHeight: 63,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.10)',
  },
  lastCategoryRow: {
    borderBottomWidth: 0,
  },
  rankBadge: {
    width: 31,
    height: 31,
    borderRadius: 11,
    backgroundColor: '#3A3028',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rankText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#B49370',
  },
  categoryName: {
    flex: 1,
    marginLeft: 13,
    fontSize: 15,
    fontWeight: '600',
    color: '#DDD5CA',
  },
  rankLabel: {
    fontSize: 12,
    color: '#8F887D',
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: '#29241F',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    paddingHorizontal: 20,
    paddingVertical: 25,
  },
  emptyIcon: {
    width: 49,
    height: 49,
    borderRadius: 17,
    backgroundColor: '#3A3028',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 13,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#E9E1D5',
    marginBottom: 9,
  },
  emptyDescription: {
    textAlign: 'center',
    fontSize: 13,
    color: '#A69D91',
    lineHeight: 21,
  },
  editButton: {
    minHeight: 53,
    borderRadius: 15,
    backgroundColor: '#93664F',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    marginTop: 2,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F4EDE4',
  },
  footer: {
    textAlign: 'center',
    fontSize: 10,
    letterSpacing: 1.4,
    color: '#77716A',
    marginTop: 30,
  },
});
