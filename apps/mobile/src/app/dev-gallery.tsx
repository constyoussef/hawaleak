import { useState } from 'react'
import { FlatList, ScrollView, StyleSheet, View } from 'react-native'
import { Redirect, useRouter } from 'expo-router'
import {
  Arc,
  ArcRefresh,
  ArcRefreshIndicator,
  Banner,
  Button,
  CategoryIcon,
  Chip,
  ConfirmDialog,
  ContextBand,
  EmptyState,
  ErrorState,
  IconButton,
  ListRow,
  ListSection,
  Numeral,
  SaveButton,
  SearchField,
  SectionHeader,
  SegmentedControl,
  Sheet,
  Skeleton,
  SkeletonRow,
  StatusPill,
  Text,
  TextField,
  Thumbnail,
  Toggle,
  Wordmark,
  ToastBar,
  useToast,
  type ButtonVariant,
} from '@/components/ui'
import { CategoryTiles } from '@/components/places/CategoryTiles'
import { PlaceCover } from '@/components/places/PlaceCover'
import { space, useThemedStyles, type Theme } from '@/theme'
import type { Category, OpenStatus } from '@hawaleak/types'

/** Dev-only: every primitive in every state. Production builds redirect home. */
export default function GalleryRoute() {
  if (!__DEV__) return <Redirect href="/" />
  return <Gallery />
}

const inMinutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()
const OPEN: OpenStatus = { openNow: true, closesAt: inMinutes(300) }
const SOON: OpenStatus = { openNow: true, closesAt: inMinutes(25) }
const CLOSED: OpenStatus = { openNow: false, opensAt: inMinutes(600) }

const cat = (
  slug: string,
  pluralAr: string,
  icon: string,
  colorKey: string,
  supportsDoctors = false,
) =>
  ({
    id: slug,
    slug,
    pluralAr,
    icon,
    colorKey,
    supportsDoctors,
  }) as unknown as Category
const TILE_CATEGORIES = [
  cat('pharmacy', 'صيدليات', 'medkit', 'teal', true),
  cat('restaurant', 'مطاعم', 'restaurant', 'orange'),
  cat('cafe', 'كافيهات', 'cafe', 'brown'),
]

const VARIANTS: ButtonVariant[] = [
  'primary',
  'secondary',
  'plain',
  'destructive',
]

