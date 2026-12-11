import { Skeleton } from "@hawaleak/ui"

export default function PlansLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-28" />
      <Skeleton className="h-24" />
      <Skeleton className="h-24" />
      <Skeleton className="h-48" />
    </div>
  )
}
