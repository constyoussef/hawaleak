# Hawaleak AI: privacy page section and store privacy answers (DRAFT)

Status: **DRAFT, 2026-12-17. Not published.** Do not paste into the live landing or
privacy page, or into a store form, before review. **Every legal claim below is marked
"needs legal review under Egypt law 151/2020"** (Personal Data Protection Law). The facts
about what the product does come from ADR-074, ADR-062, ADR-071 and the code; the legal
characterisation is not settled here.

## 1. What the product does (facts to keep the text true)

- Conversations with the assistant are **linked to the signed-in account** and **kept until the person deletes them** (one, or all). Deleting the account deletes them all (ADR-074, ADR-062). This is a deliberate exception to ADR-049.
- The assistant needs a signed-in account. Signed-out people cannot use it.
- Location is read **only while the app is open and only after the person taps**; it is not tracked in the background (ADR-071). A GPS point is used for the search and stored rounded to about 110 m with the conversation.
- The message text and, for the search, the location are sent to a model provider (**OpenAI**) to understand the request. OpenAI acts as a processor. The provider's policy for its API says data sent through the API is not used to train its models by default. **Needs legal review under Egypt law 151/2020** (processor terms, transfer abroad), and the policy must be re-read before launch.
- Prices, stock and availability are not claimed. For medicine requests the assistant only lists pharmacies.
- Message text is not written to logs. Per-run counts and cost are logged without the user's identity.

## 2. Privacy page section: English

> ### Hawaleak assistant
> The Hawaleak assistant helps you find places and services near you. You need to be signed in to use it.
>
> **What we keep.** Your conversations with the assistant (your messages, its answers and the places it showed) are saved to your account so you can come back to them. We keep them until you delete them.
>
> **What you can delete.** You can delete one conversation, or all of them, from the assistant screen at any time. If you delete your account, all your assistant conversations are deleted with it.
>
> **Your location.** The assistant only asks for your location when you choose to share it, while the app is open. We use it to find places near you and keep it with the conversation rounded to about 100 metres. If you do not share it, you can pick an area instead.
>
> **Who processes your messages.** To understand your message, we send it, and your location when you share it, to our AI provider, OpenAI, which processes it for us. We do not send your name, phone number or account details. Under the provider's API terms your data is not used to train its models. *[Needs legal review under Egypt law 151/2020: processor role, transfer outside Egypt, wording of consent.]*
>
> **What the assistant does not do.** It does not tell you that a product or medicine is in stock, and it does not give prices. Call the place to check.
>
> **Contact.** *[Contact for privacy requests: to be filled in by the founder.]*

## 3. Privacy page section: Arabic

> ### مساعد حواليك
> مساعد حواليك بيساعدك توصل لأماكن وخدمات قريبة منك. لازم تكون مسجّل دخول عشان تستخدمه.
>
> **إيه اللي بنحتفظ بيه.** محادثاتك مع المساعد (رسايلك وردوده والأماكن اللي ظهرت) بتتحفظ على حسابك عشان ترجعلها. بنحتفظ بيها لحد ما إنت تمسحها.
>
> **إيه اللي تقدر تمسحه.** تقدر تمسح محادثة واحدة أو كل المحادثات في أي وقت من شاشة المساعد. ولو مسحت حسابك، كل محادثاتك مع المساعد بتتمسح معاه.
>
> **موقعك.** المساعد مش بيطلب موقعك غير لما إنت توافق تشاركه والتطبيق مفتوح. بنستخدمه عشان نلاقي أماكن قريبة، وبنحفظه مع المحادثة بتقريب حوالي ١٠٠ متر. ولو مشاركتوش تقدر تختار منطقة.
>
> **مين بيعالج رسايلك.** عشان نفهم رسالتك، بنبعتها هي وموقعك (لو شاركته) لمزوّد الذكاء الاصطناعي بتاعنا OpenAI، وبيعالجها نيابةً عنا. مش بنبعتله اسمك ولا رقم تليفونك ولا بيانات حسابك. حسب شروط الـ API عند المزوّد، بياناتك مش بتتستخدم في تدريب نماذجه. *[محتاج مراجعة قانونية بموجب القانون المصري ١٥١ لسنة ٢٠٢٠: صفة المعالج، النقل خارج مصر، صياغة الموافقة.]*
>
> **اللي المساعد مش بيعمله.** مش بيقولك إن منتج أو دوا متوفر، ومش بيدّي أسعار. كلّم المكان وتأكد.
>
> **للتواصل.** *[وسيلة التواصل لطلبات الخصوصية: يكتبها المؤسس.]*

## 4. App Store ("App Privacy") answers, draft

For the consumer app with the assistant. Answer for the data collected **by the assistant feature**, in addition to the app's existing answers. *Needs legal review under Egypt law 151/2020, and each answer must be re-checked against the store's current wording when the form is filled.*

| Data type (Apple) | Collected | Linked to the user | Used for tracking | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| Precise or coarse **Location** | Yes, only when the user shares it in the assistant | Yes (rounded to about 110 m, kept with the conversation) | No | App functionality |
| **User Content: Other user content** (assistant messages) | Yes | Yes (kept until the user deletes it) | No | App functionality |
| **Identifiers: User ID** | Yes (the account) | Yes | No | App functionality |
| **Usage Data: Product interaction** | Aggregated counts and cost per run, no text | No | No | Analytics, abuse and cost control |
| Contact info, financial info, health, contacts, browsing history | No | n/a | n/a | n/a |

Notes: the medicine requests the person types are user content and could reveal health information; the text is stored with the account like any message. **Whether that makes it "Health & Fitness" data for the form, and sensitive data under law 151/2020, needs legal review.** Data is shared with OpenAI as a processor.

## 5. Google Play "Data safety" answers, draft

| Question | Draft answer |
| :--- | :--- |
| Does the app collect or share user data? | Collects: yes. Shares with third parties: message text and location go to a service provider (OpenAI) acting as processor; Play treats processing on our behalf as not "sharing" under its rules, **to be confirmed** |
| Approximate / precise location | Collected, optional, app functionality |
| Messages: other in-app messages / User content | Collected, app functionality, linked to account |
| Personal info: user IDs | Collected, app functionality |
| Is all data encrypted in transit? | Yes (HTTPS) |
| Can users request data deletion? | Yes: delete one or all conversations in the app, or delete the account; no web form needed for the assistant data beyond the account deletion flow |
| Data deletion URL | The existing account deletion page (ADR-062) |

## 6. Checklist before publishing

- [ ] Legal review of sections 2 to 5 under Egypt law 151/2020 (controller and processor roles, cross-border transfer, consent for location and message processing, retention "until deleted", rights of access and erasure, any registration duty with the Personal Data Protection Centre).
- [ ] Re-read OpenAI's current API data-use and retention terms and quote the date.
- [ ] Founder fills the contact for privacy requests.
- [ ] Page live on the landing site **before** the `AI=on` switch and before the app version with the assistant is submitted.
- [ ] Store forms filled from sections 4 and 5, with the screenshots of the delete flow if the store asks.
