# Closed beta kit (M0.4)

Ready-to-paste text for the store consoles and the beta group. Facts here
must match [the privacy page](https://hawaleak.com/ar/privacy) (source:
`apps/web/landing/messages/*.json`, `privacy` namespace). If the app starts
collecting something new, update both.

## Identifiers

| | Value |
| :--- | :--- |
| App name | حواليك (Hawaleak) |
| Android package / iOS bundle ID | `com.hawaleak.app` |
| Privacy policy URL | `https://hawaleak.com/ar/privacy` (English: `/en/privacy`) |
| Contact / deletion email | `privacy@hawaleak.com` |
| Category | Maps & Navigation (Play) · Navigation (App Store) |

## Google Play listing

**Short description** (≤ 80 characters)
- ar: `كل الأماكن اللي حواليك في فاقوس: صيدليات وعيادات ومطاعم ومواعيدها`
- en: `Places near you in Faqous: pharmacies, clinics, restaurants and their hours`

**Full description (ar)**

> حواليك بيوريك الأماكن اللي جنبك في فاقوس ومواعيدها الحقيقية.
>
> • صيدليات: مين فاتح دلوقتي وأقرب واحدة ليك
> • عيادات ودكاترة: التخصص ومواعيد الكشف
> • مطاعم: المنيو، الدليفري، ومين فاتح
>
> كل مكان اتجمعت بياناته من على الأرض واتأكدنا منها. تقدر تتصل أو تبعت واتساب أو تفتح الاتجاهات بضغطة.
> مش محتاج حساب ولا تسجيل.
>
> صاحب مكان؟ اطلب كارت التفعيل من فريق حواليك وحدّث مواعيدك وحالة المكان من موبايلك.

**Full description (en)**

> Hawaleak shows the places around you in Faqous, with their real opening
> hours.
>
> • Pharmacies: which are open now, and the nearest one
> • Clinics and doctors: specialty and consultation times
> • Restaurants: menu, delivery, and who's open
>
> Every place was collected and checked on the ground. Call, WhatsApp or get
> directions in one tap. No account or sign-up needed.
>
> Own a place? Ask the Hawaleak team for a claim card and update your hours
> and status from your phone.

## Play data safety form

"Collected" in Play's sense means "leaves the device", even when it isn't
stored.

| Data type | Collected | Shared | Processed ephemerally | Required? | Purpose |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Approximate + precise location | Yes | No | **Yes** (sent with the nearby request, not stored) | Optional | App functionality |
| Phone number | Yes (place owners only) | No | No | Optional (owners only) | Account management |
| Email address | Yes (staff only) | No | No | Optional (staff only) | Account management |
| Photos | Yes (owners/staff uploading place photos) | No | No | Optional | App functionality |
| App interactions (app opened, place viewed, call, WhatsApp, directions) | Yes | No | No | Optional (on by default; users can turn it off in the Account tab) | Analytics |
| Search history (in-app search words, result count, area, date) | Yes | No | No | Optional (same switch) | Analytics |
| Device or other IDs (random install ID, not an advertising ID) | Yes | No | No | Optional (same switch; turning it off deletes the ID from the phone) | Analytics |

- Encrypted in transit: **Yes** (HTTPS only).
- Users can request deletion: **Yes**. Use the privacy page link, which
  describes how to ask for an owner account to be deleted.
- No ads, crash reporting or advertising IDs; no data sold; no third-party
  analytics SDK (usage counts go to our own database, ADR-049).
- Search history is stored without the install ID and without the time, so
  it is not linked to an identifier. Events carry the install ID, which is
  not tied to a name, phone or advertising ID. Raw events and search words are
  deleted after 90 days; only daily totals remain.
- Staff and signed-in owners are not counted.

**Release order (ADR-049):** submit these answers (and the App Store privacy
answers below) together with the app version that sends events, not before.
The Play declaration and the App Store "App Privacy" details must describe
what the build in review actually does. Order: API, then the updated privacy
page and these answers, then the app update.

- Content rating: general audience, no user-generated content shown to
  other users apart from place photos uploaded by staff and owners.

## App Store privacy ("App Privacy" details)

Same rule: submit with the build that sends events. Only the rows added by
ADR-049 are listed; the existing location, contact and photo answers stay as
they are. All are "not used for tracking" and not shared:

| Apple data type | Collected | Linked to the user | Purpose |
| :--- | :--- | :--- | :--- |
| Usage Data > Product Interaction | Yes | Linked to device/install ID, not to identity (see below) | Analytics |
| Usage Data > Search History | Yes | No (stored without any identifier) | Analytics |
| Identifiers > Device ID | Yes (random install ID, not the IDFA/IDFV) | Yes | Analytics |

Judgement calls to confirm before submitting: (1) Apple counts an identifier
that can link events over time as "linked to the user", so Product
Interaction and Device ID are marked linked even though it is not tied to a
name; (2) Play's category names ("App activity > App interactions",
"App activity > In-app search history", "Device or other IDs") were mapped by
hand from ADR-049 and should be checked against the live form.

**Play rule to know:** personal developer accounts created after November
2023 must run a **closed test with at least 12 testers for 14 days**
before they can apply for production. Internal testing (up to 100 testers)
has no such wait. Start the closed track early if production access matters
within M0.

## TestFlight (external testing)

**Beta app description**

> Hawaleak (حواليك) helps people in Faqous, Egypt find nearby pharmacies,
> clinics and restaurants with accurate opening hours, and lets place owners
> update their own hours. The app is in Arabic. No account is needed to
> browse.

**What to test**

> Find a pharmacy that's open now and call it. Find a doctor by specialty.
> Check a restaurant's menu and delivery. If you own a place and have a
> claim card: sign in and change today's hours. Report anything wrong in
> the WhatsApp group.

**Beta App Review notes:** browsing needs no sign-in. Owner mode needs a
claim card; if review asks for it, issue one in the admin for a test place
and paste the code, a phone and a password into the review notes, then
remove that owner after approval.

## WhatsApp feedback group: welcome message

> أهلاً بيك في تجربة حواليك 👋
> التطبيق لسه في التجربة، فأي حاجة غلط أو مش واضحة قولها هنا:
> • مكان مواعيده غلط أو رقمه مش شغال
> • مكان ناقص في فاقوس
> • حاجة في التطبيق مش مفهومة أو بطيئة
> ابعت اسم المكان وسكرين شوت لو ينفع. شكراً إنك بتساعدنا 🙏

## Beta exit checklist (M0.4 acceptance)

- [ ] Testers on iOS (TestFlight external) can install, browse, call.
- [ ] Testers on Android (Play internal or closed track) can install, browse, call.
- [ ] Android checked on a real device: RTL layout, fonts, location prompt,
      call/WhatsApp/directions, owner sign-in and hours.
- [ ] Feedback group active; issues logged.
