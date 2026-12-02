import { Link, useLocation } from 'react-router-dom'
import { Home, Github } from 'lucide-react'

const COLUMNS = [
  {
    title: 'Explore',
    links: [
      { label: 'Browse homes', to: '/properties' },
      { label: 'Log in', to: '/login' },
      { label: 'Create an account', to: '/register' },
    ],
  },
  {
    title: 'For tenants',
    items: ['Search rentals by area and budget', 'Apply with a personal message', 'Pay rent through M-Pesa Paybill', 'Report repairs from your phone'],
  },
  {
    title: 'For landlords',
    items: ['A Paybill account number per unit', 'Payments matched automatically', 'SMS receipts for every payment', 'Applications and repairs in one place'],
  },
]

export default function Footer() {
  const { pathname } = useLocation()
  // The dashboard is an app screen, so it has no marketing footer
  if (pathname.startsWith('/dashboard')) return null

  const year = new Date().getFullYear()

  return (
    <footer className="bg-[#2E1C10] text-[#D8CBBB] mt-auto">
      <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-10">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-[#D9A441] text-[#2E1C10] flex items-center justify-center">
              <Home className="h-[18px] w-[18px]" strokeWidth={2.2} />
            </span>
            <span className="font-display text-xl font-semibold text-[#FBF6EE]">MyRentPal</span>
          </div>
          <p className="text-sm text-[#B8A898] leading-relaxed max-w-xs">
            Find a rental, apply online and pay rent with M-Pesa. Built for tenants and landlords in Kenya.
          </p>
        </div>

        {COLUMNS.map(({ title, links, items }) => (
          <div key={title}>
            <h3 className="text-[#FBF6EE] font-semibold mb-4 text-sm">{title}</h3>
            <ul className="flex flex-col gap-2 text-sm">
              {links?.map(({ label, to }) => (
                <li key={label}>
                  <Link to={to} className="text-[#B8A898] hover:text-[#D9A441] transition-colors">{label}</Link>
                </li>
              ))}
              {items?.map(text => <li key={text} className="text-[#B8A898]">{text}</li>)}
            </ul>
          </div>
        ))}
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#B8A898]">
          <span>© {year} MyRentPal · a portfolio project by Laura Serede</span>
          <a
            href="https://github.com/LauraSerede/MyRentPal"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1.5 hover:text-[#D9A441] transition-colors"
          >
            <Github className="h-3.5 w-3.5" /> Source on GitHub
          </a>
        </div>
      </div>
    </footer>
  )
}
