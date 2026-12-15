import { useState } from 'react'
import { act, fireEvent, screen } from '@testing-library/react-native'
import type { Category } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { EMPTY_DRAFT, type QuickAddDraft } from '@/store/useQuickAddDraft'
import { QuickAddForm } from '../QuickAddForm'

// The six built-ins plus a category added in the admin (no legacy type).
const BAKERY: Category = {
  id: 'cat_bakery',
  slug: 'bakery',
  nameAr: 'مخبز',
  nameEn: 'Bakery',
  pluralAr: 'مخابز',
  pluralEn: 'Bakeries',
  icon: 'nutrition',
  colorKey: 'cyan',
  sort: 7,
  supportsDoctors: false,
  keywords: [],
  legacyType: null,
  attributes: [
    {
      key: 'bread',
      type: 'CHOICE',
      labelAr: 'نوع العيش',
      labelEn: 'Bread',
      unit: null,
      options: [
        { value: 'baladi', labelAr: 'بلدي', labelEn: 'Baladi', keywords: [] },
        { value: 'fino', labelAr: 'فينو', labelEn: 'Fino', keywords: [] },
      ],
      filterable: true,
      showOnCard: true,
      sort: 1,
    },
    { key: 'homeDelivery', type: 'BOOL', labelAr: 'توصيل للبيت', labelEn: 'Home delivery', unit: null, options: [], filterable: false, showOnCard: false, sort: 2 },
  ],
}
jest.mock('@/hooks/useCategories', () => ({
  useCategories: () => [...jest.requireActual('@/lib/categories').BUILTIN_CATEGORIES, BAKERY],
}))
jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('expo-location', () => ({}))
jest.mock('../PinAdjuster', () => ({ PinAdjuster: () => null }))
jest.mock('@/lib/photos', () => ({
  captureStorefront: jest.fn(),
  uploadPlacePhoto: jest.fn(),
}))
jest.mock('@/hooks/useStaffPlaces', () => ({
  useNearbyDuplicates: () => ({
    data: [
      {
        id: 'x',
        type: 'PHARMACY',
        name: 'Near',
        nameAr: 'صيدلية جنبك',
        distanceKm: 0.02,
      },
    ],
  }),
}))

function Harness({
  initial,
  onSubmit,
  saved,
}: {
  initial: QuickAddDraft
  onSubmit: jest.Mock
  saved?: { categoryId: string; attributes: Record<string, string | boolean | string[]> }
}) {
  const [draft, setDraft] = useState(initial)
  return (
    <QuickAddForm
      draft={draft}
      update={(p) => setDraft((d) => ({ ...d, ...p }))}
      onSubmit={onSubmit}
      submitLabel="حفظ المكان"
      saved={saved}
    />
  )
}

