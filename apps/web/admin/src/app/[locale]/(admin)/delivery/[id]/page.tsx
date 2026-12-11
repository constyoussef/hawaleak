import { ArrowRight } from "lucide-react"
import { notFound } from "next/navigation"
import { getTranslations } from "next-intl/server"
import { Button, PageHeader } from "@hawaleak/ui"
import { Link } from "@/i18n/navigation"
import { TaskDetail } from "@/components/delivery/TaskDetail"
import { listAssignableRiders } from "@/lib/actions/delivery"
import { getTask, ridersEnabled } from "@/lib/delivery"

export default async function DeliveryTaskPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await ridersEnabled())) notFound()
  const [{ id }, t] = await Promise.all([params, getTranslations("delivery")])
  const [task, riders] = await Promise.all([getTask(id), listAssignableRiders()])
  if (!task) notFound()
  return (
    <>
      <PageHeader
        eyebrow={
          <Button asChild variant="link" size="sm" className="text-ink-2">
            <Link href="/delivery">
              <ArrowRight aria-hidden className="ltr:rotate-180" />
              {t("back")}
            </Link>
          </Button>
        }
        title={t("detail.title")}
        description={t("detail.subtitle")}
      />
      <TaskDetail initial={task} riders={riders} />
    </>
  )
}
