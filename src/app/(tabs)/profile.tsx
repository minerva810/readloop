import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../../client';
import { AchievementImageSection } from '../../components/AchievementImageSection';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import { useReadLoop } from '../../store';

type Page = 'main' | 'account' | 'password' | 'notifications' | 'terms' | 'privacy' | 'withdraw';
type Dialog = 'logout' | 'withdraw' | null;
const NOTICE_KEY = 'readloop.notification-preferences.v1';

const C = {
  bg: '#F5E9D8',
  card: '#FFF9F0',
  ink: '#493326',
  brown: '#89654C',
  orange: '#DA945F',
  sage: '#AAB391',
  sageDark: '#59634F',
  line: '#E9DCCA',
  faded: '#B69A80',
};

function ActionButton({ label, onPress, secondary = false, disabled = false }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      style={[s.action, secondary ? s.secondaryAction : s.primaryAction, disabled && { opacity: 0.5 }]}
      onPress={onPress}
    >
      <Text style={[s.actionText, secondary && { color: C.ink }]}>{label}</Text>
    </Pressable>
  );
}

function LabeledInput({ title, value, onChangeText, placeholder, secureTextEntry = false, editable = true }: {
  title: string; value: string; onChangeText: (value: string) => void; placeholder?: string;
  secureTextEntry?: boolean; editable?: boolean;
}) {
  return (
    <View style={s.inputCard}>
      <Text style={s.inputTitle}>{title}</Text>
      <TextInput
        style={s.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={C.faded}
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        editable={editable}
        accessibilityLabel={title}
      />
    </View>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.panel}>
      <Text style={s.panelTitle}>{title}</Text>
      {children}
    </View>
  );
}