describe('QuickAddForm', () => {
  it('blocks saving until category, location and name are set', () => {
    const onSubmit = jest.fn()
    renderUi(<Harness initial={EMPTY_DRAFT} onSubmit={onSubmit} />)
    expect(screen.getByText('لازم: الفئة، الموقع، والاسم')).toBeTruthy()
    fireEvent.press(screen.getByText('حفظ المكان'))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('category tiles are a single choice; each shows its own fields', () => {
    renderUi(<Harness initial={EMPTY_DRAFT} onSubmit={jest.fn()} />)
    expect(screen.queryByText('قياس ضغط الدم')).toBeNull()
    fireEvent.press(screen.getByRole('radio', { name: 'صيدلية' }))
    expect(
      screen.getByRole('radio', { name: 'صيدلية' }).props.accessibilityState
        .selected,
    ).toBe(true)
    expect(screen.getByText('قياس ضغط الدم')).toBeTruthy()
    // A category added in the admin brings its fields with it.
    fireEvent.press(screen.getByRole('radio', { name: 'مخبز' }))
    expect(screen.queryByText('قياس ضغط الدم')).toBeNull()
    expect(screen.getByText('نوع العيش')).toBeTruthy()
    expect(screen.getByText('توصيل للبيت')).toBeTruthy()
  })

  it('sends a new category and its fields', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined)
    renderUi(
      <Harness
        initial={{ ...EMPTY_DRAFT, categoryId: 'cat_bakery', nameAr: 'مخبز النور', lat: 30.7, lng: 31.8 }}
        onSubmit={onSubmit}
      />,
    )
    fireEvent.press(screen.getByText('فينو'))
    await act(async () => {
      fireEvent.press(screen.getByText('حفظ المكان'))
    })
    const input = onSubmit.mock.calls[0][0]
    expect(input.categoryId).toBe('cat_bakery')
    expect(input.type).toBeUndefined()
    expect(input.attributes).toEqual({ bread: 'fino' })
  })

  it('editing keeps an old value that is not an option and sends only changes', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined)
    const saved = { categoryId: 'cat_restaurant', attributes: { cuisine: 'فول وطعمية', tableReservation: true } }
    renderUi(
      <Harness
        initial={{ ...EMPTY_DRAFT, categoryId: 'cat_restaurant', nameAr: 'مطعم', lat: 30.7, lng: 31.8, attributes: saved.attributes }}
        saved={saved}
        onSubmit={onSubmit}
      />,
    )
    expect(screen.getByText('فول وطعمية (قيمة قديمة)')).toBeTruthy()
    fireEvent(screen.getByRole('switch', { name: 'جلسات خارجية' }), 'valueChange', true)
    await act(async () => {
      fireEvent.press(screen.getByText('حفظ المكان'))
    })
    expect(onSubmit.mock.calls[0][0].attributes).toEqual({ outdoorSeating: true })
  })

  it('warns about a nearby place of the same type', () => {
    renderUi(
      <Harness
        initial={{
          ...EMPTY_DRAFT,
          categoryId: 'cat_pharmacy',
          lat: 30.7,
          lng: 31.8,
        }}
        onSubmit={jest.fn()}
      />,
    )
    expect(
      screen.getByText(/فيه مكان قريب بنفس النوع: صيدلية جنبك/),
    ).toBeTruthy()
  })

  it('submits a ready draft and shows a failure inline', async () => {
    const onSubmit = jest.fn().mockRejectedValue(new Error('net'))
    renderUi(
      <Harness
        initial={{
          ...EMPTY_DRAFT,
          categoryId: 'cat_pharmacy',
          nameAr: 'صيدلية',
          lat: 30.7,
          lng: 31.8,
        }}
        onSubmit={onSubmit}
      />,
    )
    await act(async () => {
      fireEvent.press(screen.getByText('حفظ المكان'))
    })
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: 'cat_pharmacy',
        nameAr: 'صيدلية',
        lat: 30.7,
      }),
    )
    expect(
      screen.getByText(
        'الحفظ فشل. البيانات محفوظة على الموبايل، جرّب تاني لما النت يرجع.',
      ),
    ).toBeTruthy()
  })

  it('shows the outside-area reason for a 400 Outside every area', async () => {
    const onSubmit = jest.fn().mockRejectedValue({
      response: { status: 400, data: { message: 'Outside every area' } },
    })
    renderUi(
      <Harness
        initial={{ ...EMPTY_DRAFT, categoryId: 'cat_pharmacy', nameAr: 'صيدلية', lat: 30.7, lng: 31.8 }}
        onSubmit={onSubmit}
      />,
    )
    await act(async () => {
      fireEvent.press(screen.getByText('حفظ المكان'))
    })
    expect(screen.getByText(/المكان ده برّه مناطق حواليك/)).toBeTruthy()
    expect(screen.queryByText(/جرّب تاني لما النت يرجع/)).toBeNull()
  })

  describe('location payload (BL1.6b)', () => {
    const ready = {
      ...EMPTY_DRAFT,
      categoryId: 'cat_pharmacy',
      nameAr: 'صيدلية',
      lat: 30.5,
      lng: 31.8,
    }
    const submit = async (initial: QuickAddDraft, saved?: { categoryId: string; attributes: Record<string, never> }) => {
      const onSubmit = jest.fn().mockResolvedValue(undefined)
      renderUi(<Harness initial={initial} onSubmit={onSubmit} saved={saved} />)
      await act(async () => {
        fireEvent.press(screen.getByText('حفظ المكان'))
      })
      return onSubmit.mock.calls[0][0]
    }

    it('sends the whole-metre accuracy of an untouched fix', async () => {
      const input = await submit({ ...ready, accuracyM: 7.6, fixLat: 30.5, fixLng: 31.8 })
      expect(input.accuracyM).toBe(8)
    })

    it('omits it when the pin was panned more than 5 m from the fix', async () => {
      const input = await submit({ ...ready, lat: 30.5003, accuracyM: 7.6, fixLat: 30.5, fixLng: 31.8 })
      expect(input).not.toHaveProperty('accuracyM')
      expect(input.lat).toBe(30.5003)
    })

    it('keeps access details collapsed, and sends them trimmed when filled', async () => {
      const filled = { ...ready, landmarkAr: ' جنب البنك ', accessNotesAr: 'الدور التاني' }
      renderUi(<Harness initial={filled} onSubmit={jest.fn()} />)
      // Filled details open on their own.
      expect(screen.getByDisplayValue(' جنب البنك ')).toBeTruthy()
      const input = await submit(filled)
      expect(input).toMatchObject({ landmarkAr: 'جنب البنك', accessNotesAr: 'الدور التاني' })
    })

    it('the section is collapsed by default and nothing is sent when it stays empty', async () => {
      renderUi(<Harness initial={ready} onSubmit={jest.fn()} />)
      expect(screen.queryByText('علامة مميزة جنبه')).toBeNull()
      fireEvent.press(screen.getByLabelText('تفاصيل الوصول'))
      expect(screen.getByText('علامة مميزة جنبه')).toBeTruthy()
      const input = await submit(ready)
      expect(input).not.toHaveProperty('landmarkAr')
      expect(input).not.toHaveProperty('accessNotesAr')
    })
  })
})
