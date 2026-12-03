import { DoctorTitle, Specialty } from '@hawaleak/types'
import {
  EMPTY_DOCTOR_FORM,
  buildCreateInput,
  buildPracticeInput,
  buildUpdateInput,
  formFromDoctor,
  formReady,
  hasMultiSession,
  parseFee,
  type DoctorFormState,
} from '../doctorForm'

const form = (over: Partial<DoctorFormState> = {}): DoctorFormState => ({
  ...EMPTY_DOCTOR_FORM,
  name: '  أحمد سالم  ',
  specialty: Specialty.PEDIATRICS,
  ...over,
})

describe('parseFee', () => {
  it('reads digits, Arabic digits and blanks', () => {
    expect(parseFee('200')).toBe(200)
    expect(parseFee('١٥٠ ج')).toBe(150)
    expect(parseFee('  ')).toBeNull()
    expect(parseFee('9999999')).toBe(100000)
  })
})

describe('buildCreateInput', () => {
  it('trims, sends the name both ways, flags field collection and omits empties', () => {
    const input = buildCreateInput('p1', form())
    expect(input).toEqual({
      name: 'أحمد سالم',
      nameAr: 'أحمد سالم',
      title: DoctorTitle.DOCTOR,
      specialty: Specialty.PEDIATRICS,
      fieldCollected: true,
      practice: { placeId: 'p1', bookingByPhone: false },
    })
    expect(input.practice).not.toHaveProperty('fee')
    expect(input.practice).not.toHaveProperty('hours')
  })
  it('converts hours and keeps fee and booking phone', () => {
    const input = buildCreateInput(
      'p1',
      form({
        fee: '200',
        bookingByPhone: true,
        bookingPhone: ' 0100 ',
        hours: { mode: 'same', interval: { opens: 1020, closes: 1260 }, closedDays: [5] },
      }),
    )
    expect(input.practice?.fee).toBe(200)
    expect(input.practice?.bookingPhone).toBe('0100')
    expect(input.practice?.hours).toHaveLength(6)
    expect(input.practice?.hours?.[0]).toEqual({ weekday: 0, opensMin: 1020, closesMin: 1260 })
  })
})

describe('edit payloads', () => {
  it('PATCH carries only identity fields', () => {
    expect(buildUpdateInput(form({ title: DoctorTitle.CONSULTANT }))).toEqual({
      name: 'أحمد سالم',
      nameAr: 'أحمد سالم',
      title: DoctorTitle.CONSULTANT,
      specialty: Specialty.PEDIATRICS,
    })
  })
  it('PUT clears an emptied fee and booking phone, leaves hours alone when null', () => {
    const input = buildPracticeInput(form(), 'edit')
    expect(input).toEqual({ bookingByPhone: false, fee: null, bookingPhone: null })
    expect(input).not.toHaveProperty('hours')
  })
})

describe('formFromDoctor', () => {
  const doctor = (hours: { weekday: number; opensMin: number; closesMin: number }[]) =>
    ({
      name: 'Ahmed',
      nameAr: 'أحمد',
      title: DoctorTitle.PROFESSOR,
      specialty: Specialty.ENT,
      practices: [{ place: { id: 'p1' }, fee: 150, bookingByPhone: true, bookingPhone: null, hours }],
    }) as never
  it('loads the clinic practice', () => {
    const f = formFromDoctor(doctor([{ weekday: 1, opensMin: 600, closesMin: 900 }]), 'p1')
    expect(f).toMatchObject({ name: 'أحمد', fee: '150', bookingByPhone: true, bookingPhone: '' })
    expect(f.hours?.mode).toBe('same')
  })
  it('does not load hours it could not write back (several sessions a day)', () => {
    const rows = [
      { weekday: 1, opensMin: 600, closesMin: 720 },
      { weekday: 1, opensMin: 1020, closesMin: 1260 },
    ]
    expect(hasMultiSession(rows)).toBe(true)
    expect(formFromDoctor(doctor(rows), 'p1').hours).toBeNull()
  })
})

describe('formReady', () => {
  it('needs a name and a specialty', () => {
    expect(formReady(form())).toBe(true)
    expect(formReady(form({ name: '  ' }))).toBe(false)
    expect(formReady(form({ specialty: null }))).toBe(false)
  })
})
