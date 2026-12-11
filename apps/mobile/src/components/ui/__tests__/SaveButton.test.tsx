import { useState } from 'react'
import { fireEvent, screen } from '@testing-library/react-native'
import { haptics } from '@/lib/haptics'
import { SaveButton } from '..'
import { renderUi } from './testUtils'

jest.mock('@/lib/haptics', () => ({
  haptics: { selection: jest.fn(), light: jest.fn() },
}))

beforeEach(() => jest.clearAllMocks())

function Harness({ initial = false }: { initial?: boolean }) {
  const [saved, setSaved] = useState(initial)
  return (
    <SaveButton
      saved={saved}
      onToggle={() => setSaved((v) => !v)}
      accessibilityLabel="save"
    />
  )
}

describe('SaveButton', () => {
  it('toggles and exposes the selected state', () => {
    renderUi(<Harness />)
    const button = screen.getByRole('button', { name: 'save' })
    expect(button).not.toBeSelected()
    fireEvent.press(button)
    expect(screen.getByRole('button', { name: 'save' })).toBeSelected()
    fireEvent.press(screen.getByRole('button', { name: 'save' }))
    expect(screen.getByRole('button', { name: 'save' })).not.toBeSelected()
  })

  it('fires a light haptic on save only', () => {
    renderUi(<Harness />)
    fireEvent.press(screen.getByRole('button', { name: 'save' }))
    expect(haptics.light).toHaveBeenCalledTimes(1)
    fireEvent.press(screen.getByRole('button', { name: 'save' }))
    expect(haptics.light).toHaveBeenCalledTimes(1)
  })

  it('calls onToggle for the media variant too', () => {
    const onToggle = jest.fn()
    renderUi(
      <SaveButton saved variant="media" size={48} onToggle={onToggle} />,
    )
    fireEvent.press(screen.getByRole('button'))
    expect(onToggle).toHaveBeenCalledTimes(1)
    expect(haptics.light).not.toHaveBeenCalled()
  })
})