function Block({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  const styles = useThemedStyles(makeStyles)
  return (
    <View style={styles.block}>
      <SectionHeader title={title} />
      {children}
    </View>
  )
}

/** Pull the short list down: the refresh lasts 1.5 s. */
function RefreshDemo() {
  const [refreshing, setRefreshing] = useState(false)
  const onRefresh = () => {
    setRefreshing(true)
    setTimeout(() => setRefreshing(false), 1500)
  }
  return (
    <View style={{ height: 220 }}>
      <FlatList
        data={['1', '2', '3', '4']}
        keyExtractor={(i) => i}
        refreshControl={
          <ArcRefresh refreshing={refreshing} onRefresh={onRefresh} />
        }
        renderItem={({ item }) => <ListRow title={`Row ${item}`} />}
      />
      <ArcRefreshIndicator refreshing={refreshing} />
    </View>
  )
}

function Gallery() {
  const styles = useThemedStyles(makeStyles)
  const toast = useToast()
  const router = useRouter()
  const [chip, setChip] = useState(true)
  const [saved, setSaved] = useState(false)
  const [open, setOpen] = useState(true)
  const [seg, setSeg] = useState('a')
  const [text, setText] = useState('')
  const [phone, setPhone] = useState('01012345678')
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [destructive, setDestructive] = useState(false)

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Block title="AI workspace">
        <Button label="Open prototype (/ai)" variant="secondary" onPress={() => router.push('/ai')} />
      </Block>

      <Block title="Text">
        {(
          [
            'largeTitle',
            'title1',
            'title2',
            'headline',
            'body',
            'callout',
            'label',
            'caption',
            'micro',
          ] as const
        ).map((v) => (
          <Text key={v} variant={v}>{`${v} — حواليك`}</Text>
        ))}
        <Text variant="body" color="danger">
          danger
        </Text>
      </Block>

      <Block title="Button">
        {VARIANTS.map((v) => (
          <View key={v} style={styles.row}>
            <Button label={v} variant={v} />
            <Button label="lg" variant={v} size="lg" icon="call-outline" />
            <Button label="loading" variant={v} loading />
            <Button label="disabled" variant={v} disabled />
          </View>
        ))}
        <Button label="Full width" fullWidth />
        <View style={styles.row}>
          <IconButton icon="heart-outline" accessibilityLabel="like" />
          <IconButton
            icon="share-outline"
            accessibilityLabel="share"
            variant="media"
          />
        </View>
      </Block>

      <Block title="Chip / SearchField">
        <View style={styles.row}>
          <Chip
            label="Selected"
            selected={chip}
            onPress={() => setChip(!chip)}
          />
          <Chip
            label="Plain"
            selected={!chip}
            onPress={() => setChip(!chip)}
            icon="time-outline"
          />
        </View>
        <SearchField placeholder="ابحث" onPress={() => {}} />
      </Block>

      <Block title="TextField">
        <TextField
          label="Name"
          value={text}
          onChangeText={setText}
          placeholder="اسم المكان"
          helper="Helper text"
        />
        <TextField
          label="Phone (ltr)"
          value={phone}
          onChangeText={setPhone}
          ltr
          keyboardType="phone-pad"
        />
        <TextField
          label="With error"
          value=""
          onChangeText={() => {}}
          error="الحقل مطلوب"
        />
        <TextField
          label="Multiline"
          value={text}
          onChangeText={setText}
          multiline
        />
      </Block>

      <Block title="Toggle / SegmentedControl">
        <Toggle
          value={open}
          onChange={setOpen}
          title={{ on: 'فاتح الآن', off: 'مقفول الآن' }}
          subtitle={{ on: 'الناس شايفاك فاتح', off: 'اضغط لتفتح' }}
        />
        <SegmentedControl
          value={seg}
          onChange={setSeg}
          options={[
            { value: 'a', label: 'تلقائي' },
            { value: 'b', label: 'فاتح' },
            { value: 'c', label: 'داكن' },
          ]}
        />
      </Block>

      <Block title="ListSection / ListRow">
        <ListSection header="Header" footer="Footer text">
          <ListRow
            icon="medkit-outline"
            colorKey="teal"
            title="With chevron"
            subtitle="Subtitle"
            chevron
            onPress={() => {}}
          />
          <ListRow
            icon="restaurant-outline"
            colorKey="orange"
            title="With value"
            value="Value"
          />
          <ListRow
            title="Dimmed"
            subtitle={<StatusPill status={OPEN} />}
            dimmed
            tall
          />
        </ListSection>
      </Block>

      <Block title="SaveButton (plain, then media over a cover)">
        <View style={styles.row}>
          <SaveButton saved={saved} onToggle={() => setSaved((v) => !v)} />
          <SaveButton
            saved={saved}
            size={48}
            onToggle={() => setSaved((v) => !v)}
          />
        </View>
        <PlaceCover colorKey="teal" icon="medkit" categoryWord="صيدلية">
          <SaveButton
            saved={saved}
            variant="media"
            onToggle={() => setSaved((v) => !v)}
          />
        </PlaceCover>
      </Block>

      <Block title="ArcRefresh (pull the list down)">
        <RefreshDemo />
      </Block>

      <Block title="Haptics">
        <Text variant="caption" color="ink2">
          Haptics fire on Chip, SegmentedControl, tab change, Toggle and
          SaveButton (save only). Test on a device: they do nothing in the
          simulator or on a binary without expo-haptics.
        </Text>
      </Block>

      <Block title="Arc / Numeral / Wordmark">
        <View style={styles.row}>
          <Arc size={48} />
          <Arc size={48} quarters={3} color="warm" dot={10} />
          <Arc size={48} quarters={1} color="brand" />
        </View>
        <View style={styles.row}>
          <Numeral value="350" unit="م" />
          <Numeral value="1.2" unit="كم" size="lg" />
        </View>
        <Wordmark />
      </Block>

      <Block title="ContextBand">
        <ContextBand
          icon="moon"
          kicker="بالليل"
          title="صيدليات فاتحة دلوقتي"
          caption="صيدلية النور · فاتح لحد 2 ص"
          onPress={() => {}}
        />
        <ContextBand
          icon="sunny"
          kicker="النهارده"
          title="دكاترة بيكشفوا"
          count="12"
          countUnit="دكتور"
          onPress={() => {}}
        />
      </Block>

      <Block title="PlaceCover">
        <PlaceCover colorKey="teal" icon="medkit" categoryWord="صيدلية">
          <IconButton
            icon="chevron-forward"
            accessibilityLabel="back"
            variant="media"
          />
        </PlaceCover>
        <PlaceCover colorKey="orange" icon="restaurant" categoryWord="مطعم" />
      </Block>

      <Block title="CategoryTiles (featured)">
        <CategoryTiles
          categories={TILE_CATEGORIES}
          onPress={() => {}}
          onDoctorsPress={() => {}}
          featured="pharmacy"
        />
        <CategoryTiles categories={TILE_CATEGORIES} onPress={() => {}} />
      </Block>

      <Block title="StatusPill / CategoryIcon">
        <View style={styles.row}>
          <StatusPill status={OPEN} />
          <StatusPill status={SOON} />
          <StatusPill status={CLOSED} />
        </View>
        <View style={styles.row}>
          <CategoryIcon icon="medkit-outline" colorKey="teal" />
          <CategoryIcon icon="cafe-outline" colorKey="brown" />
          <CategoryIcon icon="not-an-icon" colorKey="nope" />
        </View>
      </Block>

      <Block title="Feedback">
        <Button
          label="Show toast"
          variant="secondary"
          onPress={() => toast.show('تم الحفظ')}
        />
        <ToastBar message="Static toast bar" />
        <Banner message="Info banner" />
        <Banner
          variant="offline"
          message="مفيش اتصال بالإنترنت"
          action={{ label: 'إعادة', onPress: () => {} }}
        />
        <Banner variant="warning" message="Warning banner" />
        <Button
          label="Open sheet"
          variant="secondary"
          onPress={() => setSheet(true)}
        />
        <Button
          label="Confirm dialog"
          variant="secondary"
          onPress={() => {
            setDestructive(false)
            setConfirm(true)
          }}
        />
        <Button
          label="Destructive confirm"
          variant="destructive"
          onPress={() => {
            setDestructive(true)
            setConfirm(true)
          }}
        />
      </Block>

      <Block title="States">
        <EmptyState
          title="مفيش نتائج"
          helper="جرب كلمة تانية"
          action={{ label: 'إضافة', onPress: () => {} }}
        />
        <ErrorState onRetry={() => {}} />
        <SkeletonRow />
        <Skeleton height={20} width="50%" />
        <View style={styles.row}>
          <Thumbnail />
          <Thumbnail uri="https://invalid.example/x.jpg" />
        </View>
      </Block>

      <Sheet visible={sheet} onClose={() => setSheet(false)} title="Sheet">
        <Text variant="body">Sheet content</Text>
      </Sheet>
      <ConfirmDialog
        visible={confirm}
        title="تأكيد؟"
        message="مش هينفع تتراجع"
        confirmLabel="تأكيد"
        destructive={destructive}
        onConfirm={() => setConfirm(false)}
        onCancel={() => setConfirm(false)}
      />
    </ScrollView>
  )
}

const makeStyles = (_t: Theme) =>
  StyleSheet.create({
    content: { padding: space.lg, gap: space.xl, paddingBottom: space.max },
    block: { gap: space.md },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: space.sm,
    },
  })
