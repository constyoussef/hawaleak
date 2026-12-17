import type en from "../messages/en.json"

type Messages = typeof en

declare global {
  // next-intl requires interface declaration merging for IntlMessages
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface IntlMessages extends Messages {}
}
