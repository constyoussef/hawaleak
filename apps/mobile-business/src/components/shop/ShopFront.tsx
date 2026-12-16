import { View } from 'react-native'
import type { MyBusiness, OwnerPlace } from '@hawaleak/types'
import { AppText, Banner, Chip } from '@/components/ui'
import { StatusSheet } from '@/components/branch/StatusSheet'
import { useStatusControl } from '@/components/branch/useStatusControl'
import { STATUS_TEXT } from '@/components/branch/StatusSection'
import { SHOP_TEXT, needsFor, statusLine } from '@/lib/shopFront'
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
              variant="hero"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.6}
              accessibilityRole="header"
              style={{
                color: c.isOpen ? colors.liveText : colors.ink2,
                textShadowColor: c.isOpen ? colors.live : 'transparent',
                textShadowRadius: c.isOpen ? 16 : 0,
                textShadowOffset: { width: 0, height: 0 },
              }}
            >
              {word}
            </AppText>
            <AppText variant="body" tone="ink2">
              {statusLine(place)}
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
          <NeedsList needs={needsFor(place, business)} onOpen={onOpenBranch} />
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
