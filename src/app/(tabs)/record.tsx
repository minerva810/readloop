import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ReadingRecordBody } from '../../components/reading-qa';
import { ScrollableProfileTopBar } from '../../components/ProfileButton';
import { WallpaperScreen } from '../../components/WallpaperScreen';
import { REFLECTIONS_PER_PAGE } from '../../domain';
import { useReadLoop } from '../../store';
import { Button } from '../../ui';

const C = { bg: '#F5E9D8', card: '#FFF9F0', ink: '#493326', brown: '#89654C', orange: '#D99560', sage: '#59634F', sageLight: '#E0E3D2', line: '#E5D5C5' };

export default function RecordScreen() {
  const { snapshot } = useReadLoop();
  const [visibleCount, setVisibleCount] = useState(REFLECTIONS_PER_PAGE);
  const records = [...snapshot.reflections].sort((a, b) => b.day.localeCompare(a.day));
  const analyzed = records.filter(r => r.status === 'completed').length;
  const bookCount = new Set(records.map(r => r.user_book_id)).size;
  const visible = records.slice(0, visibleCount);
  const nextCount = Math.min(REFLECTIONS_PER_PAGE, records.length - visible.length);

  return (
    <WallpaperScreen>
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <ScrollableProfileTopBar />
      <Text style={s.title}>독서 기록</Text>
      <Text style={s.subtitle}>책 속에서 발견한 생각을 모아보세요.</Text>
      <View style={s.summary}>
        <View style={s.stat}><Text style={s.statLabel}>나의 기록</Text><Text style={s.statValue}>{records.length}<Text style={s.unit}>개</Text></Text></View>
        <View style={s.divider} />
        <View style={s.stat}><Text style={s.statLabel}>기록한 도서</Text><Text style={s.statValue}>{bookCount}<Text style={s.unit}>권</Text></Text></View>
        <View style={s.divider} />
        <View style={s.stat}><Text style={s.statLabel}>분석 완료</Text><Text style={s.statValue}>{analyzed}<Text style={s.unit}>개</Text></Text></View>
      </View>
      <Pressable accessibilityRole="button" style={s.primary} onPress={() => router.navigate('/(tabs)/library')}>
        <Ionicons name="add" size={21} color={C.ink} /><Text style={s.buttonText}>새로운 독서 기록 작성</Text>
      </Pressable>
      <View style={s.links}>
  <Pressable
    accessibilityRole="button"
    style={s.link}
    onPress={() => router.navigate('/analysis')}
  >
    <Ionicons
      name="analytics-outline"
      size={20}
      color={C.sage}
    />
    <Text style={s.linkText}>AI 기록 분석</Text>
  </Pressable>
</View>

      {visible.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="reader-outline" size={34} color={C.sage}/>
          <Text style={s.bookTitle}>아직 작성한 기록이 없어요</Text>
          <Text style={s.body}>서재에서 책을 선택하고 첫 번째 기록을 남겨보세요.</Text>
        </View>
      ) : visible.map(record => {
        const shelf = snapshot.library.find(b => b.id === record.user_book_id);
        const status = record.status === 'completed' ? '분석 완료' : record.status === 'processing' ? '분석 중' : record.status === 'failed' ? '분석 실패' : '분석 전';
        return (
          <Pressable key={record.id} accessibilityRole="button" disabled={!shelf} style={s.card} onPress={() => {
            if (shelf) router.push({ pathname: '/book/[id]', params: { id: shelf.id } });
          }}>
            <View style={s.cardTop}><Text style={s.date}>{record.day}</Text><View style={s.status}><Text style={s.statusText}>{status}</Text></View></View>
            <View style={s.titleRow}><Text style={[s.bookTitle,{flex:1}]} numberOfLines={2}>{shelf?.book.title || '삭제된 도서'}</Text>{shelf && <Ionicons name="chevron-forward" size={17} color={C.brown}/>}</View>
            <ReadingRecordBody body={record.body} compact />
            <View style={s.cardBottom}><Text style={s.caption}>{record.start_page}p – {record.end_page}p</Text><Text style={s.rating}>{'★'.repeat(Math.max(0,Math.min(5,Math.round(record.rating || 0))))}{'☆'.repeat(5-Math.max(0,Math.min(5,Math.round(record.rating || 0))))}</Text></View>
          </Pressable>
        );
      })}
      {nextCount > 0 && (
        <Button
          secondary
          title={`기록 ${nextCount}개 더보기`}
          onPress={() => setVisibleCount((count) => count + REFLECTIONS_PER_PAGE)}
        />
      )}
    </ScrollView>
    </WallpaperScreen>
  );
}
const s = StyleSheet.create({
  screen:{flex:1,backgroundColor:'transparent'},content:{width:'100%',maxWidth:430,alignSelf:'center',paddingHorizontal:20,paddingTop:16,paddingBottom:130,gap:13},
  title:{color:C.ink,fontSize:24,fontWeight:'700'},subtitle:{color:C.brown,fontSize:14,lineHeight:21},
  summary:{backgroundColor:C.card,borderRadius:20,paddingVertical:20,paddingHorizontal:8,flexDirection:'row',alignItems:'center'},
  stat:{flex:1,alignItems:'center',gap:8},statLabel:{color:C.brown,fontSize:11},statValue:{color:C.ink,fontSize:23,fontWeight:'700'},unit:{fontSize:12,fontWeight:'500'},divider:{width:1,height:36,backgroundColor:C.line},
  primary:{backgroundColor:C.orange,borderRadius:24,minHeight:48,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:7},buttonText:{color:C.ink,fontSize:14,fontWeight:'700'},
  links:{flexDirection:'row',gap:8},link:{flex:1,minHeight:50,borderRadius:16,backgroundColor:C.card,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:5,paddingHorizontal:5},linkText:{color:C.sage,fontSize:12,fontWeight:'700'},
  sectionHeading:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginTop:12},heading:{color:C.ink,fontSize:17,fontWeight:'700'},caption:{color:C.brown,fontSize:12},
  filters:{flexDirection:'row',flexWrap:'wrap',gap:6},chip:{backgroundColor:C.card,borderRadius:18,paddingVertical:9,paddingHorizontal:12},chipSelected:{backgroundColor:C.sage},chipText:{color:C.brown,fontSize:12,fontWeight:'600'},chipTextSelected:{color:C.card},
  card:{backgroundColor:C.card,borderRadius:18,padding:17,gap:11},cardTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},date:{color:C.brown,fontSize:12},status:{backgroundColor:C.sageLight,borderRadius:12,paddingVertical:5,paddingHorizontal:9},statusText:{fontSize:11,color:C.sage,fontWeight:'600'},titleRow:{flexDirection:'row',alignItems:'center',gap:8},bookTitle:{color:C.ink,fontSize:16,fontWeight:'700'},body:{color:C.brown,fontSize:14,lineHeight:22},cardBottom:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderTopWidth:1,borderTopColor:C.line,paddingTop:10},rating:{color:C.brown,fontSize:15,letterSpacing:1},empty:{backgroundColor:C.card,borderRadius:18,padding:24,alignItems:'center',gap:12},
});
