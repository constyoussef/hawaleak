import {
  StyleSheet,
  Text,
  View,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  StatusBar,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { Header } from '../../src/components/Header'
import { MoodCard } from '../../src/components/MoodCard'
import { MOOD_OPTIONS, useMoodStore } from '../../store/useMoodStore'

export default function HomeScreen() {
  const { selectedMoodId, setSelectedMood } = useMoodStore()

  const handleConfirm = () => {
    const selectedOption = MOOD_OPTIONS.find((m) => m.id === selectedMoodId)
    console.log('Selected Mood:', selectedOption?.title)
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor="#121212" />
      <Header />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero Title & Subtitle */}
        <View style={styles.titleSection}>
          <Text style={styles.mainHeading}>كيف تشعر الآن؟</Text>
          <Text style={styles.subHeading}>
            اختر مزاجك الحالي وسنقوم بترشيح أفضل الأماكن المناسبة لك
          </Text>
        </View>

        {/* 2-Column Grid of Mood Options */}
        <View style={styles.gridContainer}>
          {MOOD_OPTIONS.map((item) => (
            <MoodCard
              key={item.id}
              item={item}
              isSelected={selectedMoodId === item.id}
              onPress={() => setSelectedMood(item.id)}
            />
          ))}
        </View>

        {/* Action Button: Confirm Selection */}
        <TouchableOpacity
          style={styles.confirmButton}
          onPress={handleConfirm}
          activeOpacity={0.85}
        >
          <Ionicons name="arrow-back-outline" size={20} color="#FFFFFF" />
          <Text style={styles.confirmButtonText}>تأكيد الاختيار</Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#121212',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  titleSection: {
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 20,
    paddingHorizontal: 12,
  },
  mainHeading: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  subHeading: {
    color: '#9CA3AF',
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 20,
  },
  gridContainer: {
    flexDirection: 'row-reverse', // RTL layout for Arabic
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  confirmButton: {
    backgroundColor: '#B4232A',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 20,
    flexDirection: 'row-reverse', // Arrow on left in RTL
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    marginTop: 8,
    shadowColor: '#B4232A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  confirmButtonText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
})
