import { Skeleton } from "@hawaleak/ui"

export default function TargetsLoading() {
  return (
    <div aria-busy="true" className="space-y-6">
      <Skeleton className="h-10 w-64" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-44" />
        ))}
      </div>
      <Skeleton className="h-48" />
    </div>
  )
}
