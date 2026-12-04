# Usability test: Faqous (M0.5)

Status: **kit ready, not run yet.** Method from
[`ux-flow.md`](./ux-flow.md#how-well-know-its-simple-test-dont-guess). Results go in the
"Results" section below, so the findings stay next to the script.

## Setup

- **People:** 5 from Faqous, mixed ages and phone comfort. Include at least
  one person over 50 and at least one who rarely installs apps. The owner
  task goes to a real place owner, or to a tester using a test card.
- **Phone:** the tester's own phone if possible (iOS or Android beta build),
  otherwise a prepared phone with the app on the home screen. Location
  permission **not yet granted**: the first prompt is part of the test.
- **Time:** about 15 minutes each.
- **Recording:** notes on paper; screen recording only with permission.
  Don't record faces or names in the repo. Use P1–P5.

## Script (read in Arabic, word for word)

> شكراً إنك معانا. إحنا بنجرب التطبيق، مش بنجربك إنت — لو حاجة صعبة يبقى
> العيب في التطبيق. اتكلم بصوت عالي وإنت بتستخدمه: بتدور على إيه وبتفكر
> في إيه. أنا مش هقدر أساعدك وإنت بتجرب، بس بعد ما تخلص نتكلم.

Tasks: read each one aloud, then stay silent. Stop a task at 3 minutes
or when the tester gives up. That counts as a fail.

1. **صيدلية فاتحة دلوقتي** — «عايز دوا دلوقتي. لاقي صيدلية فاتحة واتصل بيها» (stop before the call connects).
2. **دكتور أطفال النهارده** — «ابنك تعبان. لاقي دكتور أطفال بيكشف النهارده.»
3. **مطعم بيوصّل دلوقتي** — «عايز تطلب أكل للبيت دلوقتي. لاقي مطعم بيوصّل وفاتح.»
4. **(صاحب مكان) غيّر ميعاد القفل النهارده** — «المحل هيقفل بدري النهارده الساعة ٨. غيّر ده في التطبيق.»

After the tasks ask:
- «إيه أصعب حاجة؟»
- «فيه حاجة كنت متوقع تلاقيها ومالقيتهاش؟»
- «هتستخدمه تاني؟ إمتى؟»

## Record sheet (one per person)

| | T1 pharmacy | T2 paediatrician | T3 delivery | T4 owner hours |
| :--- | :--- | :--- | :--- | :--- |
| Success without help (Y / N) | | | | |
| Time (seconds) | | | | |
| Hesitations: where, what they said | | | | |
| Path taken (search / category / map) | | | | |

Also note: did they allow location at the prompt? Did they understand "open
now"? Did they read the Arabic labels without trouble?

## Decision rule

A task that fails for **2 or more of 5** people gets a fix before M3's
consumer work (M0 plan). Write each one as an issue with the participants'
own words.

## Results

_To be filled in after the sessions: date, participants (P1–P5, age range,
phone), per-task success and median time, top hesitations, quotes, and the
fixes decided._
