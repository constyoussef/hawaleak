import { act, fireEvent, screen } from '@testing-library/react-native'
import { StyleSheet, Text as RNText, View } from 'react-native'
import {
  Button,
  CategoryIcon,
  Chip,
  ConfirmDialog,
  SearchField,
  ErrorState,
  ListRow,
  ListSection,
  Sheet,
  StatusPill,
  TextField,
  Toggle,
  ToastProvider,
  useToast,
} from '..'
import { haptics } from '@/lib/haptics'
import { renderUi } from './testUtils'

jest.mock('@/lib/haptics', () => ({
  haptics: {
    selection: jest.fn(),
    light: jest.fn(),
    success: jest.fn(),
    warning: jest.fn(),
    error: jest.fn(),
  },
}))

beforeEach(() => jest.clearAllMocks())

const minutes = (m: number) => new Date(Date.now() + m * 60_000).toISOString()

describe('Button', () => {
  it.each(['primary', 'secondary', 'plain', 'destructive'] as const)(
    'renders the %s variant and fires onPress',
    (variant) => {
      const onPress = jest.fn()
      renderUi(<Button label="Go" variant={variant} onPress={onPress} />)
      fireEvent.press(screen.getByRole('button', { name: 'Go' }))
      expect(onPress).toHaveBeenCalledTimes(1)
    },
  )

  it('loading shows a spinner and blocks presses', () => {
    const onPress = jest.fn()
    renderUi(<Button label="Save" loading onPress={onPress} />)
    expect(screen.getByTestId('button-spinner')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'Save' }))
    expect(onPress).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled()
  })

  it('disabled blocks presses', () => {
    const onPress = jest.fn()
    renderUi(<Button label="Save" disabled onPress={onPress} />)
    fireEvent.press(screen.getByRole('button', { name: 'Save' }))
    expect(onPress).not.toHaveBeenCalled()
  })
})

describe('TextField', () => {
  it('shows the error caption and exposes it to accessibility', () => {
    renderUi(
      <TextField label="Name" value="" onChangeText={() => {}} error="مطلوب" />,
    )
    expect(screen.getByText('مطلوب')).toBeTruthy()
    expect(screen.getByLabelText('Name').props.accessibilityHint).toBe('مطلوب')
  })

  it('shows helper when there is no error and forwards changes', () => {
    const onChangeText = jest.fn()
    renderUi(
      <TextField label="Phone" value="" onChangeText={onChangeText} helper="مثال" ltr />,
    )
    expect(screen.getByText('مثال')).toBeTruthy()
    fireEvent.changeText(screen.getByLabelText('Phone'), '0100')
    expect(onChangeText).toHaveBeenCalledWith('0100')
  })
})

describe('Toggle', () => {
  it('calls onChange with the flipped value and shows the state title', () => {
    const onChange = jest.fn()
    renderUi(
      <Toggle value={false} onChange={onChange} title={{ on: 'فاتح', off: 'مقفول' }} />,
    )
    expect(screen.getByText('مقفول')).toBeTruthy()
    fireEvent.press(screen.getByRole('switch'))
    expect(onChange).toHaveBeenCalledWith(true)
  })
})

describe('ListRow / ListSection', () => {
  it('presses, renders a chevron and separates rows', () => {
    const onPress = jest.fn()
    renderUi(
      <ListSection>
        <ListRow title="One" chevron onPress={onPress} />
        <ListRow title="Two" value="v" />
      </ListSection>,
    )
    fireEvent.press(screen.getByRole('button', { name: 'One' }))
    expect(onPress).toHaveBeenCalled()
    expect(screen.getAllByTestId('list-separator')).toHaveLength(1)
    expect(screen.getByText('v')).toBeTruthy()
  })
})

describe('StatusPill', () => {
  const now = new Date()
  it('open', () => {
    renderUi(<StatusPill status={{ openNow: true, closesAt: minutes(300) }} now={now} />)
    expect(screen.getByTestId('status-pill-open')).toBeTruthy()
  })
  it('closing soon', () => {
    renderUi(<StatusPill status={{ openNow: true, closesAt: minutes(20) }} now={now} />)
    expect(screen.getByTestId('status-pill-closingSoon')).toBeTruthy()
  })
  it('closed', () => {
    renderUi(<StatusPill status={{ openNow: false, opensAt: minutes(300) }} now={now} />)
    expect(screen.getByTestId('status-pill-closed')).toBeTruthy()
  })
})

