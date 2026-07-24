import type { Metadata } from "next"

export const metadata: Metadata = {
  title: "Hawaleak Super Admin",
  description: "Super Admin Panel",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen">
        <aside className="w-64 border-r bg-muted/40 p-4">
          <div className="font-bold text-lg mb-6">Hawaleak Admin</div>
          <nav className="space-y-2">
            <a href="/dashboard" className="block px-3 py-2 rounded hover:bg-accent">Dashboard</a>
            <a href="/places" className="block px-3 py-2 rounded hover:bg-accent">Places</a>
            <a href="/users" className="block px-3 py-2 rounded hover:bg-accent">Users</a>
            <a href="/reports" className="block px-3 py-2 rounded hover:bg-accent">Reports</a>
          </nav>
        </aside>
        <main className="flex-1 p-6">{children}</main>
      </body>
    </html>
  )
}
