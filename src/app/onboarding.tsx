import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useReadLoop } from '../store';
import { genres } from '../domain';
import { Field, Button } from '../ui';
import { Notice } from '../components/connected';
const categories = genres;
const ageGroups = ['10대', '20대', '30대', '40대', '50대', '60대 이상'];
export default function OnboardingScreen() {
  const { snapshot, mutate, busy } = useReadLoop();
  const [name, setName] = useState(snapshot.profile.name || '리드루프 독자');
  const [error, setError] = useState('');
  const [gender, setGender] = useState(snapshot.profile.gender);
  const [ageGroup, setAgeGroup] = useState(snapshot.profile.age_range);
  const [categoryRanks, setCategoryRanks] = useState<string[]>(snapshot.profile.favorite_genres);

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

  const canContinue = !busy && name.trim().length <= 30;
  const handleContinue = async () => {
    setError('');
    try {
      await mutate('profile', {
        profile: {
          ...snapshot.profile,
          name: name.trim(),
          gender,
          age_range: ageGroup,
          favorite_genres: categoryRanks,
        },
      });
      router.replace('/recommendations');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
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

        <Pressable
          style={[styles.continueButton, !canContinue && styles.continueButtonDisabled]}
          disabled={!canContinue}
          onPress={handleContinue}
        >
          <Text style={styles.continueText}>{busy ? '저장 중…' : '저장하고 추천 보기'}</Text>

          <Ionicons name="arrow-forward" size={18} color="#191815" />
        </Pressable>

        <Button
          secondary
          title="나중에 설정하기"
          disabled={busy}
          onPress={() => router.replace('/(tabs)')}
        />
        <Text style={styles.footer}>
          연령·관심 분야는 추천에 활용됩니다. 성별은 선택 사항이며 현재 추천 점수에는 사용하지
          않습니다.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#191815',
  },

  content: {
    paddingHorizontal: 24,
    paddingTop: 54,
    paddingBottom: 40,
  },

  logo: {
    color: '#E9E1D5',
    fontSize: 25,
    fontFamily: 'serif',
    marginBottom: 38,
  },

  eyebrow: {
    color: '#B49370',
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: 12,
  },

  title: {
    color: '#E9E1D5',
    fontSize: 25,
    fontWeight: '600',
    marginBottom: 12,
  },

  description: {
    color: '#A69B8D',
    fontSize: 13,
    lineHeight: 21,
  },

  section: {
    marginTop: 30,
  },

  sectionTitle: {
    color: '#E9E1D5',
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 12,
  },

  helper: {
    color: '#91897F',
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
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  ageOption: {
    width: '31%',
  },

  optionSelected: {
    backgroundColor: 'rgba(180,147,112,0.15)',
    borderColor: '#B49370',
  },

  optionText: {
    color: '#B8AEA2',
    fontSize: 12,
  },

  optionTextSelected: {
    color: '#E9E1D5',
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
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.04)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  categorySelected: {
    borderColor: '#B49370',
    backgroundColor: 'rgba(180,147,112,0.12)',
  },

  categoryText: {
    color: '#B8AEA2',
    fontSize: 12,
    flex: 1,
  },

  categoryTextSelected: {
    color: '#E9E1D5',
  },

  rankBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#B49370',
    alignItems: 'center',
    justifyContent: 'center',
  },

  rankText: {
    color: '#191815',
    fontSize: 11,
    fontWeight: '700',
  },

  selectionCount: {
    color: '#B49370',
    fontSize: 11,
    textAlign: 'right',
    marginTop: 10,
  },

  continueButton: {
    minHeight: 52,
    marginTop: 32,
    borderRadius: 12,
    backgroundColor: '#C9A77A',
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
    color: '#777168',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 16,
  },
});
