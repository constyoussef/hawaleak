import { View } from 'react-native'
import { useLocale } from '@hawaleak/i18n'
import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { useBranchText } from '@/i18n/branch'
import { AppText, Banner, Chip } from '@/components/ui'
import { StatusSheet } from '@/components/branch/StatusSheet'
import { useStatusControl } from '@/components/branch/useStatusControl'
import { needsFor, shopText, statusLine } from '@/lib/shopFront'
import { space, useTheme } from '@/theme'
import { NeedsList } from './NeedsList'
import { OpenSwitch } from './OpenSwitch'
import { PreviewCard } from './PreviewCard'
import { ShopSign } from './ShopSign'
import { Stage } from './Stage'

interface Props {
  place: OwnerPlace
  business: MyBusiness['business']
  canEdit: boolean
  branches: OwnerPlace[]
  onSelect: (id: string) => void
  onPlace: (p: OwnerPlace) => void
  onOpenBranch: () => void
}

/** The home: a lit or dimmed sign, one big switch, what customers see, and what needs you. */
export function ShopFront({ place, business, canEdit, branches, onSelect, onPlace, onOpenBranch }: Props) {
  const { colors } = useTheme()
  const c = useStatusControl(place, onPlace)
  const { locale } = useLocale()
  const SHOP_TEXT = shopText(locale)
  const STATUS_TEXT = useBranchText().status
  const word = c.isOpen ? STATUS_TEXT.open : STATUS_TEXT.closed
  const name = place.nameAr || place.name
  return (
    <View style={{ gap: space.xl }}>
      <Stage lit={c.isOpen}>
        {branches.length > 1 ? (
          <View style={{ gap: space.sm, padding: space.lg, paddingBottom: space.md }}>
            <AppText variant="label" tone="ink2">
              {SHOP_TEXT.branch}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {branches.map((b) => (
                <Chip key={b.id} label={b.nameAr || b.name} selected={b.id === place.id} strong onPress={() => onSelect(b.id)} />
              ))}
            </View>
          </View>
        ) : null}
        <ShopSign name={name} subtitle={business.nameAr || business.name} lit={c.isOpen} />
      </Stage>

      <View style={{ paddingHorizontal: space.lg, gap: space.xl }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <AppText
              variant="statusWord"
              numberOfLines={1}
              accessibilityRole="header"
              style={{ color: c.isOpen ? colors.liveText : colors.ink2 }}
            >
              {word}
            </AppText>
            <AppText variant="body" tone="ink2">
              {statusLine(place, new Date(), locale)}
            </AppText>
          </View>
          <OpenSwitch
            open={c.isOpen}
            label={c.isOpen ? SHOP_TEXT.switchClose : SHOP_TEXT.switchOpen}
            disabled={!canEdit}
            onPress={c.ask}
          />
        </View>

        {!canEdit ? <Banner message={SHOP_TEXT.viewOnly} /> : null}
        {c.saver.error && !c.sheet ? <Banner variant="warning" message={c.saver.error} /> : null}
        {c.override && canEdit ? (
          <Chip label={STATUS_TEXT.clear} selected={false} onPress={() => void c.clear()} />
        ) : null}

        <View style={{ gap: space.md }}>
          <AppText variant="sectionHeading">{SHOP_TEXT.previewTitle}</AppText>
          <PreviewCard place={place} canEdit={canEdit} onEdit={onOpenBranch} />
        </View>

        <View style={{ gap: space.sm }}>
          <AppText variant="sectionHeading">{SHOP_TEXT.needsTitle}</AppText>
          <NeedsList needs={needsFor(place, business, new Date(), locale)} onOpen={onOpenBranch} />
        </View>
      </View>

      <StatusSheet
        visible={c.sheet}
        isOpen={c.isOpen}
        saving={c.saver.saving}
        error={c.saver.error}
        onClose={() => c.setSheet(false)}
        onPick={(k) => void c.flipUntil(k)}
      />
    </View>
  )
}
