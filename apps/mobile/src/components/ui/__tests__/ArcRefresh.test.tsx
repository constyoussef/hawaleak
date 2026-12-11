import { Platform, Text } from 'react-native'
import { screen } from '@testing-library/react-native'
import { ArcRefresh } from '..'
import { renderUi } from './testUtils'

// jest's react-native preset replaces RefreshControl with a stub that never
// renders children; use the real one so the forwarding is actually exercised.
jest.mock('react-native/Libraries/Components/RefreshControl/RefreshControl', () =>
  jest.requireActual('react-native/Libraries/Components/RefreshControl/RefreshControl'),
)

describe('ArcRefresh', () => {
  // On Android, ScrollView/FlatList does cloneElement(refreshControl, { style },
  // <NativeScrollView/>): the scroll view arrives as `children`. If ArcRefresh
  // drops them, home/saved/category render nothing but the tab bar.
  it('forwards children and style to RefreshControl (Android)', () => {
    jest.replaceProperty(Platform, 'OS', 'android')
    renderUi(
      <ArcRefresh refreshing={false} onRefresh={jest.fn()} style={{ flex: 1 }}>
        <Text>child</Text>
      </ArcRefresh>,
    )
    expect(screen.getByText('child')).toBeTruthy()
    expect(screen.UNSAFE_getByType('AndroidSwipeRefreshLayout' as never)).toHaveStyle({ flex: 1 })
  })
})
