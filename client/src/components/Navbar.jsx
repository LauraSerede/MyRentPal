import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button } from './ui/Button'
import { Home, LogOut, LayoutDashboard, Building2, Menu, X, ChevronRight } from 'lucide-react'
import toast from 'react-hot-toast'

function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)

  const handleLogout = () => {
    logout()
    toast.success('Logged out successfully')
    navigate('/')
    setMenuOpen(false)
  }

  const close = () => setMenuOpen(false)

  return (
    <nav className="sticky top-0 z-50 w-full bg-[#2E1C10] text-white border-b border-white/5">

      {/* ── Top bar ── */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand */}
        <Link to="/" onClick={close} className="flex items-center gap-2.5 hover:opacity-90">
          <span className="h-8 w-8 rounded-lg bg-[#D9A441] text-[#2E1C10] flex items-center justify-center">
            <Home className="h-[18px] w-[18px]" strokeWidth={2.2} />
          </span>
          <span className="font-display text-xl font-semibold text-[#FBF6EE]">MyRentPal</span>
        </Link>

        {/* Desktop links — hidden on mobile */}
        <div className="hidden md:flex items-center gap-2">
          <Link to="/">
            <Button variant="ghost" size="sm" className="text-[#E9DFD2] hover:text-white hover:bg-white/10">
              Home
            </Button>
          </Link>
          <Link to="/properties">
            <Button variant="ghost" size="sm" className="text-[#E9DFD2] hover:text-white hover:bg-white/10">
              Browse homes
            </Button>
          </Link>
          {user ? (
            <>
              <Link to="/dashboard">
                <Button variant="ghost" size="sm" className="text-[#E9DFD2] hover:text-white hover:bg-white/10">
                  Dashboard
                </Button>
              </Link>
              <span className="text-sm text-[#B8A898] hidden lg:block px-2">Hi, {user.name?.split(' ')[0]}</span>
              <Button
                variant="outline"
                size="sm"
                onClick={handleLogout}
                className="text-[#E9DFD2] bg-transparent border-white/25 hover:bg-white/10 hover:text-white"
              >
                <LogOut className="h-4 w-4 mr-1" /> Logout
              </Button>
            </>
          ) : (
            <>
              <Link to="/login">
                <Button variant="ghost" size="sm" className="text-[#E9DFD2] hover:text-white hover:bg-white/10">
                  Log in
                </Button>
              </Link>
              <Link to="/register">
                <Button size="sm" className="bg-[#D9A441] hover:bg-[#E3B256] text-[#2E1C10] font-semibold ml-1">
                  Get started
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Hamburger — visible on mobile only */}
        <button
          className="md:hidden p-2.5 rounded-lg text-white hover:bg-white/10 transition-colors"
          onClick={() => setMenuOpen(o => !o)}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* ── Mobile dropdown menu ── */}
      {menuOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#2E1C10]">
          <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col gap-1">
            <Link to="/" onClick={close}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-white hover:bg-white/10 transition-colors">
              <span className="flex items-center gap-2"><Home className="h-4 w-4" /> Home</span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </Link>
            <Link to="/properties" onClick={close}
              className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-white hover:bg-white/10 transition-colors">
              <span className="flex items-center gap-2"><Building2 className="h-4 w-4" /> Browse homes</span>
              <ChevronRight className="h-4 w-4 text-white/40" />
            </Link>

            {user ? (
              <>
                <Link to="/dashboard" onClick={close}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-white hover:bg-white/10 transition-colors">
                  <span className="flex items-center gap-2"><LayoutDashboard className="h-4 w-4" /> Dashboard</span>
                  <ChevronRight className="h-4 w-4 text-white/40" />
                </Link>
                <div className="border-t border-white/10 my-1" />
                <div className="px-3 py-1.5 text-xs text-white/50">Signed in as {user.name}</div>
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium text-red-300 hover:bg-white/10 transition-colors w-full text-left"
                >
                  <LogOut className="h-4 w-4" /> Logout
                </button>
              </>
            ) : (
              <>
                <div className="border-t border-white/10 my-1" />
                <Link to="/login" onClick={close}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium text-white hover:bg-white/10 transition-colors">
                  <span>Log in</span>
                  <ChevronRight className="h-4 w-4 text-white/40" />
                </Link>
                <Link to="/register" onClick={close}
                  className="flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-semibold bg-[#D9A441] text-[#2E1C10] hover:bg-[#E3B256] transition-colors">
                  <span>Get started</span>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </nav>
  )
}

export default Navbar