export default function ProfileScreen() {
  const { snapshot, mutate, logout, demo, busy } = useReadLoop();
  const [page, setPage] = useState<Page>('main');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [notice, setNotice] = useState('');
  const [authEmail, setAuthEmail] = useState('');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [working, setWorking] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [prefs, setPrefs] = useState({ habit: true, analysis: true, recommend: true });

  const profile = snapshot.profile;
  const nameShown = profile.name?.trim() || '독서 친구';
  const books = snapshot.library.length;
  const reflections = snapshot.reflections.length;

  useFocusEffect(useCallback(() => {
    setPage('main');
    setDialog(null);
    setNotice('');
  }, []));

  useEffect(() => {
    let active = true;
    if (!demo && supabase) {
      supabase.auth.getUser().then(({ data }) => {
        if (!active) return;
        const foundEmail = data.user?.email || '';
        setAuthEmail(foundEmail);
        setEmail(foundEmail);
      });
    } else {
      setAuthEmail('');
      setEmail('');
    }
    AsyncStorage.getItem(NOTICE_KEY).then((raw) => {
      if (!active || !raw) return;
      try {
        const saved = JSON.parse(raw);
        setPrefs({ habit: !!saved.habit, analysis: !!saved.analysis, recommend: !!saved.recommend });
      } catch { /* keep defaults */ }
    });
    return () => { active = false; };
  }, [demo]);

  const open = (next: Page) => {
    setNotice('');
    if (next === 'account') {
      setName(profile.name || '');
      setEmail(authEmail);
    }
    if (next === 'password') {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }
    if (next === 'withdraw') setAccepted(false);
    setPage(next);
  };

  const back = () => {
    setNotice('');
    if (page !== 'main') setPage('main');
    else router.replace('/(tabs)');
  };

  async function saveAccount() {
    if (!name.trim()) return setNotice('사용자 이름을 입력해 주세요.');
    if (!demo && email !== authEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return setNotice('올바른 이메일 주소를 입력해 주세요.');
    }
    setWorking(true);
    setNotice('');
    try {
      await mutate('profile', { profile: { ...profile, name: name.trim() } });
      if (!demo && supabase && email.trim() !== authEmail) {
        const result = await supabase.auth.updateUser({ email: email.trim() });
        if (result.error) throw result.error;
        setNotice('이름을 저장했어요. 이메일 변경은 확인 메일의 인증을 완료해야 적용될 수 있어요.');
      } else {
        setNotice('계정 정보를 저장했어요.');
      }
    } catch (error) {
      setNotice(`일부 변경 사항이 저장되지 않았을 수 있어요. ${error instanceof Error ? error.message : ''}`);
    } finally {
      setWorking(false);
    }
  }


  async function changePassword() {
    if (demo || !supabase) return setNotice('체험 모드에서는 비밀번호를 변경할 수 없어요.');
    if (!currentPassword) return setNotice('현재 비밀번호를 입력해 주세요.');
    if (newPassword.length < 8) return setNotice('새 비밀번호는 8자 이상이어야 해요.');
    if (newPassword !== confirmPassword) return setNotice('새 비밀번호가 일치하지 않아요.');
    if (newPassword === currentPassword) return setNotice('현재 비밀번호와 다른 비밀번호를 입력해 주세요.');
    if (!authEmail) return setNotice('이메일을 불러오지 못했어요. 다시 로그인해 주세요.');
    setWorking(true);
    setNotice('');
    try {
      const verified = await supabase.auth.signInWithPassword({ email: authEmail, password: currentPassword });
      if (verified.error) throw new Error('현재 비밀번호를 확인할 수 없어요.');
      const changed = await supabase.auth.updateUser({ password: newPassword });
      if (changed.error) throw changed.error;
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      setNotice('비밀번호를 변경했어요.');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '비밀번호 변경에 실패했어요.');
    } finally {
      setWorking(false);
    }
  }

  async function saveNotifications() {
    setWorking(true);
    try {
      await AsyncStorage.setItem(NOTICE_KEY, JSON.stringify(prefs));
      setNotice('이 기기의 알림 선택을 저장했어요. 실제 알림 전송 연결은 별도 작업이 필요해요.');
    } catch {
      setNotice('알림 설정을 저장하지 못했어요.');
    } finally { setWorking(false); }
  }

  async function confirmLogout() {
    setWorking(true);
    try {
      await logout();
      setDialog(null);
      router.replace('/login');
    } catch (error) {
      setDialog(null);
      setNotice(error instanceof Error ? error.message : '로그아웃에 실패했어요.');
    } finally { setWorking(false); }
  }

  async function confirmDelete() {
    setWorking(true);
    try {
      await mutate('delete-account');
      setDialog(null);
      router.replace('/login');
    } catch (error) {
      setDialog(null);
      setNotice(error instanceof Error ? error.message : '회원 탈퇴에 실패했어요.');
    } finally { setWorking(false); }
  }

  const pageTitle: Record<Page, string> = {
    main: '마이페이지', account: '계정 정보 관리', password: '비밀번호 변경',
    notifications: '알림 설정', terms: '서비스 이용약관', privacy: '개인정보 처리방침',
    withdraw: '회원 탈퇴 안내',
  };

  return (
    <WallpaperScreen>
      <View style={s.header}>
        <Pressable
          onPress={back}
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          style={s.backButton}
        >
          <Ionicons name="chevron-back" size={22} color={C.sageDark} />
        </Pressable>
        <Text accessibilityRole="header" style={s.headerTitle}>{pageTitle[page]}</Text>
      </View>
      <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        {page === 'main' && (
          <>
            <View style={s.mainUser}>
              <View style={s.avatar}><Text style={s.avatarText}>프로필 이미지</Text></View>
              <View style={{ flex: 1 }}>
                <Text style={s.userName}>{nameShown}</Text>
                <Text style={s.emailText}>{authEmail || (demo ? '체험 모드' : '이메일 불러오는 중')}</Text>
              </View>
            </View>
            <View style={s.stats}>
              <View style={s.statCard}><Text style={s.statHint}>나의 책</Text><Text style={s.statNumber}>{books}권</Text></View>
              <View style={s.statCard}><Text style={s.statHint}>나의 기록</Text><Text style={s.statNumber}>{reflections}개의 기록</Text></View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="나의 독서 포트폴리오 보기"
              onPress={() => router.push('/(tabs)/portfolio')}
              style={({ pressed }) => [s.portfolioEntry, pressed && { opacity: 0.84 }]}
            >
              <View style={s.portfolioEntryIcon}>
                <Ionicons name="reader-outline" size={25} color={C.sageDark} />
              </View>
              <View style={s.portfolioEntryText}>
                <Text style={s.portfolioEyebrow}>MY READING JOURNEY</Text>
                <Text style={s.portfolioEntryTitle}>나의 독서 포트폴리오</Text>
                <Text style={s.portfolioEntrySubtitle}>
                  {reflections > 0
                    ? `지금까지 남긴 ${reflections}개의 독서 기록을 한눈에`
                    : '독서 기록을 모아 나만의 이야기를 만들어요'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.sageDark} />
            </Pressable>
            <AchievementImageSection snapshot={snapshot} />
            {[
              ['계정 정보 관리', 'account'],
              ['비밀번호 변경', 'password'],
              ['알림 설정', 'notifications'],
              ['서비스 이용약관', 'terms'],
              ['개인정보 처리방침', 'privacy'],
            ].map(([label, key]) => (
              <Pressable key={key} onPress={() => open(key as Page)} style={s.menuButton}>
                <Text style={s.menuText}>{label}  ›</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => setDialog('logout')} style={s.menuButton}>
              <Text style={s.menuText}>로그아웃  ›</Text>
            </Pressable>
            <Pressable onPress={() => open('withdraw')} style={s.withdrawLink}>
              <Text style={s.withdrawLinkText}>회원 탈퇴</Text>
            </Pressable>
          </>
        )} 

        <Pressable
  onPress={() =>
    router.push({
      pathname: '/onboarding',
      params: { preview: '1' },
    })
  }
  style={s.previewButton}
>
  <Ionicons
    name="book-outline"
    size={20}
    color="#59634F"
  />

  <Text style={s.previewText}>
    초기 취향 설정 미리보기
  </Text>

  <Ionicons
    name="chevron-forward"
    size={18}
    color="#89654C"
  />
</Pressable>

        {page === 'account' && (
          <>
            <Text style={s.lead}>나의 정보를 관리해요</Text>
            <View style={s.bigAvatar}><Text style={s.avatarText}>프로필 이미지</Text></View>
            <Pressable style={s.imageChange} onPress={() => setNotice('프로필 이미지 업로드는 스토리지 연동 후 지원할 예정이에요.')}>
              <Text style={s.menuText}>프로필 이미지 변경</Text>
            </Pressable>
            <LabeledInput title="이메일 주소" value={email} onChangeText={setEmail} placeholder="이메일" editable={!demo} />
            <LabeledInput title="사용자 이름" value={name} onChangeText={setName} placeholder="이름 입력" />
            <Text style={s.helper}>이메일 변경 시에는 확인 메일 인증이 필요할 수 있어요.</Text>
            <ActionButton label="계정 정보 저장하기" onPress={saveAccount} disabled={working || busy} />
          </>
        )}

        {page === 'password' && (
          <>
            <Text style={s.lead}>안전하게 비밀번호를 바꿔요</Text>
            <LabeledInput title="현재 비밀번호" value={currentPassword} onChangeText={setCurrentPassword} placeholder="현재 비밀번호를 입력하세요" secureTextEntry />
            <LabeledInput title="새 비밀번호" value={newPassword} onChangeText={setNewPassword} placeholder="새 비밀번호를 입력하세요" secureTextEntry />
            <LabeledInput title="새 비밀번호 확인" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="새 비밀번호를 다시 입력하세요" secureTextEntry />
            <Text style={s.helper}>새 비밀번호는 8자 이상으로 설정해 주세요. 기존 비밀번호와 다른 것이 좋아요.</Text>
            <ActionButton label="비밀번호 변경하기" onPress={changePassword} disabled={working || demo} />
            {demo && <Text style={s.helper}>체험 모드에서는 변경할 수 없어요.</Text>}
          </>
        )}

        {page === 'notifications' && (
          <>
            <Text style={s.lead}>나에게 필요한 소식만 받아요</Text>
            {[
              { key: 'habit', title: '독서 습관 알림', detail: '정해 둔 시간에 책을 읽을 순간을 알려드려요.' },
              { key: 'analysis', title: 'AI 분석 완료 알림', detail: '기록 분석 결과가 준비되면 알려드려요.' },
              { key: 'recommend', title: '개인화 추천 알림', detail: '새로운 추천 도서를 받을 수 있어요.' },
            ].map((item) => (
              <View style={s.notifyCard} key={item.key}>
                <Text style={s.panelTitle}>{item.title}</Text>
                <Text style={s.helper}>{item.detail}</Text>
                <Switch
                  value={prefs[item.key as keyof typeof prefs]}
                  onValueChange={(value) => setPrefs((prev) => ({ ...prev, [item.key]: value }))}
                  trackColor={{ false: C.line, true: C.sage }}
                  thumbColor={C.card}
                  accessibilityLabel={item.title}
                />
              </View>
            ))}
            <Text style={s.helper}>현재는 이 기기에 선택값만 저장됩니다. 실제 푸시 알림은 서버 연동 이후 제공돼요.</Text>
            <ActionButton label="설정 저장하기" onPress={saveNotifications} disabled={working} />
          </>
        )}

        {page === 'terms' && (
          <>
            <Text style={s.sectionTiny}>정책 문구 시안</Text>
            <Text style={s.helper}>아래 내용은 디자인 검토용 예시입니다. 실제 출시 전 최종 약관으로 교체해야 해요.</Text>
            <Panel title="서비스 이용 안내"><Text style={s.panelText}>ReadLoop는 독서 기록과 취향 분석을 바탕으로 책을 발견하고 독서 습관을 형성하도록 돕는 서비스입니다.</Text></Panel>
            <Panel title="계정과 이용자의 책임"><Text style={s.panelText}>사용자는 본인 계정의 로그인 정보를 안전하게 관리하고, 타인의 권리를 침해하는 기록을 작성하지 않아야 합니다.</Text></Panel>
            <Panel title="AI 분석 및 추천"><Text style={s.panelText}>분석과 추천은 독서를 돕는 참고 정보입니다. 결과의 정확성이나 개인의 취향 적합성을 보장하지 않습니다.</Text></Panel>
            <Panel title="서비스 변경과 문의"><Text style={s.panelText}>정식 약관에는 서비스 변경, 이용 제한, 책임 범위 및 문의처를 확정하여 안내해야 합니다.</Text></Panel>
          </>
        )}

        {page === 'privacy' && (
          <>
            <Text style={s.sectionTiny}>정책 문구 시안</Text>
            <Text style={s.helper}>실제 데이터 수집·보관·삭제 정책과 일치하는지 백엔드 담당자와 확인 후 최종 반영해야 해요.</Text>
            <Panel title="어떤 정보를 사용하나요?"><Text style={s.panelText}>계정 정보, 독서 기록, 프로필 선호도, 분석 결과 등 서비스 제공에 필요한 정보가 처리될 수 있습니다.</Text></Panel>
            <Panel title="이용 목적"><Text style={s.panelText}>계정 인증, 서재 및 기록 관리, 독서 취향 분석, 개인화 추천 제공 등이 포함될 수 있습니다.</Text></Panel>
            <Panel title="보관 및 삭제"><Text style={s.panelText}>보관 기간과 탈퇴 후 삭제 처리 범위는 실제 서버 구현 및 적용 법령에 맞춰 확정해야 합니다.</Text></Panel>
            <Panel title="사용자의 권리"><Text style={s.panelText}>정보 열람·정정·삭제 요청 및 문의 방법을 정식 개인정보 처리방침에 명시해야 합니다.</Text></Panel>
          </>
        )}

        {page === 'withdraw' && (
          <>
            <Text style={s.lead}>잠시 떠나시더라도,\n독서의 시간은 이어지길 바라요</Text>
            <Panel title="탈퇴 전에 꼭 확인해 주세요">
              <Text style={s.panelText}>• 계정 이용이 종료됩니다.</Text>
              <Text style={s.panelText}>• 서재 및 독서 기록의 삭제 범위는 서버의 실제 탈퇴 처리 정책에 따릅니다.</Text>
              <Text style={s.panelText}>• 완료한 탈퇴는 되돌리기 어려울 수 있어요.</Text>
              <Text style={s.helper}>실제 데이터 삭제 및 보관 정책은 백엔드 구현을 확인해 주세요.</Text>
            </Panel>
            <Pressable style={s.consentButton} onPress={() => setAccepted(!accepted)}>
              <Ionicons name={accepted ? 'checkbox' : 'square-outline'} size={20} color={C.sageDark} />
              <Text style={s.menuText}>탈퇴 안내를 확인했어요</Text>
            </Pressable>
            <ActionButton label="회원 탈퇴 진행" onPress={() => setDialog('withdraw')} disabled={!accepted || working || busy} />
            <ActionButton label="탈퇴 취소" secondary onPress={() => open('main')} />
          </>
        )}

        {!!notice && <View style={s.notice}><Text style={s.noticeText}>{notice}</Text></View>}
      </ScrollView>

      <Modal visible={dialog !== null} animationType="fade" transparent onRequestClose={() => setDialog(null)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={s.modalTitle}>{dialog === 'logout' ? '로그아웃할까요?' : '정말 탈퇴할까요?'}</Text>
            <Text style={s.modalDescription}>
              {dialog === 'logout'
                ? '서재와 기록은 그대로 남아 있어요. 다시 로그인하면 이어서 이용할 수 있어요.'
                : '이 작업은 계정 삭제 요청을 실행합니다. 진행한 뒤에는 되돌리기 어려울 수 있어요.'}
            </Text>
            <ActionButton label={dialog === 'logout' ? '로그아웃' : '최종 탈퇴 확인'} onPress={dialog === 'logout' ? confirmLogout : confirmDelete} disabled={working} />
            <Pressable onPress={() => setDialog(null)} style={s.modalCancel} disabled={working}>
              <Text style={s.menuText}>취소</Text>
            </Pressable>
            {working && <ActivityIndicator color={C.orange} />}
          </View>
        </View>
      </Modal>
    </WallpaperScreen>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 430, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 130, gap: 11 },
  header: {
    width: '100%',
    maxWidth: 430,
    alignSelf: 'center',
    minHeight: 54,
    paddingHorizontal: 20,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: { width: 34, minHeight: 44, justifyContent: 'center' },
  headerTitle: { flexShrink: 1, fontSize: 18, fontWeight: '700', color: C.ink },
  mainUser: { flexDirection: 'row', alignItems: 'center', backgroundColor: C.card, padding: 17, borderRadius: 18, gap: 12 },
  avatar: { width: 56, height: 56, backgroundColor: '#F1E5D5', borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 9, textAlign: 'center', color: C.faded },
  userName: { fontSize: 18, fontWeight: '700', color: C.ink, marginBottom: 8 },
  emailText: { fontSize: 12, color: C.brown },
  stats: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, backgroundColor: C.card, padding: 15, borderRadius: 17, minHeight: 86, justifyContent: 'space-between' },
  statHint: { color: C.brown, fontSize: 11 },
  statNumber: { color: C.ink, fontWeight: '700', fontSize: 17 },
  portfolioEntry: {
    flexDirection: 'row', alignItems: 'center', gap: 13, borderRadius: 20,
    backgroundColor: C.card, borderWidth: 1, borderColor: C.line,
    paddingVertical: 17, paddingHorizontal: 16,
  },
  portfolioEntryIcon: {
    width: 49, height: 49, borderRadius: 16, backgroundColor: '#E0E3D2',
    justifyContent: 'center', alignItems: 'center',
  },
  portfolioEntryText: { flex: 1, gap: 4 },
  portfolioEyebrow: { color: C.sageDark, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  portfolioEntryTitle: { color: C.ink, fontSize: 16, fontWeight: '700' },
  portfolioEntrySubtitle: { color: C.brown, fontSize: 11, lineHeight: 16 },
  menuButton: { backgroundColor: C.card, borderRadius: 26, paddingVertical: 15, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  menuText: { color: C.ink, fontWeight: '600', fontSize: 13 },
  withdrawLink: { alignSelf: 'center', padding: 12, marginTop: 10 },
  withdrawLinkText: { color: C.brown, fontSize: 12, textDecorationLine: 'underline' },
  lead: { color: C.ink, fontSize: 21, lineHeight: 31, fontWeight: '700', marginBottom: 5 },
  bigAvatar: { alignSelf: 'center', width: 104, height: 104, justifyContent: 'center', alignItems: 'center', borderRadius: 52, backgroundColor: '#F1E5D5', marginVertical: 6 },
  imageChange: { borderRadius: 22, backgroundColor: C.card, padding: 14, alignItems: 'center', marginBottom: 3 },
  inputCard: { backgroundColor: C.card, borderRadius: 18, padding: 16, gap: 10 },
  inputTitle: { fontSize: 12, color: C.ink, fontWeight: '700' },
  input: { paddingVertical: 4, color: C.brown, fontSize: 14, minHeight: 27 },
  helper: { color: C.brown, lineHeight: 19, fontSize: 12 },
  action: { borderRadius: 26, minHeight: 45, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18 },
  primaryAction: { backgroundColor: C.orange },
  secondaryAction: { backgroundColor: C.card },
  actionText: { color: C.ink, fontSize: 13, fontWeight: '700' },
  notifyCard: { backgroundColor: C.card, borderRadius: 19, padding: 17, gap: 9, alignItems: 'flex-start' },
  panel: { backgroundColor: C.card, borderRadius: 19, padding: 17, gap: 10 },
  panelTitle: { fontSize: 15, fontWeight: '700', color: C.ink },
  panelText: { color: C.brown, fontSize: 13, lineHeight: 21 },
  sectionTiny: { fontSize: 12, fontWeight: '700', color: C.ink },
  consentButton: { minHeight: 49, backgroundColor: C.card, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  notice: { borderRadius: 12, borderWidth: 1, borderColor: '#E4C2A0', backgroundColor: C.card, padding: 12 },
  noticeText: { color: C.ink, fontSize: 12, lineHeight: 19 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(73,51,38,0.24)', justifyContent: 'center', alignItems: 'center', padding: 28 },
  modalCard: { width: '100%', maxWidth: 390, backgroundColor: C.card, borderRadius: 21, padding: 21, gap: 16 },
  modalTitle: { color: C.ink, fontWeight: '700', fontSize: 20 },
  modalDescription: { color: C.brown, fontSize: 13, lineHeight: 21 },
  modalCancel: { padding: 9, alignItems: 'center' },
  previewButton: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 12,
  backgroundColor: '#FFF9F0',
  paddingHorizontal: 16,
  paddingVertical: 16,
  borderRadius: 14,
  marginTop: 12,
},

previewText: {
  flex: 1,
  color: '#493326',
  fontSize: 14,
  fontWeight: '500',
},
});
