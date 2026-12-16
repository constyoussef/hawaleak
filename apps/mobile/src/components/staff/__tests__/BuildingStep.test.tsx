import { act, fireEvent, screen, waitFor } from '@testing-library/react-native'
import { UserRole } from '@hawaleak/types'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { useAuthStore } from '@/store/useAuthStore'
import { BuildingStep } from '../BuildingStep'

const mockCreate = jest.fn()
const mockLink = jest.fn()
const mockFix = jest.fn()

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))
jest.mock('@/lib/gpsFix', () => ({
  currentFix: () => mockFix(),
  GPS_FAILED_MESSAGE: 'gps failed',
  gpsFailedMessage: () => 'gps failed',
}))
const BUILDING = {
  id: 'b1',
  nameAr: 'برج النور',
  name: null,
  street: null,
  streetAr: 'شارع النصر',
  buildingNumber: null,
  lat: 30.5,
  lng: 31.8,
  entrances: [{ id: 'e1', kind: 'MAIN', lat: 30.5, lng: 31.8, descriptionAr: 'باب الشارع', isPrimary: true }],
  floors: [],
}
jest.mock('@/hooks/useBuildings', () => ({
  useNearbyBuildings: () => ({ isPending: false, isError: false, data: [{ ...BUILDING, distanceM: 18 }] }),
  useBuildingDetail: (id?: string) => ({ isError: false, data: id ? BUILDING : undefined }),
  useCreateBuilding: () => ({ mutateAsync: mockCreate, isPending: false }),
  useLinkPlace: () => ({ mutateAsync: mockLink, isPending: false }),
}))

const signIn = (role: UserRole) =>
  useAuthStore.setState({ user: { id: 'u', role } as never, token: 't', hydrated: true })

const render = () => renderUi(<BuildingStep placeId="p1" lat={30.5} lng={31.8} />)

beforeEach(() => {
  jest.clearAllMocks()
  mockFix.mockResolvedValue({ lat: 30.5, lng: 31.8, accuracyM: 6 })
})

describe('BuildingStep', () => {
  it.each([UserRole.PLACE_OWNER, UserRole.USER])('is hidden for a %s', (role) => {
    signIn(role)
    render()
    expect(screen.queryByText('المكان ده جوه مبنى؟')).toBeNull()
  })

  it('is hidden when signed out', () => {
    useAuthStore.setState({ user: null, token: null, hydrated: true })
    render()
    expect(screen.queryByText('المكان ده جوه مبنى؟')).toBeNull()
  })

  it.each([UserRole.DATA_ENTRY, UserRole.ADMIN])('asks a %s whether the place is inside a building', (role) => {
    signIn(role)
    render()
    expect(screen.getByText('المكان ده جوه مبنى؟')).toBeTruthy()
  })

  it('links the place to a nearby building with floor, unit and entrance', async () => {
    signIn(UserRole.DATA_ENTRY)
    mockLink.mockResolvedValue(undefined)
    render()
    fireEvent.press(screen.getByText('أيوه، جوه مبنى'))
    fireEvent.press(screen.getByText('برج النور · شارع النصر'))
    // Floor chips come from the shared vocabulary.
    for (const label of ['بدروم', 'أرضي', 'ميزانين', 'العاشر']) expect(screen.getByText(label)).toBeTruthy()
    fireEvent.press(screen.getByText('الثاني'))
    fireEvent.changeText(screen.getByLabelText('رقم الشقة أو المحل (لو موجود)'), 'شقة 5')
    fireEvent.press(screen.getByText('باب الشارع'))
    await act(async () => fireEvent.press(screen.getByText('اربط المكان')))
    expect(mockLink).toHaveBeenCalledWith(
      expect.objectContaining({
        placeId: 'p1',
        floor: { level: 2, label: 'Second', labelAr: 'الثاني' },
        unitLabel: 'شقة 5',
        entrance: { id: 'e1' },
        useBuildingPoint: false,
      }),
    )
    expect(screen.getByText('اتربط المكان بالمبنى')).toBeTruthy()
  })

  it('"no" ends the step without any call', () => {
    signIn(UserRole.DATA_ENTRY)
    render()
    fireEvent.press(screen.getByText('لا، على الشارع'))
    expect(mockLink).not.toHaveBeenCalled()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('a new building is made at the GPS fix; a 409 shows candidates and "مبنى تاني فعلاً" confirms', async () => {
    signIn(UserRole.DATA_ENTRY)
    mockCreate.mockRejectedValueOnce({
      response: { data: { code: 'NEARBY_BUILDINGS', candidates: [{ ...BUILDING, nameAr: 'برج قريب', distanceM: 9 }] } },
    })
    mockCreate.mockResolvedValueOnce({ building: BUILDING, entranceId: 'e1' })
    render()
    fireEvent.press(screen.getByText('أيوه، جوه مبنى'))
    await act(async () => fireEvent.press(screen.getByText('مبنى جديد')))
    expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ confirmNew: false, fix: expect.objectContaining({ accuracyM: 6 }) }))
    expect(screen.getByText('فيه مبنى قريب منك. اختاره، أو أكّد إنه مبنى تاني.')).toBeTruthy()
    expect(screen.getByText(/برج قريب/)).toBeTruthy()
    await act(async () => fireEvent.press(screen.getByText('مبنى تاني فعلاً')))
    expect(mockCreate).toHaveBeenLastCalledWith(expect.objectContaining({ confirmNew: true }))
    await waitFor(() => expect(screen.getByText('اربط المكان')).toBeTruthy())
  })

  it('shows the GPS message when no fix can be taken', async () => {
    signIn(UserRole.DATA_ENTRY)
    mockFix.mockRejectedValue(new Error('perm'))
    render()
    fireEvent.press(screen.getByText('أيوه، جوه مبنى'))
    await act(async () => fireEvent.press(screen.getByText('مبنى جديد')))
    expect(screen.getByText('gps failed')).toBeTruthy()
    expect(mockCreate).not.toHaveBeenCalled()
  })

  it('shows the Arabic message of a link error', async () => {
    signIn(UserRole.DATA_ENTRY)
    mockLink.mockRejectedValue({ response: { data: { code: 'BUILDING_ARCHIVED' } } })
    render()
    fireEvent.press(screen.getByText('أيوه، جوه مبنى'))
    fireEvent.press(screen.getByText('برج النور · شارع النصر'))
    await act(async () => fireEvent.press(screen.getByText('اربط المكان')))
    expect(screen.getByText('المبنى ده متأرشف. اختار مبنى تاني.')).toBeTruthy()
  })
})
