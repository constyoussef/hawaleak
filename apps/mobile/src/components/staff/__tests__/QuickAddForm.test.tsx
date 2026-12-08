import { useState } from 'react'
import { act, fireEvent, screen } from '@testing-library/react-native'
import { PlaceType } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { EMPTY_DRAFT, type QuickAddDraft } from '@/store/useQuickAddDraft'
import { QuickAddForm } from '../QuickAddForm'

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('expo-location', () => ({}))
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
}: {
  initial: QuickAddDraft
  onSubmit: jest.Mock
}) {
  const [draft, setDraft] = useState(initial)
  return (
    <QuickAddForm
      draft={draft}
      update={(p) => setDraft((d) => ({ ...d, ...p }))}
      onSubmit={onSubmit}
      submitLabel="حفظ المكان"
    />
  )
}

describe('QuickAddForm', () => {
  it('blocks saving until type, location and name are set', () => {
    const onSubmit = jest.fn()
    renderUi(<Harness initial={EMPTY_DRAFT} onSubmit={onSubmit} />)
    expect(screen.getByText('لازم: النوع، الموقع، والاسم')).toBeTruthy()
    fireEvent.press(screen.getByText('حفظ المكان'))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('type tiles are a single choice; pharmacy shows its extras', () => {
    renderUi(<Harness initial={EMPTY_DRAFT} onSubmit={jest.fn()} />)
    expect(screen.queryByText('قياس ضغط')).toBeNull()
    fireEvent.press(screen.getByRole('radio', { name: 'صيدلية' }))
    expect(
      screen.getByRole('radio', { name: 'صيدلية' }).props.accessibilityState
        .selected,
    ).toBe(true)
    expect(screen.getByText('قياس ضغط')).toBeTruthy()
  })

  it('warns about a nearby place of the same type', () => {
    renderUi(
      <Harness
        initial={{
          ...EMPTY_DRAFT,
          type: PlaceType.PHARMACY,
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
          type: PlaceType.PHARMACY,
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
        type: PlaceType.PHARMACY,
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
})
