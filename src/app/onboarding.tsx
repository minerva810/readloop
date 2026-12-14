import { Ionicons } from '@expo/vector-icons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Notice } from '../components/connected';
import { WallpaperScreen } from '../components/WallpaperScreen';
import { genres } from '../domain';
import { useReadLoop } from '../store';
import { Button, Field } from '../ui';
const categories = genres;
const ageGroups = ['10대', '20대', '30대', '40대', '50대', '60대 이상'];
export default function OnboardingScreen() {
  const { snapshot, mutate, busy, requiresOnboarding, completeOnboarding } = useReadLoop();
  const [name, setName] = useState(snapshot.profile.name || '리드루프 독자');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [destination, setDestination] = useState<'/(tabs)' | '/(tabs)/profile' | '/recommendations' | null>(null);
  const [gender, setGender] = useState(snapshot.profile.gender);
  const [ageGroup, setAgeGroup] = useState(snapshot.profile.age_range);
  const [categoryRanks, setCategoryRanks] = useState<string[]>(snapshot.profile.favorite_genres);
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const isPreview = !requiresOnboarding && preview === '1';
  const selectCategory = (category: string) => {
    setCategoryRanks((current) => {
      if (current.includes(category)) {
        return current.filter((item) => item !== category);
      }

      if (current.length >= 12) {
        return current;
      }

      return [...current, category];
    });
  };

  const saving = busy || submitting;
  const canContinue = !saving && name.trim().length <= 30;

  async function finish(savePreferences: boolean) {
    if (isPreview) {
      setDestination('/(tabs)/profile');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      if (savePreferences) {
        await mutate('profile', {
          profile: {
            ...snapshot.profile,
            name: name.trim(),
            gender,
            age_range: ageGroup,
            favorite_genres: categoryRanks,
          },
        });
      }
      if (requiresOnboarding) await completeOnboarding();
      setDestination(savePreferences ? '/recommendations' : '/(tabs)');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (destination && !requiresOnboarding) return <Redirect href={destination} />;


  return (
    <WallpaperScreen>
    <View style={styles.onboardingTopBar}>
  {!requiresOnboarding && (
    <Pressable
      onPress={() => router.back()}
      accessibilityRole="button"
      accessibilityLabel="뒤로가기"
      style={styles.backButton}
    >
      <Ionicons name="chevron-back" size={26} color="#493326" />
    </Pressable>
  )}

  <Text style={styles.onboardingTitle}>
    독서 취향 설정
  </Text>
</View>

    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.logo}>ReadLoop</Text>

        <Text style={styles.eyebrow}>나를 알아가는 독서의 시작</Text>

        <Text style={styles.title}>어떤 책을 좋아하시나요?</Text>

        <Text style={styles.description}>
          몇 가지 취향을 알려주시면{'\n'}
          당신에게 맞는 책을 추천해 드릴게요.
        </Text>

        <Field label="이름 또는 닉네임" value={name} onChangeText={setName} maxLength={30} />
        <Notice text={error} />
        {/* 성별 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>성별 · 선택 사항</Text>

          <View style={styles.optionRow}>
            {['여성', '남성', '직접 구분하지 않음'].map((item) => (
              <Pressable
                key={item}
                style={[styles.option, gender === item && styles.optionSelected]}
                onPress={() => setGender(gender === item ? '' : item)}
              >
                <Text style={[styles.optionText, gender === item && styles.optionTextSelected]}>
                  {item === '직접 구분하지 않음' ? '선택하지 않음' : item}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 나이대 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>나이대 · 선택 사항</Text>

          <View style={styles.optionGrid}>
            {ageGroups.map((item) => (
              <Pressable
                key={item}
                style={[
                  styles.option,
                  styles.ageOption,
                  ageGroup === item && styles.optionSelected,
                ]}
                onPress={() => setAgeGroup(ageGroup === item ? '' : item)}
              >
                <Text style={[styles.optionText, ageGroup === item && styles.optionTextSelected]}>
                  {item}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* 선호 카테고리 */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>좋아하는 책 분야</Text>

          <Text style={styles.helper}>
            관심 있는 분야를 선택해 주세요. 최대 12개까지 선택할 수 있어요.
          </Text>

          <View style={styles.categoryGrid}>
            {categories.map((category) => {
              const rank = categoryRanks.indexOf(category) + 1;
              const selected = rank > 0;

              return (
                <Pressable
                  key={category}
                  style={[styles.category, selected && styles.categorySelected]}
                  onPress={() => selectCategory(category)}
                >
                  {selected && (
                    <View style={styles.rankBadge}>
                      <Text style={styles.rankText}>{rank}</Text>
                    </View>
                  )}

                  <Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>
                    {category}
                  </Text>

                  {selected && <Ionicons name="checkmark" size={15} color="#C9A77A" />}
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.selectionCount}>{categoryRanks.length} / 12 선택</Text>
        </View>

        
{/* 하단 버튼 영역 */}
<View style={styles.bottomButtons}>
  <Pressable
    style={[
      styles.continueButton,
      !canContinue && styles.continueButtonDisabled,
    ]}
    disabled={!canContinue}
    onPress={() => void finish(true)}
    accessibilityRole="button"
  >
    <Text style={styles.continueText}>
      {isPreview
        ? '미리보기 종료'
        : saving
          ? '저장 중…'
          : '저장하고 추천 보기'}
    </Text>

    <Ionicons
      name="arrow-forward"
      size={18}
      color="#191815"
    />
  </Pressable>

  {!isPreview && (
  <Button
    secondary
    title="나중에 설정하기"
    disabled={saving}
    onPress={() => void finish(false)}
  />
)}
</View>

        <Text style={styles.footer}>
          연령·관심 분야는 추천에 활용됩니다. 성별은 선택 사항이며 현재 추천 점수에는 사용하지
          않습니다.
        </Text>
      </ScrollView>
    </View>
    </WallpaperScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },

  onboardingTopBar: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 8,
  minHeight: 54,
},

bottomButtons: {
  width: '100%',
  gap: 12,
  marginTop: 32,
},

backButton: {
  width: 44,
  height: 44,
  alignItems: 'center',
  justifyContent: 'center',
},

onboardingTitle: {
  fontSize: 18,
  fontWeight: '600',
  color: '#493326',
},

  content: {
    paddingHorizontal: 24,
    paddingTop: 54,
    paddingBottom: 40,
  },

  logo: {
    color: '#493326',
    fontSize: 25,
    fontFamily: 'serif',
    marginBottom: 38,
  },

  eyebrow: {
    color: '#89654C',
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: 12,
  },

  title: {
    color: '#493326',
    fontSize: 25,
    fontWeight: '600',
    marginBottom: 12,
  },

  description: {
    color: '#89654C',
    fontSize: 13,
    lineHeight: 21,
  },

  section: {
    marginTop: 30,
  },

  sectionTitle: {
    color: '#493326',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },

  helper: {
    color: '#89654C',
    fontSize: 12,
    marginBottom: 14,
  },

  optionRow: {
    flexDirection: 'row',
    gap: 8,
  },

  optionGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  option: {
    minHeight: 42,
    paddingHorizontal: 13,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5D5C5',
    backgroundColor: '#FFF9F0',
    alignItems: 'center',
    justifyContent: 'center',
  },

  ageOption: {
    width: '31%',
  },

  optionSelected: {
    backgroundColor: '#E0E3D2',
    borderColor: '#89654C',
  },

  optionText: {
    color: '#493326',
    fontSize: 12,
  },

  optionTextSelected: {
    color: '#493326',
    fontWeight: '600',
  },

  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },

  category: {
    width: '48%',
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5D5C5',
    backgroundColor: '#FFF9F0',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  categorySelected: {
    borderColor: '#89654C',
    backgroundColor: '#E0E3D2',
  },

  categoryText: {
    color: '#493326',
    fontSize: 12,
    flex: 1,
  },

  categoryTextSelected: {
    color: '#493326',
  },

  rankBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#89654C',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rankText: {
    color: '#191815',
    fontSize: 11,
    fontWeight: '700',
  },

  selectionCount: {
    color: '#89654C',
    fontSize: 11,
    textAlign: 'right',
    marginTop: 10,
  },

  continueButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#D99560',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },

  continueButtonDisabled: {
    opacity: 0.35,
  },

  continueText: {
    color: '#191815',
    fontSize: 14,
    fontWeight: '700',
  },

  footer: {
    color: '#89654C',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 16,
  },
});
