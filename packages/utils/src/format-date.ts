export function formatDate(date: Date, locale: "en" | "ar" = "en"): string {
  const options: Intl.DateTimeFormatOptions = {
    year: "numeric",
    month: "short",
    day: "numeric",
  }
  const localeTag = locale === "ar" ? "ar-SA" : "en-US"
  return new Intl.DateTimeFormat(localeTag, options).format(date)
}
