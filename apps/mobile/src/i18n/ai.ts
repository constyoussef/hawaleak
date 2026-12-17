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
    mapNote: 'الخريطة مش متاحة دلوقتي. دي الأماكن بالترتيب.',
    mapNoteDev: 'الخريطة مش شغّالة: مفيش توكن Mapbox في الإعدادات. (للتطوير بس)',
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
    openPlace: 'افتح المكان',
    directions: 'الاتجاهات',
    call: 'اتصال',
    whatsapp: 'واتساب',
    save_place: 'حفظ',
    saved: 'محفوظ',
    savedNote: 'الأماكن المحفوظة بتفضل على موبايلك بس.',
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
    pickArea: 'اختار منطقة',
    openSettings: 'افتح الإعدادات',
  },
  gate: {
    title: 'إنت فين؟',
    body: 'عشان أدوّر حواليك محتاج أعرف مكانك. استخدم موقعك أو اختار منطقة.',
    denied: 'مفيش إذن للموقع. اختار منطقتك بإيدك.',
    blocked:
      'إذن الموقع مقفول من إعدادات الموبايل. اختار منطقتك، أو افتح الإعدادات.',
    skip: 'كمّل من غير موقع',
  },
  connection: {
    reconnecting: 'بنحاول نوصل تاني…',
    lost: 'الاتصال اتقطع. الطلب ممكن يكون خلص.',
    checkAgain: 'اتأكد تاني',
    loading: 'بنفتح المحادثة…',
  },
  notice: {
    medicineUnknown:
      'حوالَيك مش بيعرف لو الدوا متوفر. دي صيدليات قريبة، كلّمهم الأول.',
    availabilityUnknown: 'مش بنعرف التوفر. كلّم المكان قبل ما تروح.',
    partialResults: 'دي نتايج جزئية.',
    resultsOutsideArea: 'بعض النتائج برّه منطقتك.',
    categoryNotAvailable:
      'مفيش نوع مكان مطابق لطلبك عندنا. دي أماكن عامة ممكن يكون عندها.',
    locationApproximate: 'موقعك تقريبي، فالمسافات تقريبية.',
    nothingFound: 'دوّرنا لحد {radiusKm} كم.',
    nothingFoundPlain: 'دوّرنا في المنطقة وملقيناش حاجة مناسبة.',
    radiusWidened: 'وسّعنا البحث لحد {radiusKm} كم.',
    radiusWidenedPlain: 'وسّعنا البحث.',
    hoursUnknown: 'مواعيد الشغل مش معروفة لبعض الأماكن.',
  },
  part: {
    unsupported: 'حدّث التطبيق عشان تشوف الجزء ده.',
  },
  empty: {
    greeting: 'أهلًا! محتاج إيه النهارده؟',
    firstUse: 'اسأل عن أي حاجة محتاجها حواليك.',
    noResults:
      'ملقيناش نتايج لحد {radiusKm} كم. جرّب كلمة تانية أو منطقة تانية.',
    noResultsPlain: 'ملقيناش نتايج. جرّب كلمة تانية أو منطقة تانية.',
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
    chip: {
      zero: 'شوف إزاي لقيتها · {seconds} ث',
      one: 'شوف إزاي لقيتها · خطوة واحدة · {seconds} ث',
      two: 'شوف إزاي لقيتها · خطوتين · {seconds} ث',
      few: 'شوف إزاي لقيتها · {count} خطوات · {seconds} ث',
      many: 'شوف إزاي لقيتها · {count} خطوة · {seconds} ث',
      other: 'شوف إزاي لقيتها · {count} خطوة · {seconds} ث',
    },
    phase: {
      understanding: 'بفهم طلبك',
      retrievingContext: 'بحدد مكانك',
      planning: 'برتّب البحث',
      evaluating: 'بقارن النتايج',
      responding: 'بجهّز الرد',
    },
    tool: {
      placesSearch: 'بدوّر في الأماكن',
      placesDetails: 'بشوف تفاصيل المكان',
      categoriesList: 'بشوف أنواع الأماكن',
      areasResolve: 'بحدد المنطقة',
      generic: 'بدوّر',
    },
    done: {
      found: {
        zero: 'ملقيتش نتايج',
        one: 'لقيت نتيجة واحدة',
        two: 'لقيت نتيجتين',
        few: 'لقيت {count} نتايج',
        many: 'لقيت {count} نتيجة',
        other: 'لقيت {count} نتيجة',
      },
      placesSearch: 'خلصت البحث',
      placesDetails: 'جبت تفاصيل المكان',
      categoriesList: 'عرفت أنواع الأماكن',
      areasResolve: 'حددت المنطقة',
      generic: 'خلصت',
    },
    toolFailed: 'الخطوة دي فشلت',
  },
  signIn: {
    title: 'ادخل عشان تستخدم المساعد',
    reason: 'المساعد بيحفظ محادثاتك في حسابك، فلازم تدخل الأول.',
    signup: 'حساب جديد',
    login: 'عندي حساب',
    phone: 'رقم الموبايل',
    password: 'كلمة السر',
    passwordHelper: '8 حروف أو أرقام على الأقل.',
    confirm: 'اكتب كلمة السر تاني',
    mismatch: 'كلمتين السر مش زي بعض',
    submitSignup: 'سجّل وكمّل',
    submitLogin: 'دخول',
    close: 'إغلاق',
  },
  history: {
    title: 'محادثاتي',
    open: 'محادثاتي',
    newChat: 'محادثة جديدة',
    empty: 'لسه مفيش محادثات.',
    emptyHint: 'ابدأ بسؤال وهتلاقيه هنا.',
    untitled: 'محادثة من غير عنوان',
    linked: 'محادثاتك بتتحفظ في حسابك لحد ما تمسحها.',
    delete: 'مسح',
    deleteTitle: 'تمسح المحادثة دي؟',
    deleteBody: 'هتتمسح نهائي ومش هتقدر ترجعها.',
    deleteAll: 'مسح كل المحادثات',
    deleteAllTitle: 'تمسح كل المحادثات؟',
    deleteAllBody: 'كل محادثاتك مع المساعد هتتمسح نهائي ومش هتقدر ترجعها.',
    confirm: 'امسح',
    cancel: 'إلغاء',
    loadError: 'مقدرناش نفتح المحادثات.',
    deleted: 'اتمسحت',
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
  filter: {
    label: 'فلترة النتائج',
    openNow: 'مفتوح دلوقتي',
    within1: 'لحد 1 كم',
    within3: 'لحد 3 كم',
    empty: 'مفيش نتيجة بالفلاتر دي.',
    clear: 'شيل الفلاتر',
  },
  view: {
    list: 'قائمة',
    map: 'خريطة',
  },
  reply: {
    openOnly: 'دي الأماكن الفاتحة دلوقتي بس.',
    nearest: 'ده أقرب مكان ليك.',
    paper:
      'لقيت 3 أماكن قريبة ممكن تفيدك. أولهم مكتوب في خدماته «ورق وأقلام». كلّمهم قبل ما تروح.',
    medicine:
      'دي صيدليات قريبة منك، المفتوح منها الأول. حوالَيك مش بيعرف لو الدوا موجود عندهم، فكلّمهم الأول.',
    nothing: 'ملقيناش حاجة مناسبة. جرّب كلمة تانية أو اختار منطقة تانية.',
    location: 'عشان أدوّر حواليك محتاج أعرف إنت فين.',
    fallback: 'قولّي محتاج إيه وأنا أدوّر لك حواليك.',
  },
  error: {
    signIn: 'ادخل بحسابك عشان تكمّل.',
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
    mapNote:
      'The map is not available right now. Here are the places in order.',
    mapNoteDev: 'The map is off: no Mapbox token is set. (development only)',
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
    openPlace: 'Open place',
    directions: 'Directions',
    call: 'Call',
    whatsapp: 'WhatsApp',
    save_place: 'Save',
    saved: 'Saved',
    savedNote: 'Saved places stay on this phone only.',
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
    pickArea: 'Choose an area',
    openSettings: 'Open settings',
  },
  gate: {
    title: 'Where are you?',
    body: 'To search around you I need to know where you are. Use your location or choose an area.',
    denied: 'Location permission was refused. Choose your area by hand.',
    blocked:
      'Location is off in your phone settings. Choose your area, or open settings.',
    skip: 'Continue without a location',
  },
  connection: {
    reconnecting: 'Reconnecting…',
    lost: 'The connection dropped. The request may have finished.',
    checkAgain: 'Check again',
    loading: 'Opening the conversation…',
  },
  notice: {
    medicineUnknown:
      "Hawaleak can't tell if a medicine is in stock. These are nearby pharmacies. Call first.",
    availabilityUnknown:
      "We can't tell what's in stock. Call the place before you go.",
    partialResults: 'These are partial results.',
    resultsOutsideArea: 'Some results are outside your area.',
    categoryNotAvailable:
      'We have no place type that matches this. These are general shops that might have it.',
    locationApproximate: 'Your location is approximate, so distances are too.',
    nothingFound: 'We searched up to {radiusKm} km.',
    nothingFoundPlain: 'We searched the area and found nothing suitable.',
    radiusWidened: 'We widened the search to {radiusKm} km.',
    radiusWidenedPlain: 'We widened the search.',
    hoursUnknown: 'Opening hours are unknown for some places.',
  },
  part: {
    unsupported: 'Update the app to see this part.',
  },
  empty: {
    greeting: 'Hi! What do you need today?',
    firstUse: 'Ask for anything you need nearby.',
    noResults: 'No results within {radiusKm} km. Try another word or area.',
    noResultsPlain: 'No results. Try another word or area.',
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
    searchStationery:
      'Searching bookshops and print shops within {radiusKm} km',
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
    chip: {
      one: 'See how I found these · 1 step · {seconds} s',
      other: 'See how I found these · {count} steps · {seconds} s',
    },
    phase: {
      understanding: 'Understanding your request',
      retrievingContext: 'Finding your location',
      planning: 'Planning the search',
      evaluating: 'Comparing the results',
      responding: 'Preparing the answer',
    },
    tool: {
      placesSearch: 'Searching places',
      placesDetails: 'Looking at a place',
      categoriesList: 'Checking place types',
      areasResolve: 'Finding the area',
      generic: 'Searching',
    },
    done: {
      found: {
        one: 'Found 1 result',
        other: 'Found {count} results',
      },
      placesSearch: 'Finished searching',
      placesDetails: 'Got the place details',
      categoriesList: 'Checked the place types',
      areasResolve: 'Found the area',
      generic: 'Done',
    },
    toolFailed: 'This step failed',
  },
  signIn: {
    title: 'Sign in to use the assistant',
    reason:
      'The assistant keeps your conversations in your account, so you need to sign in first.',
    signup: 'New account',
    login: 'I have an account',
    phone: 'Phone number',
    password: 'Password',
    passwordHelper: 'At least 8 letters or numbers.',
    confirm: 'Type the password again',
    mismatch: "The two passwords don't match",
    submitSignup: 'Sign up and continue',
    submitLogin: 'Sign in',
    close: 'Close',
  },
  history: {
    title: 'My conversations',
    open: 'My conversations',
    newChat: 'New conversation',
    empty: 'No conversations yet.',
    emptyHint: 'Ask something and it will show up here.',
    untitled: 'Untitled conversation',
    linked:
      'Your conversations are saved in your account until you delete them.',
    delete: 'Delete',
    deleteTitle: 'Delete this conversation?',
    deleteBody: "It will be deleted for good and you can't get it back.",
    deleteAll: 'Delete all conversations',
    deleteAllTitle: 'Delete all conversations?',
    deleteAllBody:
      "All your conversations with the assistant will be deleted for good. You can't get them back.",
    confirm: 'Delete',
    cancel: 'Cancel',
    loadError: "We couldn't open your conversations.",
    deleted: 'Deleted',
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
  filter: {
    label: 'Filter results',
    openNow: 'Open now',
    within1: 'Within 1 km',
    within3: 'Within 3 km',
    empty: 'No results match these filters.',
    clear: 'Clear filters',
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
    nothing:
      'We found nothing suitable. Try another word or choose another area.',
    location: 'To search around you I need to know where you are.',
    fallback: 'Tell me what you need and I will look around you.',
  },
  error: {
    signIn: 'Sign in to continue.',
    generic: 'Something went wrong. Try again.',
    offline: "You're offline.",
    unavailable:
      "The assistant isn't available now. The rest of the app works.",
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

const translators = {
  ar: aiCatalogue.translator('ar'),
  en: aiCatalogue.translator('en'),
}

const lookup = (path: string, tree: unknown = ar): unknown =>
  path.split('.').reduce<unknown>((node, part) => {
    if (typeof node !== 'object' || node === null) return undefined
    return (node as Record<string, unknown>)[part]
  }, tree)

const isPluralNode = (node: unknown): node is Record<string, string> =>
  typeof node === 'object' &&
  node !== null &&
  typeof (node as { other?: unknown }).other === 'string'

/** Every wording of a leaf (a plural entry has one per form). */
const wordings = (node: unknown): string[] =>
  typeof node === 'string'
    ? [node]
    : isPluralNode(node)
      ? Object.values(node).filter((v): v is string => typeof v === 'string')
      : []

/**
 * Resolve a wire key (`ai.status.searching`) to text. A key this build does
 * not know shows its last segment, never a blank (spec section 9). A string
 * is never shown with a raw `{name}`: when a param the string uses is missing,
 * the `<key>Plain` variant is used if there is one, else the placeholder and
 * the space before it are dropped.
 */
function resolveKey(
  locale: 'ar' | 'en',
  key: string,
  params?: Record<string, string | number>,
): string {
  const path = key.startsWith('ai.') ? key.slice(3) : key
  const node = lookup(path)
  const forms = wordings(node)
  if (forms.length === 0) return path.split('.').pop() ?? path
  const used = new Set(
    forms.flatMap((f) => [...f.matchAll(/\{(\w+)\}/g)].map((m) => m[1] ?? '')),
  )
  const missing = [...used].filter((name) => params?.[name] === undefined)
  if (missing.length === 0)
    return translators[locale](path as never, params as never) as string
  if (wordings(lookup(`${path}Plain`)).length > 0)
    return resolveKey(locale, `${path}Plain`, params)
  const leaf = lookup(path, locale === 'ar' ? ar : en)
  const localised = isPluralNode(leaf) ? (leaf.other ?? '') : typeof leaf === 'string' ? leaf : ''
  return localised
    .replace(/\s*\{(\w+)\}/g, (_m, name: string) =>
      params?.[name] === undefined ? '' : ` ${params[name]}`,
    )
    .replace(/\s+([.،,:؟?])/g, '$1')
    .trim()
}

export function aiKey(
  key: string,
  params?: Record<string, string | number>,
): string {
  return resolveKey('ar', key, params)
}

/** Same as `aiKey` for a chosen language (used to check both catalogues). */
export const aiKeyIn = resolveKey
