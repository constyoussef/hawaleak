const impactAsync = jest.fn(() => Promise.resolve())
const selectionAsync = jest.fn(() => Promise.resolve())
const notificationAsync = jest.fn(() => Promise.reject(new Error('boom')))

function load(native: unknown) {
  jest.resetModules()
  jest.doMock('expo', () => ({ requireOptionalNativeModule: () => native }))
  jest.doMock('expo-haptics', () => ({
    impactAsync,
    selectionAsync,
    notificationAsync,
    ImpactFeedbackStyle: { Light: 'light' },
    NotificationFeedbackType: { Success: 's', Warning: 'w', Error: 'e' },
  }))
  return require('../haptics') as typeof import('../haptics')
}

beforeEach(() => jest.clearAllMocks())

describe('haptics with the native module present', () => {
  it('forwards each call to expo-haptics', () => {
    const { haptics } = load({})
    haptics.selection()
    haptics.light()
    haptics.success()
    expect(selectionAsync).toHaveBeenCalledTimes(1)
    expect(impactAsync).toHaveBeenCalledWith('light')
    expect(notificationAsync).toHaveBeenCalledWith('s')
  })

  it('swallows rejected native calls', async () => {
    const { haptics } = load({})
    expect(() => haptics.error()).not.toThrow()
    await Promise.resolve()
  })

  it('does nothing while disabled', () => {
    const { haptics, setHapticsEnabled } = load({})
    setHapticsEnabled(false)
    haptics.selection()
    expect(selectionAsync).not.toHaveBeenCalled()
    setHapticsEnabled(true)
    haptics.selection()
    expect(selectionAsync).toHaveBeenCalledTimes(1)
  })
})

describe('haptics with the native module absent', () => {
  it('is a no-op and never requires expo-haptics', () => {
    const { haptics } = load(null)
    expect(() => {
      haptics.selection()
      haptics.light()
      haptics.success()
      haptics.warning()
      haptics.error()
    }).not.toThrow()
    expect(selectionAsync).not.toHaveBeenCalled()
    expect(impactAsync).not.toHaveBeenCalled()
  })
})
