import { useTranslations } from "next-intl"

export function ComingSoon({ title, description }: { title: string; description: string }) {
  const t = useTranslations("common")
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-foreground">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      <div className="rounded-xl border border-dashed border-border bg-card/50 p-12 text-center text-sm text-muted-foreground">
        {t("comingSoon")}
      </div>
    </div>
  )
}
