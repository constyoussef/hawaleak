import { createCatalogue, defineLocale, defineSource } from '@hawaleak/i18n'

/**
 * Strings of the AI workspace (اسأل حوالَيك), on `@hawaleak/i18n` (ADR-061).
 * Keys follow expo-workspace-integration.md section 19: the wire key
 * `ai.status.searching` is the path `status.searching` here. `ar` is the
 * source; `en` is typed against it, so a missing key, an extra key or a
 * different `{placeholder}` is a compile error. Dev prototype: scripted
 * answers (`reply.*`) live here too so no screen hardcodes text.
 */
export const ar = defineSource({
  title: 'اسأل حوالَيك',
  back: 'رجوع',
  sampleBadge: 'بيانات تجريبية',
  prototypeToast: 'نموذج تجريبي',
  retry: 'حاول تاني',
  composer: {
    placeholder: 'اكتب اللي محتاجه…',
    send: 'إرسال',
    stop: 'إيقاف',
  },
  status: {
    understanding: 'بنفهم طلبك…',
    retrievingContext: 'بنحدد مكانك…',
    planning: 'بنرتّب البحث…',
    searching: 'بندوّر على أماكن قريبة…',
    comparing: 'بنقارن النتائج…',
    responding: 'بنجهّز الترشيحات…',
  },
  results: {
    heading: {
      nearby: 'قريب منك',
      inArea: 'في المنطقة',
    },
    mapTitle: 'الخريطة',
    mapNote: 'الخريطة مش متاحة في النموذج التجريبي. دي الأماكن بالترتيب.',
    mapRank: 'رقم {rank}',
  },
  distance: {
    about: 'حوالي {km} كم (خط مستقيم)',
  },
  open: {
    now: 'مفتوح دلوقتي',
    closed: 'مقفول دلوقتي',
  },
  match: {
    name: 'الاسم',
    category: 'النوع',
    offering: 'بيقدّم',
    district: 'الحي',
  },
  confidence: {
    high: 'مناسب لطلبك',
    medium: 'ممكن يكون عندهم',
    low: 'احتمال، مكان عام',
  },
  availability: {
    unknown: 'مش مؤكد إنه متوفر. كلّمهم قبل ما تروح.',
    business_reported: 'المكان بلّغ إنه متوفر',
    outdated: 'المعلومة قديمة. اتأكد قبل ما تروح.',
    verified: 'اتأكدنا إنه متوفر',
  },
  action: {
    open_place: 'افتح المكان',
    directions: 'الاتجاهات',
    call: 'اتصال',
    whatsapp: 'واتساب',
    save_place: 'حفظ',
    forPlace: '{action}: {name}',
  },
  category: {
    pharmacy: 'صيدلية',
    stationery: 'مكتبة وطباعة',
    bookshop: 'مكتبة',
    grocery: 'بقالة',
  },
  clarify: {
    whereAreYou: 'إنت فين؟',
    whichNeed: 'تقصد إيه بالظبط؟',
    confirmArea: 'موقعك مش دقيق. اختار منطقتك.',
    useMyLocation: 'استخدم موقعي',
    chooseArea: 'اختار منطقة',
    openSettings: 'افتح الإعدادات',
  },
  notice: {
    medicineUnknown: 'حوالَيك مش بيعرف لو الدوا متوفر. دي صيدليات قريبة، كلّمهم الأول.',
    availabilityUnknown: 'مش بنعرف التوفر. كلّم المكان قبل ما تروح.',
    partialResults: 'دي نتايج جزئية.',
    resultsOutsideArea: 'بعض النتائج برّه منطقتك.',
    categoryNotAvailable: 'مفيش نوع مكان مطابق لطلبك عندنا. دي أماكن عامة ممكن يكون عندها.',
    locationApproximate: 'موقعك تقريبي، فالمسافات تقريبية.',
    nothingFound: 'دوّرنا لحد {radiusKm} كم.',
    radiusWidened: 'وسّعنا البحث لحد {radiusKm} كم.',
    hoursUnknown: 'مواعيد الشغل مش معروفة لبعض الأماكن.',
  },
  part: {
    unsupported: 'حدّث التطبيق عشان تشوف الجزء ده.',
  },
  empty: {
    greeting: 'أهلًا! محتاج إيه النهارده؟',
    firstUse: 'اسأل عن أي حاجة محتاجها حواليك.',
    noResults: 'ملقيناش نتايج لحد {radiusKm} كم. جرّب كلمة تانية أو منطقة تانية.',
    suggestionsTitle: 'جرّب تسأل',
  },
  suggestion: {
    paper: 'عايز ورق وقلم',
    medicine: 'بدوّر على دوا بنادول',
    laptop: 'محتاج لابتوب',
    place: 'أي مكان قريب مني',
  },
  trace: {
    understood: 'فهمت إنك محتاج: {need}',
    understoodFollow: 'فهمت إنك عايز تضيّق النتايج',
    understoodNone: 'مش واضح لسه محتاج إيه بالظبط',
    locating: 'بحدد موقعك',
    needLocation: 'محتاج أعرف مكانك عشان أدوّر',
    searchStationery: 'بدوّر في المكتبات والمطابع لحد {radiusKm} كم',
    searchPharmacies: 'بدوّر على الصيدليات لحد {radiusKm} كم',
    searchGeneral: 'بدوّر على الأماكن القريبة لحد {radiusKm} كم',
    foundFew: 'لقيت مكان واحد بس، هوسّع لـ {radiusKm} كم',
    widenNone: 'مفيش نتيجة، هوسّع لـ {radiusKm} كم',
    noneFound: 'ملقيتش حاجة مناسبة لحد {radiusKm} كم',
    checked: 'فحصت {checked} مكان، {matching} مناسبين',
    filterOpen: 'فحصت {checked} مكان، {matching} فاتحين دلوقتي',
    pickNearest: 'بختار الأقرب ليك',
    ranking: 'برتّب حسب القرب واللي فاتح دلوقتي',
    sortOpen: 'برتّب المفتوح الأول',
    chip: 'شوف إزاي لقيتها · {steps} خطوات · {seconds} ث',
  },
  radar: {
    radius: 'نطاق البحث {radiusKm} كم',
    searchRadius: 'نطاق البحث',
    unit: 'كم',
  },
  followup: {
    openNow: 'مين فاتح دلوقتي بس؟',
    nearest: 'الأقرب لي',
    map: 'وريني على الخريطة',
    area: 'دوّر في منطقة تانية',
  },
  view: {
    list: 'قائمة',
    map: 'خريطة',
  },
  reply: {
    openOnly: 'دي الأماكن الفاتحة دلوقتي بس.',
    nearest: 'ده أقرب مكان ليك.',
    paper: 'لقيت 3 أماكن قريبة ممكن تفيدك. أولهم مكتوب في خدماته «ورق وأقلام». كلّمهم قبل ما تروح.',
    medicine: 'دي صيدليات قريبة منك، المفتوح منها الأول. حوالَيك مش بيعرف لو الدوا موجود عندهم، فكلّمهم الأول.',
    nothing: 'ملقيناش حاجة مناسبة. جرّب كلمة تانية أو اختار منطقة تانية.',
    location: 'عشان أدوّر حواليك محتاج أعرف إنت فين.',
    fallback: 'قولّي محتاج إيه وأنا أدوّر لك حواليك.',
  },
  error: {
    generic: 'حصلت مشكلة. جرّب تاني.',
    offline: 'مفيش اتصال بالإنترنت.',
    unavailable: 'المساعد مش متاح دلوقتي. باقي التطبيق شغّال عادي.',
    notAllowed: 'الحساب ده مش مسموح له يستخدم المساعد.',
    conversationGone: 'المحادثة دي مش موجودة.',
    runActive: 'لسه بنرد على رسالتك اللي فاتت.',
    tooManyRuns: 'عندك طلبات كتير شغّالة. استنى شوية.',
    rateLimited: 'بعتّ رسايل كتير. استنى شوية.',
    dailyLimit: 'وصلت للحد اليومي. جرّب بكرة.',
    locationInvalid: 'مقدرناش نستخدم موقعك. اختار منطقة.',
    cancelled: 'اتوقف الطلب.',
    tooSlow: 'الطلب خد وقت طويل. جرّب تاني.',
    tooComplex: 'الطلب معقّد شوية. جرّب تبسّطه.',
    limitReached: 'وصل الطلب للحد المسموح.',
    providerDown: 'المساعد مشغول دلوقتي. جرّب بعد شوية.',
    searchDown: 'مقدرناش نوصل للبحث دلوقتي.',
    interrupted: 'الطلب اتقطع. ابعته تاني.',
  },
})

