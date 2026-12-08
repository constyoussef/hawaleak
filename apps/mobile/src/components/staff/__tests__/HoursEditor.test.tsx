import { useState } from 'react'
import { fireEvent, screen } from '@testing-library/react-native'
import { renderUi } from '@/components/ui/__tests__/testUtils'
import { OptionSelect } from '@/components/forms/OptionSelect'
import type { HoursForm } from '@/lib/hoursForm'
import { HoursEditor } from '../HoursEditor'

jest.mock('@expo/vector-icons', () => ({
  Ionicons: Object.assign(() => null, { glyphMap: {} }),
}))

let latest: HoursForm
function Harness({ initial }: { initial: HoursForm }) {
  const [value, setValue] = useState(initial)
  latest = value
  return <HoursEditor value={value} onChange={setValue} />
}

const same: HoursForm = { mode: 'same', interval: { opens: 540, closes: 1380 }, closedDays: [] }

describe('HoursEditor', () => {
  it('marks a day off with a chip', () => {
    renderUi(<Harness initial={same} />)
    fireEvent.press(screen.getByText('الجمعة'))
    expect(latest).toMatchObject({ mode: 'same', closedDays: [5] })
  })

  it('per day: each day has a switch; off makes it إجازة', () => {
    renderUi(<Harness initial={same} />)
    fireEvent.press(screen.getByText('حسب اليوم'))
    expect(latest.mode).toBe('perDay')
    fireEvent(screen.getByLabelText('الجمعة فاتح'), 'valueChange', false)
    expect(latest.mode === 'perDay' && latest.days[5]).toBeNull()
    expect(screen.getByText('إجازة')).toBeTruthy()
  })

  it('24 hours drops the times', () => {
    renderUi(<Harness initial={same} />)
    fireEvent.press(screen.getByText('24 ساعة'))
    expect(latest).toEqual({ mode: 'always' })
  })
})

describe('OptionSelect', () => {
  it('opens a sheet and picks an option', () => {
    const onChange = jest.fn()
    renderUi(
      <OptionSelect
        label="بيفتح"
        value={1}
        options={[1, 2, 3]}
        format={(n) => `خيار ${n}`}
        onChange={onChange}
      />,
    )
    fireEvent.press(screen.getByLabelText('بيفتح: خيار 1'))
    fireEvent.press(screen.getByText('خيار 3'))
    expect(onChange).toHaveBeenCalledWith(3)
  })
})