describe('CategoryIcon', () => {
  it('uses the given icon and falls back for unknown icon or colorKey', () => {
    renderUi(<CategoryIcon icon="medkit-outline" colorKey="teal" />)
    expect(screen.getByTestId('category-icon-medkit-outline', { includeHiddenElements: true })).toBeTruthy()
    renderUi(<CategoryIcon icon="nope" colorKey="nope" />)
    expect(screen.getByTestId('category-icon-ellipse-outline', { includeHiddenElements: true })).toBeTruthy()
  })
})

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers())
  afterEach(() => jest.useRealTimers())

  function Trigger() {
    const toast = useToast()
    return <Button label="show" onPress={() => toast.show('تم الحفظ')} />
  }

  it('shows the message then hides after the timeout', () => {
    renderUi(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    )
    expect(screen.queryByText('تم الحفظ')).toBeNull()
    fireEvent.press(screen.getByRole('button', { name: 'show' }))
    expect(screen.getByText('تم الحفظ')).toBeTruthy()
    act(() => {
      jest.advanceTimersByTime(2300)
    })
    expect(screen.queryByText('تم الحفظ')).toBeNull()
  })
})

describe('Sheet', () => {
  it('renders content only when visible', () => {
    const { rerender } = renderUi(
      <Sheet visible={false} onClose={() => {}}>
        <RNText>inside</RNText>
      </Sheet>,
    )
    expect(screen.queryByText('inside')).toBeNull()
    void rerender
    void View
  })

  it('shows content when visible and closes from the backdrop', () => {
    const onClose = jest.fn()
    renderUi(
      <Sheet visible onClose={onClose} title="T">
        <RNText>inside</RNText>
      </Sheet>,
    )
    expect(screen.getByText('inside')).toBeTruthy()
    fireEvent.press(screen.getByTestId('sheet-backdrop', { includeHiddenElements: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('marks the title as a header', () => {
    renderUi(
      <Sheet visible onClose={() => {}} title="Filters">
        <RNText>inside</RNText>
      </Sheet>,
    )
    expect(screen.getByRole('header', { name: 'Filters' })).toBeTruthy()
  })
})

describe('ConfirmDialog', () => {
  it('marks the title as a header', () => {
    renderUi(
      <ConfirmDialog
        visible
        title="Delete place?"
        confirmLabel="Delete"
        onConfirm={() => {}}
        onCancel={() => {}}
      />,
    )
    expect(screen.getByRole('header', { name: 'Delete place?' })).toBeTruthy()
  })
})

describe('Dynamic Type sizing', () => {
  it('Chip uses minHeight, not a fixed height', () => {
    renderUi(<Chip label="Open" />)
    const style = StyleSheet.flatten(screen.getByRole('button', { name: 'Open' }).props.style)
    expect(style.minHeight).toBe(36)
    expect(style.height).toBeUndefined()
  })

  it('SearchField uses minHeight, not a fixed height', () => {
    renderUi(<SearchField placeholder="Search" onPress={() => {}} />)
    const style = StyleSheet.flatten(screen.getByRole('search').props.style)
    expect(style.minHeight).toBe(56)
    expect(style.height).toBeUndefined()
  })
})

describe('Chip', () => {
  it('selected shows a check and the selected state', () => {
    renderUi(<Chip label="Open" selected />)
    expect(screen.getByRole('button', { name: 'Open' })).toBeSelected()
    expect(screen.getByTestId('chip-check')).toBeTruthy()
  })

  it('idle has no check and is not selected', () => {
    renderUi(<Chip label="Open" />)
    expect(screen.getByRole('button', { name: 'Open' })).not.toBeSelected()
    expect(screen.queryByTestId('chip-check')).toBeNull()
  })

  it('fires a selection haptic and onPress', () => {
    const onPress = jest.fn()
    renderUi(<Chip label="Open" onPress={onPress} />)
    fireEvent.press(screen.getByRole('button', { name: 'Open' }))
    expect(haptics.selection).toHaveBeenCalledTimes(1)
    expect(onPress).toHaveBeenCalledTimes(1)
  })

  it('disabled blocks presses', () => {
    const onPress = jest.fn()
    renderUi(<Chip label="Open" disabled onPress={onPress} />)
    fireEvent.press(screen.getByRole('button', { name: 'Open' }))
    expect(onPress).not.toHaveBeenCalled()
  })
})

describe('ErrorState', () => {
  it('is an alert with the default copy and a retry button', () => {
    const onRetry = jest.fn()
    renderUi(<ErrorState onRetry={onRetry} />)
    // The wrapper is not `accessible` (that would swallow the retry button), so query by prop.
    expect(screen.UNSAFE_getAllByProps({ accessibilityRole: 'alert' }).length).toBeGreaterThan(0)
    expect(screen.getByText('تعذر تحميل البيانات')).toBeTruthy()
    fireEvent.press(screen.getByRole('button', { name: 'إعادة المحاولة' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
