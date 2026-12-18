import { createCatalogue, defineLocale, defineSource, useLocale } from '@hawaleak/i18n'

export const ar = defineSource({
  // CuisineTiles
  allCuisines: 'الكل',

  // FeaturedRestaurant & RestaurantCard
  approxDistance: 'حوالي {distance}',
  commaSeparator: '، ',
  nearestAndOpen: 'الأقرب ليك وفاتح',
  openNow: 'فاتح دلوقتي',
  call: 'اتصل',
  callPlaceA11y: 'اتصال بـ {name}',
  menuForPlaceA11y: 'المنيو، {name}',
  menu: 'المنيو',

  // Hero & RestaurantProfile
  back: 'رجوع',
  removeFromSaved: 'إزالة من المحفوظات',
  save: 'حفظ',
  mealPriceA11y: 'متوسط الوجبة {price}',
  mealPriceLabel: 'متوسط الوجبة',
  openMenu: 'افتح المنيو',
  offersHeading: 'بيقدّم',
  hoursHeading: 'المواعيد',
  howToReachHeading: 'إزاي توصل',
  addressHeading: 'العنوان',
  directionsTo: 'الاتجاهات إلى {address}',
  lastUpdated: 'آخر تحديث: {label}',

  // MenuViewer
  menuImageA11y: 'صورة المنيو',
  menuLoadError: 'تعذر تحميل المنيو',
  menuLoadErrorHint: 'اتأكد من النت وجرّب تاني.',
  retry: 'إعادة المحاولة',
  close: 'إغلاق',
  zoomOutMenuA11y: 'تصغير المنيو',
  zoomInMenuA11y: 'تكبير المنيو',
  zoomOut: 'تصغير',
  zoomIn: 'تكبير',

  // RestaurantsScreen
  headerA11y: 'مطاعم، نفسك في إيه النهارده؟',
  headlineLine1: 'نفسك في إيه',
  headlineLine2: 'النهارده؟',
  searchPlaceholder: 'دوّر على مطعم أو أكلة',
  deliversChip: 'بيوصّل',
  locationSortNote: 'فعّل الموقع علشان نرتّب بالأقرب',
  aroundYouHeading: 'حواليك',
  emptyTitle: 'مفيش مطاعم مطابقة',
  emptyHelper: 'جرّب تدوّر باسم المطعم.',
  emptyFilteredHelper: 'جرّب تشيل فلتر علشان تشوف مطاعم أكتر.',
  loadingA11y: 'جاري التحميل',

  // cuisines.ts
  deliversFeature: 'بيوصّل',
  open24HoursFeature: '24 ساعة',

  // RestaurantPage
  cuisineLabel: 'المطبخ',
  avgMealStat: 'الوجبة في المتوسط',
  deliveryStat: 'توصيل',
  deliveryAvailable: 'متاح',
  orderByPhone: 'اطلب بالتليفون',
  menuCardSubtitle: 'الأصناف والأسعار',
  seeAll: 'شوف الكل',
  openMenuCardA11y: 'المنيو، شوف الكل',

  // MenuScreen
  menuLinkNote: 'المنيو على رابط خارجي.',
  callAndOrder: 'اتصل واطلب',
  whatsapp: 'واتساب',
  menuUnavailable: 'مفيش منيو متاح',
  tapToZoom: 'اضغط على الصورة للتكبير',
})

export const en = defineLocale<typeof ar, 'en'>()({
  allCuisines: 'All',

  approxDistance: 'About {distance}',
  commaSeparator: ', ',
  nearestAndOpen: 'Nearest & open',
  openNow: 'Open now',
  call: 'Call',
  callPlaceA11y: 'Call {name}',
  menuForPlaceA11y: 'Menu, {name}',
  menu: 'Menu',

  back: 'Back',
  removeFromSaved: 'Remove from saved',
  save: 'Save',
  mealPriceA11y: 'Average meal {price}',
  mealPriceLabel: 'Average meal',
  openMenu: 'Open menu',
  offersHeading: 'Offers',
  hoursHeading: 'Hours',
  howToReachHeading: 'How to get there',
  addressHeading: 'Address',
  directionsTo: 'Directions to {address}',
  lastUpdated: 'Last updated: {label}',

  menuImageA11y: 'Menu image',
  menuLoadError: 'Could not load menu',
  menuLoadErrorHint: 'Check your connection and try again.',
  retry: 'Try again',
  close: 'Close',
  zoomOutMenuA11y: 'Zoom out menu',
  zoomInMenuA11y: 'Zoom in menu',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',

  headerA11y: 'Restaurants, what are you craving today?',
  headlineLine1: 'What are you craving',
  headlineLine2: 'today?',
  searchPlaceholder: 'Search for a restaurant or dish',
  deliversChip: 'Delivers',
  locationSortNote: 'Enable location to sort by nearest',
  aroundYouHeading: 'Around you',
  emptyTitle: 'No matching restaurants',
  emptyHelper: 'Try searching by restaurant name.',
  emptyFilteredHelper: 'Try removing a filter to see more restaurants.',
  loadingA11y: 'Loading',

  deliversFeature: 'Delivers',
  open24HoursFeature: '24 hours',

  cuisineLabel: 'Cuisine',
  avgMealStat: 'Average meal',
  deliveryStat: 'Delivery',
  deliveryAvailable: 'Available',
  orderByPhone: 'Order by phone',
  menuCardSubtitle: 'Items and prices',
  seeAll: 'See all',
  openMenuCardA11y: 'Menu, see all',

  menuLinkNote: 'The menu is on an external link.',
  callAndOrder: 'Call to order',
  whatsapp: 'WhatsApp',
  menuUnavailable: 'No menu available',
  tapToZoom: 'Tap the photo to zoom',
})

export const restaurantsCatalogue = createCatalogue(ar, { en })
export const restaurantsStrings = restaurantsCatalogue.bind('ar')

export function useRestaurantsStrings() {
  const { locale } = useLocale()
  return restaurantsCatalogue.bind(locale)
}
