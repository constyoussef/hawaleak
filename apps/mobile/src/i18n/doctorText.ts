import { createCatalogue, defineLocale, defineSource, type LocaleCode } from '@hawaleak/i18n'
import { currentLocale } from './current'

/** Specialty and title labels and the practice lines `lib/doctors.ts` builds (ADR-061 P3a, libs). */
export const ar = defineSource({
  specialties: {
    PEDIATRICS: 'أطفال',
    DENTISTRY: 'أسنان',
    INTERNAL: 'باطنة',
    OBGYN: 'نسا وتوليد',
    OPHTHALMOLOGY: 'عيون',
    ENT: 'أنف وأذن',
    DERMATOLOGY: 'جلدية',
    ORTHOPEDICS: 'عظام',
    CARDIOLOGY: 'قلب',
    NEUROLOGY: 'مخ وأعصاب',
    PSYCHIATRY: 'نفسية',
    UROLOGY: 'مسالك',
    SURGERY: 'جراحة',
    CHEST: 'صدر',
    GENERAL: 'ممارس عام',
  },
  titles: {
    DOCTOR: 'دكتور',
    PROFESSOR: 'أستاذ دكتور',
    CONSULTANT: 'استشاري',
    SPECIALIST: 'أخصائي',
  },
  namePrefix: 'د. {name}',
  today: {
    notRecorded: 'المواعيد مش متسجلة',
    now: 'بيكشف دلوقتي',
    nowUntil: 'بيكشف دلوقتي · لحد {time}',
    today: 'بيكشف النهارده {sessions}',
    next: 'بيكشف {when}',
    notToday: 'مش بيكشف النهارده',
    sessionJoin: '، ',
  },
  feeFree: 'الكشف مجاني',
  fee: 'الكشف {fee}ج',
})

export const en = defineLocale<typeof ar, 'en'>()({
  specialties: {
    PEDIATRICS: 'Pediatrics',
    DENTISTRY: 'Dentistry',
    INTERNAL: 'Internal medicine',
    OBGYN: 'Obstetrics & gynecology',
    OPHTHALMOLOGY: 'Ophthalmology',
    ENT: 'ENT',
    DERMATOLOGY: 'Dermatology',
    ORTHOPEDICS: 'Orthopedics',
    CARDIOLOGY: 'Cardiology',
    NEUROLOGY: 'Neurology',
    PSYCHIATRY: 'Psychiatry',
    UROLOGY: 'Urology',
    SURGERY: 'Surgery',
    CHEST: 'Chest',
    GENERAL: 'General practice',
  },
  titles: {
    DOCTOR: 'Doctor',
    PROFESSOR: 'Professor',
    CONSULTANT: 'Consultant',
    SPECIALIST: 'Specialist',
  },
  namePrefix: 'Dr. {name}',
  today: {
    notRecorded: 'Schedule not recorded',
    now: 'Seeing patients now',
    nowUntil: 'Seeing patients now · until {time}',
    today: 'Seeing patients today {sessions}',
    next: 'Sees patients {when}',
    notToday: 'Not seeing patients today',
    sessionJoin: ', ',
  },
  feeFree: 'Free visit',
  fee: 'Visit EGP {fee}',
})

export const doctorCatalogue = createCatalogue(ar, { en })

/** Doctor labels in `locale` (default: the saved language). */
export const doctorText = (locale: LocaleCode = currentLocale()) => doctorCatalogue.bind(locale)