export const en = defineLocale<typeof ar, 'en'>()({
  title: 'Ask Hawaleak',
  back: 'Back',
  sampleBadge: 'Sample data',
  prototypeToast: 'Prototype',
  retry: 'Try again',
  composer: {
    placeholder: 'Say what you need…',
    send: 'Send',
    stop: 'Stop',
  },
  status: {
    understanding: 'Understanding your request…',
    retrievingContext: 'Checking your location…',
    planning: 'Planning the search…',
    searching: 'Searching nearby places…',
    comparing: 'Comparing results…',
    responding: 'Preparing recommendations…',
  },
  results: {
    heading: {
      nearby: 'Near you',
      inArea: 'In the area',
    },
    mapTitle: 'Map',
    mapNote: 'The map is not available in the prototype. Here are the places in order.',
    mapRank: 'No. {rank}',
  },
  distance: {
    about: 'About {km} km (straight line)',
  },
  open: {
    now: 'Open now',
    closed: 'Closed now',
  },
  match: {
    name: 'Name match',
    category: 'Category match',
    offering: 'Listed offering',
    district: 'Same district',
  },
  confidence: {
    high: 'Good match',
    medium: 'May have it',
    low: 'Possible, a general shop',
  },
  availability: {
    unknown: 'Not confirmed. Call before you go.',
    business_reported: 'The business reported it is available',
    outdated: 'This may be out of date. Check before you go.',
    verified: 'Hawaleak checked that it is available',
  },
  action: {
    open_place: 'Open place',
    directions: 'Directions',
    call: 'Call',
    whatsapp: 'WhatsApp',
    save_place: 'Save',
    forPlace: '{action}: {name}',
  },
  category: {
    pharmacy: 'Pharmacy',
    stationery: 'Stationery and printing',
    bookshop: 'Bookshop',
    grocery: 'Grocery',
  },
  clarify: {
    whereAreYou: 'Where are you?',
    whichNeed: 'What exactly do you need?',
    confirmArea: "Your location isn't precise. Confirm your area.",
    useMyLocation: 'Use my location',
    chooseArea: 'Choose an area',
    openSettings: 'Open settings',
  },
  notice: {
    medicineUnknown:
      "Hawaleak can't tell if a medicine is in stock. These are nearby pharmacies. Call first.",
    availabilityUnknown: "We can't tell what's in stock. Call the place before you go.",
    partialResults: 'These are partial results.',
    resultsOutsideArea: 'Some results are outside your area.',
    categoryNotAvailable:
      'We have no place type that matches this. These are general shops that might have it.',
    locationApproximate: 'Your location is approximate, so distances are too.',
    nothingFound: 'We searched up to {radiusKm} km.',
    radiusWidened: 'We widened the search to {radiusKm} km.',
    hoursUnknown: 'Opening hours are unknown for some places.',
  },
  part: {
    unsupported: 'Update the app to see this part.',
  },
  empty: {
    greeting: 'Hi! What do you need today?',
    firstUse: 'Ask for anything you need nearby.',
    noResults: 'No results within {radiusKm} km. Try another word or area.',
    suggestionsTitle: 'Try asking',
  },
  suggestion: {
    paper: 'I need paper and a pen',
    medicine: 'Looking for Panadol medicine',
    laptop: 'I need a laptop',
    place: 'Any place near me',
  },
  trace: {
    understood: 'Got it, you need: {need}',
    understoodFollow: 'Got it, narrowing the results',
    understoodNone: "I'm not sure yet what you need",
    locating: 'Finding your location',
    needLocation: 'I need your location to search',
    searchStationery: 'Searching bookshops and print shops within {radiusKm} km',
    searchPharmacies: 'Searching pharmacies within {radiusKm} km',
    searchGeneral: 'Searching nearby places within {radiusKm} km',
    foundFew: 'Found only one place, widening to {radiusKm} km',
    widenNone: 'Nothing yet, widening to {radiusKm} km',
    noneFound: 'Nothing suitable within {radiusKm} km',
    checked: 'Checked {checked} places, {matching} match',
    filterOpen: 'Checked {checked} places, {matching} open now',
    pickNearest: 'Picking the closest one',
    ranking: 'Ranking by distance and what is open now',
    sortOpen: 'Putting open ones first',
    chip: 'See how I found these · {steps} steps · {seconds} s',
  },
  radar: {
    radius: 'Search radius {radiusKm} km',
    searchRadius: 'Search radius',
    unit: 'km',
  },
  followup: {
    openNow: "What's open right now?",
    nearest: 'The closest one',
    map: 'Show me on the map',
    area: 'Search another area',
  },
  view: {
    list: 'List',
    map: 'Map',
  },
  reply: {
    openOnly: 'These are the places open right now.',
    nearest: 'This is the closest one to you.',
    paper:
      'I found 3 nearby places that could help. The first lists "paper and pens" in its offerings. Call before you go.',
    medicine:
      "These are pharmacies near you, open ones first. Hawaleak can't tell if the medicine is there, so call first.",
    nothing: 'We found nothing suitable. Try another word or choose another area.',
    location: 'To search around you I need to know where you are.',
    fallback: 'Tell me what you need and I will look around you.',
  },
  error: {
    generic: 'Something went wrong. Try again.',
    offline: "You're offline.",
    unavailable: "The assistant isn't available now. The rest of the app works.",
    notAllowed: "This account can't use the assistant.",
    conversationGone: 'This conversation no longer exists.',
    runActive: 'Still answering your last message.',
    tooManyRuns: 'Too many requests at once. Wait a moment.',
    rateLimited: 'You sent too many messages. Wait a moment.',
    dailyLimit: "You reached today's limit. Try tomorrow.",
    locationInvalid: "We couldn't use your location. Choose an area.",
    cancelled: 'Stopped.',
    tooSlow: 'That took too long. Try again.',
    tooComplex: 'That was too complex. Try a simpler request.',
    limitReached: 'This request reached its limit.',
    providerDown: 'The assistant is busy. Try again soon.',
    searchDown: "We couldn't reach search right now.",
    interrupted: 'The request was interrupted. Send it again.',
  },
})

export const aiCatalogue = createCatalogue(ar, { en })

/** Today's strings: Arabic. `ai.distance.about({ km })` fills placeholders. */
export const ai = aiCatalogue.bind('ar')

const translate = aiCatalogue.translator('ar')

const lookup = (path: string): unknown =>
  path.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined
    return (node as Record<string, unknown>)[part]
  }, ar)

/**
 * Resolve a wire key (`ai.status.searching`) to Arabic text. A key this
 * build does not know shows its last segment, never a blank (spec section 9).
 */
export function aiKey(key: string, params?: Record<string, string | number>): string {
  const path = key.startsWith('ai.') ? key.slice(3) : key
  if (typeof lookup(path) !== 'string') return path.split('.').pop() ?? path
  return translate(path as never, params as never) as string
}
