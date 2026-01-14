import { Outlet } from 'react-router-dom'
import { Header } from './Header'
import { BottomNav } from './BottomNav'

export function Layout({ showNav = true, showHeader = true, title }) {
  return (
    <div className="relative flex flex-col min-h-screen w-full max-w-md mx-auto overflow-x-hidden pb-24 bg-background-light dark:bg-background-dark text-gray-900 dark:text-white antialiased">
      {showHeader && <Header title={title} />}
      <main className="flex-1 flex flex-col px-4 pt-4 gap-6">
        <Outlet />
      </main>
      {showNav && <BottomNav />}
      {/* Bottom safe area spacer for iOS home indicator */}
      <div className="h-6 w-full"></div>
    </div>
  )
}
