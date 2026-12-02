import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import axios from 'axios'
import { assetUrl } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import MpesaSection from '../components/MpesaSection'
import { Button } from '../components/ui/Button'
import { Input, Textarea, Select, Label } from '../components/ui/Input'
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { PageSpinner } from '../components/ui/Spinner'
import {
  LayoutDashboard, Building2, ClipboardList, Banknote,
  Plus, X, Check, Trash2, ChevronDown, ChevronUp,
  TrendingUp, Home, Users, MessageSquare, CalendarDays,
  ImageIcon, ArrowRight, Clock, CheckCircle2, XCircle, KeyRound,
  UploadCloud, Link as LinkIcon, Smartphone, Pencil,
  Wrench, AlertCircle, ChevronRight, Copy,
} from 'lucide-react'
import toast from 'react-hot-toast'

//  Shared helpers 

function StatusBadge({ status }) {
  const map = { pending: 'warning', approved: 'success', rejected: 'danger' }
  return <Badge variant={map[status] || 'secondary'} className="capitalize">{status}</Badge>
}

function EmptyState({ icon, message, sub }) {
  return (
    <div className="flex flex-col items-center justify-center py-16 text-muted-foreground border border-dashed rounded-lg">
      <div className="mb-3 opacity-25">{icon}</div>
      <p className="font-medium">{message}</p>
      {sub && <p className="text-sm mt-1 text-center max-w-xs">{sub}</p>}
    </div>
  )
}

// Amount actually paid on a rent record. Records marked paid by hand count in full.
const paidOf = (p) => (p.status === 'paid' ? p.amount : (p.amountPaid || 0))
const paymentLabel = (p) => (p.status === 'paid' ? 'paid' : (p.amountPaid > 0 ? 'part paid' : 'pending'))
const amountText = (p) => (p.status !== 'paid' && p.amountPaid > 0
  ? `KES ${p.amountPaid.toLocaleString()} of ${p.amount.toLocaleString()}`
  : `KES ${p.amount.toLocaleString()}`)

const fadeIn = {
  hidden: { opacity: 0, y: 16 },
  show:   { opacity: 1, y: 0, transition: { duration: 0.35, ease: 'easeOut' } },
}

//  Dates and months
// Rent months are stored as the first day of the month in UTC and stand for a Kenyan
// calendar month, so compare them by their UTC year and month.
const EAT_OFFSET_MS = 3 * 60 * 60 * 1000
const monthKeyOf   = (d) => new Date(d).toISOString().slice(0, 7)
const currentMonthKey = () => new Date(Date.now() + EAT_OFFSET_MS).toISOString().slice(0, 7)
const monthName = (d, opts = { month: 'long' }) => new Date(d).toLocaleString('en-GB', { ...opts, timeZone: 'UTC' })
const currentMonthName = () => monthName(new Date(Date.now() + EAT_OFFSET_MS))
const kes = (n) => `KES ${Math.round(n || 0).toLocaleString()}`

function whenText(date) {
  if (!date) return ''
  const d = new Date(date)
  const today = new Date()
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`
  const yesterday = new Date(today); yesterday.setDate(today.getDate() - 1)
  if (d.toDateString() === yesterday.toDateString()) return `Yesterday, ${time}`
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

// A small rounded label used for rent and unit status
const PILL = {
  paid:    'bg-[#E6F1E7] text-[#2F6B3A]',
  part:    'bg-[#FDF0DE] text-[#92400E]',
  due:     'bg-[#FDF0DE] text-[#92400E]',
  vacant:  'bg-[#EFEAE3] text-[#5A4C40]',
  info:    'bg-[#F7EBD3] text-[#8A6216]',
}
function Pill({ tone = 'vacant', children }) {
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${PILL[tone]}`}>{children}</span>
}

function SectionTitle({ children, action }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="font-display text-2xl font-semibold">{children}</h2>
      {action}
    </div>
  )
}

//  Main Dashboard Page

function DashboardPage() {
  const { user } = useAuth()
  return user?.role === 'landlord' ? <LandlordDashboard /> : <TenantDashboard />
}

//  Landlord Dashboard (app layout: sidebar on desktop, tab bar on phones)

const NAV_ITEMS = [
  { key: 'overview',      label: 'Overview',          short: 'Home',       Icon: LayoutDashboard },
  { key: 'properties',    label: 'Properties',        short: 'Units',      Icon: Building2 },
  { key: 'applications',  label: 'Applications',      short: 'Applicants', Icon: ClipboardList },
  { key: 'revenue',       label: 'Rent and payments', short: 'Rent',       Icon: Banknote },
  { key: 'mpesa',         label: 'M-Pesa Paybill',    short: 'M-Pesa',     Icon: Smartphone },
  { key: 'maintenance',   label: 'Repairs',           short: 'Repairs',    Icon: Wrench },
]

function LandlordDashboard() {
  const { user } = useAuth()
  const [activeSection, setActiveSection] = useState('overview')
  const [listings, setListings]                   = useState([])
  const [applications, setApplications]           = useState([])
  const [payments, setPayments]                   = useState([])
  const [maintenanceRequests, setMaintenanceRequests] = useState([])
  const [loading, setLoading]                     = useState(true)

  const loadAll = () => {
    setLoading(true)
    Promise.all([
      axios.get('/api/properties/my-listings'),
      axios.get('/api/applications/received'),
      axios.get('/api/payments'),
      axios.get('/api/maintenance'),
    ]).then(([lRes, aRes, pRes, mRes]) => {
      setListings(lRes.data)
      setApplications(aRes.data)
      setPayments(pRes.data)
      setMaintenanceRequests(mRes.data)
    }).catch(() => toast.error('Failed to load dashboard data'))
      .finally(() => setLoading(false))
  }

  useEffect(() => { loadAll() }, [])

  const go = (key) => {
    setActiveSection(key)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const pendingCount     = applications.filter(a => a.status === 'pending').length
  const openRepairsCount = maintenanceRequests.filter(m => m.status !== 'resolved').length
  const badgeFor = (key) => (key === 'applications' ? pendingCount : key === 'maintenance' ? openRepairsCount : 0)
  const initials = (user?.name || '').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase()

  return (
    <div className="flex min-h-[calc(100vh-4rem)]">

      {/* Desktop sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col gap-6 bg-[#2E1C10] text-[#D8CBBB] px-3 py-6 sticky top-16 h-[calc(100vh-4rem)]">
        <nav aria-label="Dashboard" className="flex flex-col gap-1">
          {NAV_ITEMS.map(({ key, label, Icon }) => {
            const active = activeSection === key
            const count = badgeFor(key)
            return (
              <button
                key={key}
                onClick={() => go(key)}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm w-full text-left transition-colors
                  ${active ? 'bg-[#4A2E1A] text-[#FBF6EE] font-semibold' : 'hover:bg-white/5 hover:text-[#FBF6EE] font-medium'}`}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className="flex-1">{label}</span>
                {count > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#D9A441] text-[#2E1C10] text-xs font-bold flex items-center justify-center">{count}</span>
                )}
              </button>
            )
          })}
        </nav>
        <div className="mt-auto flex items-center gap-3 p-3 rounded-xl bg-[#3A2516]">
          <div className="h-9 w-9 rounded-full bg-[#D9A441] text-[#2E1C10] font-bold text-sm flex items-center justify-center shrink-0">{initials}</div>
          <div className="min-w-0 leading-tight">
            <p className="text-[#FBF6EE] font-semibold text-sm truncate">{user?.name}</p>
            <p className="text-xs text-[#B8A898]">Landlord</p>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-10 pt-6 md:pt-8 pb-28 md:pb-12">
        <div className="max-w-6xl">
          {loading ? <PageSpinner /> : (
            <AnimatePresence mode="wait">
              <motion.div key={activeSection} variants={fadeIn} initial="hidden" animate="show">
                {activeSection === 'overview'     && <OverviewSection    listings={listings} applications={applications} payments={payments} maintenanceRequests={maintenanceRequests} go={go} />}
                {activeSection === 'properties'   && <PropertiesSection  listings={listings} setListings={setListings} applications={applications} payments={payments} setPayments={setPayments} />}
                {activeSection === 'applications' && <ApplicationsSection applications={applications} setApplications={setApplications} />}
                {activeSection === 'revenue'      && <RevenueSection     listings={listings} payments={payments} setPayments={setPayments} />}
                {activeSection === 'mpesa'        && <MpesaSection       applications={applications} onPaymentsChanged={() => axios.get('/api/payments').then(r => setPayments(r.data)).catch(() => {})} />}
                {activeSection === 'maintenance'  && <MaintenanceSection maintenanceRequests={maintenanceRequests} setMaintenanceRequests={setMaintenanceRequests} />}
              </motion.div>
            </AnimatePresence>
          )}
        </div>
      </main>

      {/* Phone tab bar */}
      <nav aria-label="Dashboard" className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">
        {NAV_ITEMS.map(({ key, short, Icon }) => {
          const active = activeSection === key
          const count = badgeFor(key)
          return (
            <button
              key={key}
              onClick={() => go(key)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] ${active ? 'text-[#5A3418] font-bold' : 'text-muted-foreground font-medium'}`}
            >
              {active && <span className="absolute top-0 inset-x-3 h-0.5 rounded-full bg-[#5A3418]" />}
              <span className="relative">
                <Icon className="h-5 w-5" />
                {count > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D9A441] text-[#2E1C10] text-[10px] font-bold flex items-center justify-center">{count}</span>
                )}
              </span>
              {short}
            </button>
          )
        })}
      </nav>
    </div>
  )
}

//  Overview Section

function OverviewSection({ listings, applications, payments, maintenanceRequests, go }) {
  const { user } = useAuth()
  const [mpesaTxs, setMpesaTxs] = useState([])
  useEffect(() => {
    axios.get('/api/mpesa/transactions').then(r => setMpesaTxs(r.data)).catch(() => {})
  }, [])

  const thisMonth = currentMonthKey()
  const paidThisMonth = (propertyId) => payments
    .filter(p => (p.property?._id || p.property) === propertyId && monthKeyOf(p.month) === thisMonth)
    .reduce((s, p) => s + paidOf(p), 0)

  // One row per unit: who lives there and where this month's rent stands
  const rows = listings.map(l => {
    const tenancy = applications.find(a => a.status === 'approved' && (a.property?._id || a.property) === l._id)
    const waiting = applications.filter(a => a.status === 'pending' && (a.property?._id || a.property) === l._id).length
    const occupied = !l.isAvailable
    const paid = occupied ? paidThisMonth(l._id) : 0
    const owed = occupied ? Math.max(0, l.rentPerMonth - paid) : 0
    let status
    if (!occupied)                 status = { tone: 'vacant', text: 'Vacant' }
    else if (owed === 0)           status = { tone: 'paid',   text: 'Paid' }
    else if (paid > 0)             status = { tone: 'part',   text: 'Part paid' }
    else                           status = { tone: 'due',    text: 'Not paid yet' }
    return { l, tenancy, waiting, occupied, paid, owed, status }
  })

  const occupiedRows = rows.filter(r => r.occupied)
  const expected  = occupiedRows.reduce((s, r) => s + r.l.rentPerMonth, 0)
  const collected = occupiedRows.reduce((s, r) => s + r.paid, 0)
  const owed      = occupiedRows.reduce((s, r) => s + r.owed, 0)
  const owing     = occupiedRows.filter(r => r.owed > 0).length
  const vacantAsking = rows.filter(r => !r.occupied).reduce((s, r) => s + r.l.rentPerMonth, 0)
  const pct = expected ? Math.min(100, Math.round((collected / expected) * 100)) : 0
  const pendingApps  = applications.filter(a => a.status === 'pending').length
  const openRepairs  = maintenanceRequests.filter(m => m.status !== 'resolved').length

  // Latest activity across payments, applications and repairs
  const activity = [
    ...mpesaTxs.map(t => (t.status === 'unmatched'
      ? { at: t.transTime || t.createdAt, tone: 'due', Icon: AlertCircle, title: `${kes(t.amount)} needs assigning`, sub: `Account typed: "${t.billRef || 'blank'}" · ref ${t.transId}`, onClick: () => go('mpesa') }
      : { at: t.transTime || t.createdAt, tone: 'paid', Icon: Smartphone, title: `${kes(t.amount)} by M-Pesa`, sub: `${t.tenant?.name || 'Tenant'}, ${t.tenancy?.accountNumber || t.billRef} · ref ${t.transId}`, onClick: () => go('mpesa') })),
    ...payments.filter(p => p.status === 'paid' && !(p.mpesaRefs?.length)).map(p => (
      { at: p.paidAt || p.updatedAt, tone: 'paid', Icon: Check, title: `${monthName(p.month)} rent paid in full`, sub: `${p.tenant?.name || 'Tenant'} · ${kes(p.amount)}`, onClick: () => go('revenue') })),
    ...applications.filter(a => a.status === 'pending').map(a => (
      { at: a.createdAt, tone: 'info', Icon: ClipboardList, title: `${a.tenant?.name || 'Someone'} applied`, sub: `${a.property?.title || ''}${a.message ? `: "${a.message}"` : ''}`, onClick: () => go('applications') })),
    ...maintenanceRequests.filter(m => m.status !== 'resolved').map(m => (
      { at: m.createdAt, tone: 'repair', Icon: Wrench, title: m.title, sub: `${m.property?.title || ''} · ${m.priority} priority`, onClick: () => go('maintenance') })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 5)

  const ICON_TONE = {
    paid:   'bg-[#E6F1E7] text-[#2F6B3A]',
    due:    'bg-[#FDF0DE] text-[#92400E]',
    info:   'bg-[#F7EBD3] text-[#8A6216]',
    repair: 'bg-[#F6E4DC] text-[#9A3412]',
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted-foreground">{currentMonthName()} {new Date().getFullYear()}</p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">{greeting()}, {user?.name?.split(' ')[0]}</h1>
        </div>
        <Button onClick={() => go('revenue')} className="h-11 px-5 rounded-xl">
          <Plus className="h-4 w-4 mr-2" /> Record a payment
        </Button>
      </div>

      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-2.5">
            <p className="text-sm font-medium text-muted-foreground">Collected in {currentMonthName()}</p>
            <p className="text-3xl font-bold tracking-tight text-[#2F6B3A]">{kes(collected)}</p>
            <div className="h-2 rounded-full bg-[#EFE7DB] overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Rent collected this month">
              <div className="h-full bg-[#2F6B3A] rounded-full" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-xs text-muted-foreground">{expected ? `${pct}% of ${kes(expected)} expected` : 'No occupied units yet'}</p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-2.5">
            <p className="text-sm font-medium text-muted-foreground">Still owed</p>
            <p className={`text-3xl font-bold tracking-tight ${owed > 0 ? 'text-[#92400E]' : ''}`}>{kes(owed)}</p>
            <p className="text-xs text-muted-foreground">
              {owing === 0 ? 'Everyone is paid up' : `${owing} ${owing === 1 ? 'tenant has' : 'tenants have'} a balance`}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-2.5">
            <p className="text-sm font-medium text-muted-foreground">Occupancy</p>
            <p className="text-3xl font-bold tracking-tight">{occupiedRows.length} of {listings.length} units</p>
            <p className="text-xs text-muted-foreground">
              {listings.length - occupiedRows.length > 0 ? `${listings.length - occupiedRows.length} vacant, asking ${kes(vacantAsking)} a month` : 'Fully let'}
            </p>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="p-5 space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Needs your attention</p>
            {pendingApps === 0 && openRepairs === 0 && <p className="text-sm font-semibold pt-1">Nothing right now</p>}
            {pendingApps > 0 && (
              <button onClick={() => go('applications')} className="w-full flex justify-between items-center py-1 text-sm font-semibold hover:text-[#5A3418]">
                {pendingApps} new application{pendingApps > 1 ? 's' : ''} <span className="text-[#8A6216]">Review</span>
              </button>
            )}
            {openRepairs > 0 && (
              <button onClick={() => go('maintenance')} className="w-full flex justify-between items-center py-1 text-sm font-semibold hover:text-[#5A3418]">
                {openRepairs} open repair{openRepairs > 1 ? 's' : ''} <span className="text-[#8A6216]">View</span>
              </button>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-5 items-start">
        <Card className="rounded-2xl lg:col-span-3 min-w-0">
          <CardContent className="p-5 pb-2">
            <div className="flex items-baseline justify-between mb-2">
              <h2 className="font-display text-xl font-semibold">Rent roll</h2>
              <button onClick={() => go('properties')} className="text-sm font-semibold text-[#8A6216] hover:text-[#5A3418]">All properties</button>
            </div>
            {rows.length === 0 ? (
              <p className="text-sm text-muted-foreground py-6">Add your first property to see its rent here.</p>
            ) : (
              <div className="overflow-x-auto -mx-1">
                <table className="w-full min-w-[520px] text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                      <th className="font-semibold py-2.5 px-1 border-b">Unit</th>
                      <th className="font-semibold py-2.5 px-2 border-b">Tenant</th>
                      <th className="font-semibold py-2.5 px-2 border-b">{currentMonthName()}</th>
                      <th className="font-semibold py-2.5 px-1 border-b">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(({ l, tenancy, waiting, occupied, paid, status }) => (
                      <tr key={l._id} className="border-b last:border-0 border-[#F3ECE2]">
                        <td className="py-3 px-1">
                          <p className="font-semibold leading-snug">{l.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {occupied ? (tenancy?.accountNumber ? `Account ${tenancy.accountNumber}` : l.address?.city) : `Asking ${kes(l.rentPerMonth)}`}
                          </p>
                        </td>
                        <td className="py-3 px-2">
                          {occupied
                            ? (tenancy?.tenant?.name || 'Occupied')
                            : <span className="text-muted-foreground">{waiting ? `${waiting} application${waiting > 1 ? 's' : ''}` : 'None yet'}</span>}
                        </td>
                        <td className="py-3 px-2">
                          {occupied
                            ? <><p className="font-semibold">{kes(paid)}</p><p className="text-xs text-muted-foreground">of {l.rentPerMonth.toLocaleString()}</p></>
                            : <span className="text-muted-foreground">None due</span>}
                        </td>
                        <td className="py-3 px-1"><Pill tone={status.tone}>{status.text}</Pill></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-2xl lg:col-span-2 min-w-0">
          <CardContent className="p-5 space-y-1">
            <h2 className="font-display text-xl font-semibold mb-2">Latest activity</h2>
            {activity.length === 0 && <p className="text-sm text-muted-foreground py-4">Payments, applications and repairs will show up here.</p>}
            {activity.map((item, i) => (
              <button key={i} onClick={item.onClick} className="w-full flex gap-3 text-left rounded-xl p-2 -mx-2 hover:bg-muted/60 transition-colors">
                <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${ICON_TONE[item.tone]}`}>
                  <item.Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-sm">{item.title}</span>
                  <span className="block text-xs text-muted-foreground line-clamp-2">{item.sub}</span>
                  <span className="block text-xs text-muted-foreground">{whenText(item.at)}</span>
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

//  Properties Section 

function PropertiesSection({ listings, setListings, applications, payments, setPayments }) {
  const [showForm, setShowForm]           = useState(false)
  const [submitting, setSubmitting]       = useState(false)
  const [selectedId, setSelectedId]       = useState(null)
  const [formImageFile, setFormImageFile] = useState(null)
  const [formImagePreview, setFormImagePreview] = useState('')
  const [formImgUploading, setFormImgUploading] = useState(false)
  const [newProperty, setNewProperty]     = useState({
    title: '', description: '', rentPerMonth: '', bedrooms: '',
    bathrooms: '', propertyType: 'apartment', features: [],
    address: { street: '', city: '', state: '', country: 'Kenya' },
  })

  const FEATURES_LIST = [
    'WiFi', 'Air Conditioning', 'Parking', 'Security Guard',
    'Generator / Backup Power', 'Water Storage / Borehole', 'Swimming Pool',
    'Gym', 'Elevator', 'CCTV', 'Furnished', 'Balcony', 'Garden / Compound',
    'Pet Friendly', 'Tiled Floors', 'Ensuite Bathroom',
  ]

  const toggleFeature = (f) => {
    setNewProperty(p => ({
      ...p,
      features: p.features.includes(f) ? p.features.filter(x => x !== f) : [...p.features, f],
    }))
  }

  const tenantMap = {}
  applications.filter(a => a.status === 'approved').forEach(a => {
    tenantMap[a.property?._id] = a.tenant
  })

  const handleChange = (e) => {
    const { name, value } = e.target
    if (['street', 'city', 'state', 'country'].includes(name)) {
      setNewProperty(p => ({ ...p, address: { ...p.address, [name]: value } }))
    } else {
      setNewProperty(p => ({ ...p, [name]: value }))
    }
  }

  const handleFormImage = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFormImageFile(file)
    setFormImagePreview(URL.createObjectURL(file))
  }

  const submitProperty = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      let images = []
      // If a photo was chosen, upload it first
      if (formImageFile) {
        setFormImgUploading(true)
        const fd = new FormData()
        fd.append('image', formImageFile)
        const { data: up } = await axios.post('/api/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
        images = [assetUrl(up.url)]
        setFormImgUploading(false)
      }
      const { data } = await axios.post('/api/properties', { ...newProperty, images })
      setListings(prev => [data, ...prev])
      setShowForm(false)
      setFormImageFile(null)
      setFormImagePreview('')
      setNewProperty({ title: '', description: '', rentPerMonth: '', bedrooms: '', bathrooms: '', propertyType: 'apartment', features: [], address: { street: '', city: '', state: '', country: 'Kenya' } })
      toast.success('Property listed!')
    } catch (err) {
      setFormImgUploading(false)
      toast.error(err.response?.data?.message || 'Failed to create listing')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-2xl font-semibold">My Properties <span className="text-muted-foreground text-base font-normal">({listings.length})</span></h3>
        <Button size="sm" className="bg-[#5A3418] hover:bg-[#5A3418]/90" onClick={() => setShowForm(!showForm)}>
          {showForm ? <X className="h-4 w-4 mr-1" /> : <Plus className="h-4 w-4 mr-1" />}
          {showForm ? 'Cancel' : 'Add Property'}
        </Button>
      </div>

      {showForm && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={submitProperty} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Title</Label>
                  <Input name="title" placeholder="e.g. Modern 2BR in Kilimani" onChange={handleChange} required />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Description</Label>
                  <Textarea name="description" placeholder="Describe the property..." onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Rent / month (KES)</Label>
                  <Input name="rentPerMonth" type="number" placeholder="25000" onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Property Type</Label>
                  <Select name="propertyType" onChange={handleChange}>
                    {['apartment', 'house', 'studio', 'bedsitter', 'commercial'].map(t => (
                      <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Bedrooms</Label>
                  <Input name="bedrooms" type="number" placeholder="2" onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Bathrooms</Label>
                  <Input name="bathrooms" type="number" placeholder="1" onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Street</Label>
                  <Input name="street" placeholder="Ngong Road" onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>City</Label>
                  <Input name="city" placeholder="Nairobi" onChange={handleChange} required />
                </div>
                <div className="space-y-1.5">
                  <Label>State / County</Label>
                  <Input name="state" placeholder="Nairobi County" onChange={handleChange} required />
                </div>

                {/* Image upload */}
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Property Photo <span className="text-muted-foreground font-normal">(optional)</span></Label>
                  <label className="flex items-center gap-3 w-full h-11 px-3 rounded-lg border-2 border-dashed border-muted-foreground/30 hover:border-[#5A3418]/60 text-sm text-muted-foreground hover:text-[#5A3418] cursor-pointer transition-colors bg-muted/20">
                    <UploadCloud className="h-4 w-4 shrink-0" />
                    <span className="truncate">{formImageFile ? formImageFile.name : 'Choose photo (JPG, PNG, WEBP · max 5 MB)'}</span>
                    <input type="file" accept="image/*" className="sr-only" onChange={handleFormImage} />
                  </label>
                  {formImagePreview && (
                    <div className="relative mt-1 w-full h-40 rounded-lg overflow-hidden border">
                      <img src={formImagePreview} alt="preview" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => { setFormImageFile(null); setFormImagePreview('') }}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Features / amenities */}
                <div className="sm:col-span-2 space-y-2">
                  <Label>Features &amp; Amenities <span className="text-muted-foreground font-normal">(select all that apply)</span></Label>
                  <div className="flex flex-wrap gap-2">
                    {FEATURES_LIST.map(f => {
                      const on = newProperty.features.includes(f)
                      return (
                        <button
                          key={f} type="button"
                          onClick={() => toggleFeature(f)}
                          className={`text-xs px-3 py-1.5 rounded-full border transition-colors ${
                            on
                              ? 'bg-[#5A3418] text-white border-[#5A3418]'
                              : 'text-muted-foreground border-border hover:border-[#5A3418]/60 hover:text-[#5A3418]'
                          }`}
                        >
                          {on ? '✓ ' : ''}{f}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
              <Button type="submit" className="bg-[#5A3418] hover:bg-[#5A3418]/90" disabled={submitting || formImgUploading}>
                {formImgUploading ? 'Uploading photo…' : submitting ? 'Submitting…' : 'Submit Listing'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {listings.length === 0 ? (
        <EmptyState icon={<Building2 className="h-10 w-10" />} message="No properties yet" sub="Add your first property to get started" />
      ) : (
        <div className="space-y-3">
          {listings.map(l => {
            const tenant = tenantMap[l._id]
            const img = l.images?.[0]
            return (
              <Card key={l._id} className="hover:shadow-md transition-shadow cursor-pointer group" onClick={() => setSelectedId(l._id)}>
                <CardContent className="pt-0 pb-0 overflow-hidden rounded-lg">
                  <div className="flex gap-0">
                    {/* Thumbnail */}
                    <div className="shrink-0 w-24 sm:w-32 h-24 sm:h-28 relative overflow-hidden rounded-l-lg">
                      {img
                        ? <img src={img} alt={l.title} className="w-full h-full object-cover" />
                        : <div className="w-full h-full bg-gradient-to-br from-[#2E1C10] to-[#5A3418]/60 flex items-center justify-center"><Building2 className="h-6 w-6 text-white/30" /></div>
                      }
                    </div>
                    {/* Info */}
                    <div className="flex-1 min-w-0 p-3 flex flex-col justify-between">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-sm leading-tight">{l.title}</p>
                          <Badge variant={l.isAvailable ? 'success' : 'secondary'} className="text-[10px]">
                            {l.isAvailable ? 'Available' : 'Occupied'}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{l.address.city} · {l.bedrooms}bd · {l.bathrooms}ba · <span className="capitalize">{l.propertyType}</span></p>
                        <p className="text-[#5A3418] font-bold text-sm">KES {l.rentPerMonth.toLocaleString()}/mo</p>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        {tenant
                          ? <p className="text-xs text-green-700 font-medium truncate">👤 {tenant.name}</p>
                          : <p className="text-xs text-muted-foreground">No current tenant</p>
                        }
                        <span className="flex items-center gap-0.5 text-xs text-[#5A3418] font-medium opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          Manage <ArrowRight className="h-3 w-3" />
                        </span>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Property detail drawer */}
      <AnimatePresence>
        {selectedId && (() => {
          const prop = listings.find(l => l._id === selectedId)
          if (!prop) return null
          return (
            <PropertyDrawer
              property={prop}
              applications={applications}
              payments={payments}
              setPayments={setPayments}
              setListings={setListings}
              onClose={() => setSelectedId(null)}
            />
          )
        })()}
      </AnimatePresence>
    </div>
  )
}

// ── Property Detail Drawer ────────────────────────────────────────────────────

const DRAWER_TABS = [
  { key: 'overview',    label: 'Overview',    Icon: Building2 },
  { key: 'tenants',     label: 'Tenants',     Icon: Users },
  { key: 'financials',  label: 'Financials',  Icon: Banknote },
]

function PropertyDrawer({ property, applications, payments, setPayments, setListings, onClose }) {
  const [tab, setTab]               = useState('overview')
  const [imageUrl, setImageUrl]     = useState(property.images?.[0] || '')
  const [savingImg, setSavingImg]   = useState(false)
  const [uploading, setUploading]   = useState(false)
  const [urlMode, setUrlMode]       = useState(false)   // toggle between file-pick and URL paste
  const [toggling, setToggling]     = useState(false)

  // .toString() on both sides handles MongoDB ObjectId vs plain string comparisons
  const propId    = property._id?.toString()
  const propApps  = applications.filter(a => (a.property?._id?.toString() ?? a.property?.toString()) === propId && a.status === 'approved')
  const propPays  = payments.filter(p => (p.property?._id?.toString() ?? p.property?.toString()) === propId)
  const collected   = propPays.reduce((s, p) => s + paidOf(p), 0)
  // Outstanding = rent owed across all recorded months minus what has been collected
  // e.g. rent 40,000, paid 23,000 → outstanding 17,000
  const uniqueMonths  = new Set(propPays.map(p => new Date(p.month).toISOString().slice(0, 7))).size
  const outstanding   = Math.max(0, uniqueMonths * property.rentPerMonth - collected)

  const saveImage = async (url = imageUrl) => {
    setSavingImg(true)
    try {
      const { data } = await axios.put(`/api/properties/${property._id}`, { images: url ? [url] : [] })
      setListings(prev => prev.map(l => l._id === property._id ? data : l))
      toast.success('Image updated')
    } catch { toast.error('Failed to save image') }
    finally { setSavingImg(false) }
  }

  const uploadFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const form = new FormData()
      form.append('image', file)
      const { data } = await axios.post('/api/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      // data.url is like /uploads/uuid.jpg; assetUrl adds the backend address
      const fullUrl = assetUrl(data.url)
      setImageUrl(fullUrl)
      await saveImage(fullUrl)
    } catch { toast.error('Upload failed') }
    finally { setUploading(false) }
  }

  const toggleAvailability = async () => {
    setToggling(true)
    try {
      const { data } = await axios.put(`/api/properties/${property._id}`, { isAvailable: !property.isAvailable })
      setListings(prev => prev.map(l => l._id === property._id ? data : l))
      toast.success(data.isAvailable ? 'Listed as available' : 'Marked as occupied')
    } catch { toast.error('Failed to update availability') }
    finally { setToggling(false) }
  }

  const markPaid = async (paymentId) => {
    try {
      const { data } = await axios.put(`/api/payments/${paymentId}/mark-paid`)
      setPayments(prev => prev.map(p => p._id === paymentId ? data : p))
      toast.success('Marked as paid!')
    } catch { toast.error('Failed to update') }
  }

  return (
    <>
      {/* Backdrop */}
      <div className="fixed inset-0 z-40 bg-black/40 backdrop-blur-sm" onClick={onClose} />

      {/* Drawer panel */}
      <motion.div
        className="fixed right-0 top-0 h-full w-full sm:w-[480px] bg-background z-50 shadow-2xl flex flex-col"
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', damping: 28, stiffness: 220 }}
      >
        {/* Header */}
        <div className="flex items-start justify-between px-4 pt-4 pb-3 border-b shrink-0">
          <div className="min-w-0 mr-3">
            <h2 className="font-bold text-lg leading-tight line-clamp-1">{property.title}</h2>
            <p className="text-sm text-muted-foreground">{property.address.street}, {property.address.city}</p>
          </div>
          <button onClick={onClose} className="shrink-0 p-1.5 rounded-lg hover:bg-muted transition-colors mt-0.5">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Tab bar */}
        <div className="flex border-b shrink-0 px-1">
          {DRAWER_TABS.map(({ key, label, Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-1.5 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition-colors flex-1 justify-center
                ${tab === key ? 'border-[#5A3418] text-[#5A3418]' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-5">

          {/* ── Overview tab ── */}
          {tab === 'overview' && (
            <>
              {/* Image */}
              <div>
                {/* Image preview */}
              <div className="relative w-full h-52 rounded-xl overflow-hidden bg-gradient-to-br from-[#2E1C10] to-[#5A3418]/60">
                {imageUrl
                  ? <img src={imageUrl} alt={property.title} className="w-full h-full object-cover"
                      onError={e => { e.currentTarget.style.display = 'none' }} />
                  : <div className="w-full h-full flex flex-col items-center justify-center gap-2">
                      <ImageIcon className="h-10 w-10 text-white/25" />
                      <p className="text-white/40 text-sm">No photo yet</p>
                    </div>
                }
                {(uploading || savingImg) && (
                  <div className="absolute inset-0 bg-black/50 flex items-center justify-center rounded-xl">
                    <div className="w-7 h-7 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  </div>
                )}
              </div>

              {/* Upload controls */}
              <div className="mt-2 space-y-2">
                {/* Mode toggle */}
                <div className="flex gap-2">
                  <button
                    onClick={() => setUrlMode(false)}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border transition-colors ${
                      !urlMode ? 'bg-[#5A3418] text-white border-[#5A3418]' : 'text-muted-foreground hover:text-foreground border-border'
                    }`}
                  >
                    <UploadCloud className="h-3.5 w-3.5" /> Upload file
                  </button>
                  <button
                    onClick={() => setUrlMode(true)}
                    className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border transition-colors ${
                      urlMode ? 'bg-[#5A3418] text-white border-[#5A3418]' : 'text-muted-foreground hover:text-foreground border-border'
                    }`}
                  >
                    <LinkIcon className="h-3.5 w-3.5" /> Paste URL
                  </button>
                </div>

                {!urlMode ? (
                  /* File picker */
                  <label className="flex items-center justify-center gap-2 w-full h-11 rounded-lg border-2 border-dashed border-muted-foreground/30 hover:border-[#5A3418]/60 text-sm text-muted-foreground hover:text-[#5A3418] cursor-pointer transition-colors bg-muted/20">
                    <UploadCloud className="h-4 w-4" />
                    {uploading ? 'Uploading…' : 'Choose photo (JPG, PNG, WEBP · max 5 MB)'}
                    <input type="file" accept="image/*" className="sr-only" onChange={uploadFile} disabled={uploading} />
                  </label>
                ) : (
                  /* URL input */
                  <div className="flex gap-2">
                    <Input
                      placeholder="https://example.com/photo.jpg"
                      value={imageUrl}
                      onChange={e => setImageUrl(e.target.value)}
                      className="text-sm"
                    />
                    <Button size="sm" variant="outline" onClick={() => saveImage()} disabled={savingImg} className="shrink-0 px-3">
                      {savingImg ? '…' : 'Save'}
                    </Button>
                  </div>
                )}
              </div>
              </div>

              {/* Details grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-sm">
                {[
                  ['Type',      property.propertyType],
                  ['Bedrooms',  property.bedrooms],
                  ['Bathrooms', property.bathrooms],
                  ['City',      property.address.city],
                  ['County',    property.address.state],
                  ['Rent',      `KES ${property.rentPerMonth.toLocaleString()}/mo`],
                ].map(([label, val]) => (
                  <div key={label} className="bg-muted/50 rounded-lg p-2.5">
                    <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
                    <p className="font-medium text-sm capitalize truncate">{val}</p>
                  </div>
                ))}
              </div>

              {/* Availability toggle */}
              <div className={`flex items-center justify-between p-4 rounded-xl border gap-3
                ${property.isAvailable ? 'border-green-200 bg-green-50/60' : 'border-amber-200 bg-amber-50/60'}`}>
                <div>
                  <p className="font-semibold text-sm">
                    {property.isAvailable ? '🟢 Listed as Available' : '🟠 Marked as Occupied'}
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {property.isAvailable
                      ? 'Tenants can find and apply for this property'
                      : 'Hidden from public search — not accepting applications'}
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={toggleAvailability}
                  disabled={toggling}
                  className={`shrink-0 ${property.isAvailable ? 'bg-amber-500 hover:bg-amber-600' : 'bg-green-600 hover:bg-green-700'}`}
                >
                  {toggling ? '…' : property.isAvailable ? 'Mark Occupied' : 'List Available'}
                </Button>
              </div>
            </>
          )}

          {/* ── Tenants tab ── */}
          {tab === 'tenants' && (
            propApps.length === 0
              ? <EmptyState icon={<Users className="h-8 w-8" />} message="No tenant history" sub="Approved applications for this property appear here" />
              : <div className="space-y-3">
                  {propApps.map(a => (
                    <Card key={a._id}>
                      <CardContent className="pt-3 pb-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full bg-[#5A3418]/10 flex items-center justify-center shrink-0">
                            <span className="text-[#5A3418] font-bold">{a.tenant?.name?.[0]?.toUpperCase()}</span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-sm">{a.tenant?.name}</p>
                            <p className="text-xs text-muted-foreground truncate">{a.tenant?.email}</p>
                            <p className="text-xs text-muted-foreground">
                              Approved {new Date(a.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                            </p>
                          </div>
                          <Badge variant="success" className="shrink-0">Active</Badge>
                        </div>
                        {a.message && (
                          <p className="mt-2 pt-2 border-t text-xs text-muted-foreground italic">"{a.message}"</p>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
          )}

          {/* ── Financials tab ── */}
          {tab === 'financials' && (
            <>
              {propPays.length > 0 && (
                <div className="grid grid-cols-2 gap-3">
                  <Card>
                    <CardContent className="pt-3 pb-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Total Collected</p>
                      <p className="font-bold text-green-600 text-lg">KES {collected.toLocaleString()}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-3 pb-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
                      <p className="font-bold text-amber-600 text-lg">KES {outstanding.toLocaleString()}</p>
                    </CardContent>
                  </Card>
                </div>
              )}

              {propPays.length === 0
                ? <EmptyState icon={<Banknote className="h-8 w-8" />} message="No payment records" sub="Add records in the Revenue section to track payments here" />
                : <div className="space-y-2">
                    {propPays.map(p => (
                      <div key={p._id} className="flex items-center justify-between gap-2 p-3 rounded-lg border hover:bg-muted/30 transition-colors">
                        <div className="min-w-0">
                          <p className="text-sm font-medium">
                            {new Date(p.month).toLocaleString('default', { month: 'long', year: 'numeric' })}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">{p.tenant?.name}</p>
                          {p.notes && <p className="text-xs italic text-muted-foreground">{p.notes}</p>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right">
                            <p className={`font-bold text-sm ${p.status === 'paid' ? 'text-green-600' : 'text-amber-600'}`}>
                              {amountText(p)}
                            </p>
                            <Badge variant={p.status === 'paid' ? 'success' : 'warning'} className="capitalize text-[10px]">
                              {paymentLabel(p)}
                            </Badge>
                          </div>
                          {p.status === 'pending' && (
                            <Button size="sm" className="bg-green-600 hover:bg-green-700 h-7 text-xs px-2" onClick={() => markPaid(p._id)}>
                              <Check className="h-3 w-3 mr-1" /> Paid
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
              }
            </>
          )}
        </div>
      </motion.div>
    </>
  )
}

//  Applications Section (Inbox) 

function ApplicationsSection({ applications, setApplications }) {
  const [expandedId, setExpandedId] = useState(null)
  const [replyMsgs, setReplyMsgs]   = useState({})
  const [processing, setProcessing] = useState({})

  const pending  = applications.filter(a => a.status === 'pending')
  const reviewed = applications.filter(a => a.status !== 'pending')

  const respond = async (appId, status) => {
    setProcessing(p => ({ ...p, [appId]: true }))
    try {
      await axios.put(`/api/applications/${appId}/status`, {
        status,
        landlordMessage: replyMsgs[appId] || '',
      })
      setApplications(prev => prev.map(a => a._id === appId ? { ...a, status, landlordMessage: replyMsgs[appId] || '' } : a))
      setExpandedId(null)
      toast.success(`Application ${status}`)
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update')
    } finally {
      setProcessing(p => ({ ...p, [appId]: false }))
    }
  }

  const AppCard = ({ a }) => {
    const isExpanded = expandedId === a._id
    return (
      <Card className={`transition-shadow ${a.status === 'pending' ? 'border-amber-200' : ''}`}>
        <CardContent className="pt-4 pb-3">
          <div className="flex items-start justify-between gap-3 cursor-pointer" onClick={() => setExpandedId(isExpanded ? null : a._id)}>
            <div className="space-y-0.5 flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-semibold text-sm">{a.tenant?.name}</p>
                <StatusBadge status={a.status} />
              </div>
              <p className="text-xs text-muted-foreground">{a.tenant?.email}</p>
              <p className="text-xs text-muted-foreground">Applied for: <span className="font-medium text-foreground">{a.property?.title}</span></p>
              <p className="text-xs text-muted-foreground">KES {a.property?.rentPerMonth?.toLocaleString()}/mo  {a.property?.address?.city}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0 mt-1">
              <p className="text-xs text-muted-foreground hidden sm:block">{new Date(a.createdAt).toLocaleDateString()}</p>
              {isExpanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
            </div>
          </div>

          <AnimatePresence>
            {isExpanded && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <div className="mt-4 pt-4 border-t space-y-4">
                  {a.message && (
                    <div className="bg-muted rounded-lg p-3">
                      <p className="text-xs font-medium text-muted-foreground mb-1 flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> Tenant message
                      </p>
                      <p className="text-sm">"{a.message}"</p>
                    </div>
                  )}

                  {a.status === 'pending' && (
                    <>
                      <div className="space-y-1.5">
                        <Label>Reply to tenant (optional)</Label>
                        <Textarea
                          placeholder="Write a response message..."
                          value={replyMsgs[a._id] || ''}
                          onChange={e => setReplyMsgs(p => ({ ...p, [a._id]: e.target.value }))}
                          rows={2}
                        />
                      </div>
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700"
                          onClick={() => respond(a._id, 'approved')}
                          disabled={processing[a._id]}
                        >
                          <Check className="h-3.5 w-3.5 mr-1" /> Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => respond(a._id, 'rejected')}
                          disabled={processing[a._id]}
                        >
                          <X className="h-3.5 w-3.5 mr-1" /> Reject
                        </Button>
                      </div>
                    </>
                  )}

                  {a.landlordMessage && (
                    <div className="bg-[#5A3418]/5 border border-[#5A3418]/20 rounded-lg p-3">
                      <p className="text-xs font-medium text-[#5A3418] mb-1 flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" /> Your reply
                      </p>
                      <p className="text-sm">"{a.landlordMessage}"</p>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <h3 className="font-display text-2xl font-semibold">Applications</h3>
      {applications.length === 0 ? (
        <EmptyState icon={<ClipboardList className="h-10 w-10" />} message="No applications yet" sub="Applications from tenants will appear here" />
      ) : (
        <>
          {pending.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-amber-700 flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" /> Pending Review ({pending.length})
              </p>
              {pending.map(a => <AppCard key={a._id} a={a} />)}
            </div>
          )}
          {reviewed.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-muted-foreground">Reviewed ({reviewed.length})</p>
              {reviewed.map(a => <AppCard key={a._id} a={a} />)}
            </div>
          )}
        </>
      )}
    </div>
  )
}

//  Revenue Section 

function RevenueSection({ listings, payments, setPayments }) {
  const [showForm, setShowForm]     = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [newPayment, setNewPayment] = useState({ propertyId: '', tenantId: '', amount: '', month: '', notes: '' })
  const [approvedTenants, setApprovedTenants] = useState([])

  useEffect(() => {
    axios.get('/api/applications/received')
      .then(r => setApprovedTenants(r.data.filter(a => a.status === 'approved')))
      .catch(() => {})
  }, [])

  const now       = new Date()
  const thisMonth = payments.filter(p => {
    const d = new Date(p.month)
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
  })
  const expected    = listings.filter(l => !l.isAvailable).reduce((s, l) => s + l.rentPerMonth, 0)
  const collected   = thisMonth.reduce((s, p) => s + paidOf(p), 0)
  // Outstanding = what should have come in this month minus what actually has
  const outstanding = Math.max(0, expected - collected)

  const submitPayment = async (e) => {
    e.preventDefault()
    setSubmitting(true)
    try {
      const { data } = await axios.post('/api/payments', newPayment)
      setPayments(prev => [data, ...prev])
      setShowForm(false)
      setNewPayment({ propertyId: '', tenantId: '', amount: '', month: '', notes: '' })
      toast.success('Payment record created')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create payment record')
    } finally {
      setSubmitting(false)
    }
  }

  const markPaid = async (paymentId) => {
    try {
      const { data } = await axios.put(`/api/payments/${paymentId}/mark-paid`)
      setPayments(prev => prev.map(p => p._id === paymentId ? data : p))
      toast.success('Marked as paid!')
    } catch {
      toast.error('Failed to update payment')
    }
  }

  const deletePayment = async (paymentId) => {
    try {
      await axios.delete(`/api/payments/${paymentId}`)
      setPayments(prev => prev.filter(p => p._id !== paymentId))
      toast.success('Record deleted')
    } catch {
      toast.error('Failed to delete')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-2xl font-semibold">Rent and payments</h3>
        <Button size="sm" className="bg-[#5A3418] hover:bg-[#5A3418]/90" onClick={() => setShowForm(!showForm)}>
          {showForm ? <X className="h-4 w-4 mr-1" /> : <Plus className="h-4 w-4 mr-1" />}
          {showForm ? 'Cancel' : 'Add Payment Record'}
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Monthly Expected</p>
            <p className="text-xl font-bold text-[#5A3418]">KES {expected.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Collected This Month</p>
            <p className="text-xl font-bold text-green-600">KES {collected.toLocaleString()}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 pb-4">
            <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
            <p className="text-xl font-bold text-amber-600">KES {outstanding.toLocaleString()}</p>
          </CardContent>
        </Card>
      </div>

      {showForm && (
        <Card>
          <CardContent className="pt-5">
            <form onSubmit={submitPayment} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Property</Label>
                  <Select value={newPayment.propertyId} onChange={e => setNewPayment(p => ({ ...p, propertyId: e.target.value }))} required>
                    <option value="">Select property</option>
                    {listings.map(l => <option key={l._id} value={l._id}>{l.title}</option>)}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Tenant</Label>
                  <Select value={newPayment.tenantId} onChange={e => setNewPayment(p => ({ ...p, tenantId: e.target.value }))} required>
                    <option value="">Select tenant</option>
                    {approvedTenants.map(a => (
                      <option key={a._id} value={a.tenant?._id}>{a.tenant?.name}  {a.property?.title}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Amount (KES)</Label>
                  <Input type="number" placeholder="25000" value={newPayment.amount} onChange={e => setNewPayment(p => ({ ...p, amount: e.target.value }))} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Month</Label>
                  <Input type="month" value={newPayment.month} onChange={e => setNewPayment(p => ({ ...p, month: e.target.value }))} required />
                </div>
                <div className="sm:col-span-2 space-y-1.5">
                  <Label>Notes (optional)</Label>
                  <Input placeholder="e.g. Paid via M-Pesa" value={newPayment.notes} onChange={e => setNewPayment(p => ({ ...p, notes: e.target.value }))} />
                </div>
              </div>
              <Button type="submit" className="bg-[#5A3418] hover:bg-[#5A3418]/90" disabled={submitting}>
                {submitting ? 'Saving...' : 'Save Record'}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {payments.length === 0 ? (
        <EmptyState icon={<Banknote className="h-10 w-10" />} message="No payment records yet" sub="Add a record to start tracking rent payments" />
      ) : (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground font-medium">Payment History</p>
          {payments.map(p => (
            <Card key={p._id}>
              <CardContent className="pt-3 pb-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <div className="space-y-0.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-sm">{p.property?.title}</p>
                      <Badge variant={p.status === 'paid' ? 'success' : 'warning'} className="capitalize">{paymentLabel(p)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {p.tenant?.name}  {new Date(p.month).toLocaleString('default', { month: 'long', year: 'numeric' })}
                    </p>
                    {p.notes && <p className="text-xs text-muted-foreground italic">{p.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <p className={`font-bold text-sm ${p.status === 'paid' ? 'text-green-600' : 'text-amber-600'}`}>
                      {amountText(p)}
                    </p>
                    {p.status === 'pending' && (
                      <Button size="sm" className="bg-green-600 hover:bg-green-700 h-7 text-xs" onClick={() => markPaid(p._id)}>
                        <Check className="h-3 w-3 mr-1" /> Mark Paid
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" className="h-7 text-muted-foreground hover:text-destructive" onClick={() => deletePayment(p._id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}

//  Maintenance Section (Landlord) 

function MaintenanceSection({ maintenanceRequests, setMaintenanceRequests }) {
  const [updatingId, setUpdatingId] = useState(null)
  const [noteEditing, setNoteEditing] = useState(null)   // request._id
  const [noteInput,   setNoteInput]  = useState('')

  const PRIORITY_STYLE = {
    low:    'bg-green-100 text-green-700 border-green-200',
    medium: 'bg-amber-100 text-amber-700 border-amber-200',
    high:   'bg-red-100 text-red-600 border-red-200',
  }

  const STATUS_STYLE = {
    'open':        'bg-red-100 text-red-600',
    'in-progress': 'bg-amber-100 text-amber-700',
    'resolved':    'bg-green-100 text-green-700',
  }

  const STATUS_NEXT = {
    'open':        'in-progress',
    'in-progress': 'resolved',
    'resolved':    null,
  }

  const STATUS_LABEL = {
    'open':        'Mark In-Progress',
    'in-progress': 'Mark Resolved',
    'resolved':    null,
  }

  const updateStatus = async (req, newStatus) => {
    setUpdatingId(req._id)
    try {
      const { data } = await axios.put(`/api/maintenance/${req._id}/status`, { status: newStatus })
      setMaintenanceRequests(prev => prev.map(r => r._id === req._id ? { ...r, ...data } : r))
      toast.success(`Status updated to "${newStatus}"`)
    } catch {
      toast.error('Failed to update status')
    } finally {
      setUpdatingId(null)
    }
  }

  const saveNote = async (req) => {
    setUpdatingId(req._id)
    try {
      const { data } = await axios.put(`/api/maintenance/${req._id}/status`, {
        status: req.status,
        landlordNote: noteInput,
      })
      setMaintenanceRequests(prev => prev.map(r => r._id === req._id ? { ...r, ...data } : r))
      setNoteEditing(null)
      toast.success('Note saved')
    } catch {
      toast.error('Failed to save note')
    } finally {
      setUpdatingId(null)
    }
  }

  const deleteRequest = async (id) => {
    try {
      await axios.delete(`/api/maintenance/${id}`)
      setMaintenanceRequests(prev => prev.filter(r => r._id !== id))
      toast.success('Request deleted')
    } catch {
      toast.error('Failed to delete')
    }
  }

  const open        = maintenanceRequests.filter(r => r.status === 'open')
  const inProgress  = maintenanceRequests.filter(r => r.status === 'in-progress')
  const resolved    = maintenanceRequests.filter(r => r.status === 'resolved')

  const groups = [
    { label: 'Open',        items: open,       dot: 'bg-red-500' },
    { label: 'In Progress', items: inProgress,  dot: 'bg-amber-500' },
    { label: 'Resolved',    items: resolved,   dot: 'bg-green-500' },
  ]

  if (maintenanceRequests.length === 0) {
    return <EmptyState icon={<Wrench className="h-10 w-10" />} message="No maintenance requests" sub="Tenants will submit repair requests here" />
  }

  return (
    <div className="space-y-6">
      {groups.map(({ label, items, dot }) => items.length > 0 && (
        <div key={label}>
          <div className="flex items-center gap-2 mb-3">
            <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
              {label} ({items.length})
            </h3>
          </div>

          <div className="space-y-3">
            {items.map(r => (
              <Card key={r._id} className={`overflow-hidden ${r.status === 'resolved' ? 'opacity-70' : ''}`}>
                <CardContent className="p-0">
                  {/* Header row */}
                  <div className="flex items-start gap-3 p-4 pb-2">
                    {/* Priority bar */}
                    <div className={`shrink-0 mt-1 h-2 w-2 rounded-full ${r.priority === 'high' ? 'bg-red-500' : r.priority === 'medium' ? 'bg-amber-500' : 'bg-green-500'}`} />

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-sm leading-tight">{r.title}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {r.property?.title} · {r.tenant?.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border capitalize ${PRIORITY_STYLE[r.priority]}`}>
                            {r.priority}
                          </span>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${STATUS_STYLE[r.status]}`}>
                            {r.status}
                          </span>
                        </div>
                      </div>

                      <p className="text-sm mt-2 text-foreground/80 leading-relaxed">{r.description}</p>

                      {/* Photo */}
                      {r.photo && (
                        <img
                          src={r.photo} alt="issue"
                          className="mt-2 rounded-lg w-full max-h-48 object-cover border"
                        />
                      )}

                      {/* Landlord note */}
                      {noteEditing === r._id ? (
                        <div className="mt-3 space-y-2">
                          <textarea
                            rows={2}
                            className="w-full text-sm rounded-lg border px-3 py-2 bg-background resize-none focus:outline-none focus:ring-2 focus:ring-[#5A3418]/40"
                            placeholder="Add a note to the tenant…"
                            value={noteInput}
                            onChange={e => setNoteInput(e.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button size="sm" className="bg-[#5A3418] hover:bg-[#4A2A12] text-white h-7 text-xs"
                              onClick={() => saveNote(r)} disabled={updatingId === r._id}>
                              Save Note
                            </Button>
                            <Button size="sm" variant="outline" className="h-7 text-xs"
                              onClick={() => setNoteEditing(null)}>
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : r.landlordNote ? (
                        <div className="mt-2 bg-[#5A3418]/5 border border-[#5A3418]/20 rounded-lg px-3 py-2 flex items-start justify-between gap-2">
                          <p className="text-xs text-[#5A3418]">
                            <span className="font-semibold">Your note:</span> {r.landlordNote}
                          </p>
                          <button onClick={() => { setNoteEditing(r._id); setNoteInput(r.landlordNote) }}
                            className="shrink-0 text-[#5A3418] hover:text-[#4A2A12]">
                            <Pencil className="h-3 w-3" />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Footer action row */}
                  <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-t bg-muted/20">
                    <div className="flex gap-2">
                      {STATUS_NEXT[r.status] && (
                        <Button
                          size="sm"
                          className="bg-[#5A3418] hover:bg-[#4A2A12] text-white h-7 text-xs"
                          onClick={() => updateStatus(r, STATUS_NEXT[r.status])}
                          disabled={updatingId === r._id}
                        >
                          <Check className="h-3 w-3 mr-1" />
                          {STATUS_LABEL[r.status]}
                        </Button>
                      )}
                      {!r.landlordNote && noteEditing !== r._id && (
                        <Button size="sm" variant="outline" className="h-7 text-xs"
                          onClick={() => { setNoteEditing(r._id); setNoteInput('') }}>
                          <MessageSquare className="h-3 w-3 mr-1" /> Add Note
                        </Button>
                      )}
                    </div>
                    <Button size="sm" variant="ghost" className="h-7 text-muted-foreground hover:text-destructive"
                      onClick={() => deleteRequest(r._id)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

//  Tenant Dashboard

function TenantDashboard() {
  const { user, setUser }               = useAuth()
  const [tab, setTab]                   = useState('home')
  const [applications, setApplications] = useState([])
  const [payments, setPayments]         = useState([])
  const [loading, setLoading]           = useState(true)
  const [paymentsLoading, setPaymentsLoading] = useState(false)

  // Phone management
  const [editingPhone, setEditingPhone] = useState(false)
  const [phoneInput, setPhoneInput]     = useState(user?.phone || '')
  const [savingPhone, setSavingPhone]   = useState(false)

  // M-Pesa STK Push
  const [stkLoading, setStkLoading]     = useState(null) // payment._id being processed

  // M-Pesa Paybill details (Paybill number comes from the server)
  const [mpesaConfig, setMpesaConfig]   = useState(null)
  useEffect(() => {
    axios.get('/api/mpesa/config').then(r => setMpesaConfig(r.data)).catch(() => {})
  }, [])

  // Maintenance requests
  const [maintenanceRequests, setMaintenanceRequests] = useState([])
  const [maintenanceLoading, setMaintenanceLoading]   = useState(false)
  const [showMaintForm, setShowMaintForm]             = useState(false)
  const [submittingMaint, setSubmittingMaint]         = useState(false)
  const [newRequest, setNewRequest] = useState({ title: '', description: '', priority: 'medium', photo: '' })

  useEffect(() => {
    axios.get('/api/applications/my-applications')
      .then(r => setApplications(r.data))
      .catch(() => toast.error('Failed to load applications'))
      .finally(() => setLoading(false))
  }, [])

  // Payments load straight away: the Home tab shows the balance
  useEffect(() => {
    setPaymentsLoading(true)
    axios.get('/api/payments/my-payments')
      .then(r => setPayments(r.data))
      .catch(() => toast.error('Failed to load payments'))
      .finally(() => setPaymentsLoading(false))
  }, [])

  useEffect(() => {
    if (tab === 'maintenance' && maintenanceRequests.length === 0) {
      setMaintenanceLoading(true)
      axios.get('/api/maintenance/my-requests')
        .then(r => setMaintenanceRequests(r.data))
        .catch(() => toast.error('Failed to load maintenance requests'))
        .finally(() => setMaintenanceLoading(false))
    }
  }, [tab])

  const withdraw = async (appId) => {
    try {
      await axios.delete(`/api/applications/${appId}`)
      setApplications(prev => prev.filter(a => a._id !== appId))
      toast.success('Application withdrawn')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to withdraw')
    }
  }

  const savePhone = async () => {
    setSavingPhone(true)
    try {
      const { data } = await axios.put('/api/users/profile', { phone: phoneInput })
      if (setUser) setUser(data.user)
      setEditingPhone(false)
      toast.success('Phone number saved!')
    } catch {
      toast.error('Failed to save phone number')
    } finally {
      setSavingPhone(false)
    }
  }

  const payViaMpesa = async (payment, amountOverride) => {
    if (!user?.phone) {
      toast.error('Please add your phone number first to use M-Pesa')
      setEditingPhone(true)
      return
    }
    setStkLoading(payment._id)
    try {
      const amount = amountOverride || payment.property?.rentPerMonth || payment.amount
      const { data } = await axios.post('/api/mpesa/stkpush', {
        propertyId: payment.property?._id,
        amount,
      })
      toast.success(data.message, { duration: 6000 })
    } catch (err) {
      toast.error(err.response?.data?.message || 'M-Pesa request failed')
    } finally {
      setStkLoading(null)
    }
  }

  if (loading) return <PageSpinner />

  const activeHome = applications.find(a => a.status === 'approved')
  const pending    = applications.filter(a => a.status === 'pending').length

  const submitMaintenance = async (e) => {
    e.preventDefault()
    if (!activeHome) return
    setSubmittingMaint(true)
    try {
      const { data } = await axios.post('/api/maintenance', {
        propertyId:  activeHome.property?._id,
        title:       newRequest.title,
        description: newRequest.description,
        priority:    newRequest.priority,
        photo:       newRequest.photo,
      })
      setMaintenanceRequests(prev => [data, ...prev])
      setNewRequest({ title: '', description: '', priority: 'medium', photo: '' })
      setShowMaintForm(false)
      toast.success('Maintenance request submitted!')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to submit request')
    } finally {
      setSubmittingMaint(false)
    }
  }

  const deleteMaintRequest = async (id) => {
    try {
      await axios.delete(`/api/maintenance/${id}`)
      setMaintenanceRequests(prev => prev.filter(r => r._id !== id))
      toast.success('Request deleted')
    } catch {
      toast.error('Failed to delete')
    }
  }

  // Where this tenant's rent stands: this month plus anything unpaid from earlier months
  const homeId   = activeHome?.property?._id
  const rent     = activeHome?.property?.rentPerMonth || 0
  const nowKey   = currentMonthKey()
  const homePays = payments.filter(p => (p.property?._id || p.property) === homeId)
  const months = {}
  homePays.forEach(p => {
    const k = monthKeyOf(p.month)
    if (k > nowKey) return // prepaid future months are not owed yet
    if (!months[k]) months[k] = { due: 0, paid: 0 }
    months[k].due = Math.max(months[k].due, p.amount)
    months[k].paid += paidOf(p)
  })
  if (activeHome && !months[nowKey]) months[nowKey] = { due: rent, paid: 0 }
  const thisMonth   = months[nowKey] || { due: rent, paid: 0 }
  const owedNow     = Math.max(0, thisMonth.due - thisMonth.paid)
  const balance     = Object.values(months).reduce((s, m) => s + Math.max(0, m.due - m.paid), 0)
  const arrears     = balance - owedNow
  const pctPaid     = thisMonth.due ? Math.min(100, Math.round((thisMonth.paid / thisMonth.due) * 100)) : 0
  const oldestDue   = homePays
    .filter(p => p.status !== 'paid' && monthKeyOf(p.month) <= nowKey)
    .sort((a, b) => new Date(a.month) - new Date(b.month))[0]
  const balanceTitle = balance === 0
    ? `${currentMonthName()} rent is paid`
    : arrears > 0 ? 'Total balance, including earlier months' : `Left to pay for ${currentMonthName()}`

  const openRepairs = maintenanceRequests.filter(r => r.status !== 'resolved').length
  const TABS = [
    { key: 'home',         label: 'Home',         Icon: Home },
    { key: 'payments',     label: 'Payments',     Icon: Banknote },
    ...(activeHome ? [{ key: 'maintenance', label: 'Repairs', Icon: Wrench, count: openRepairs }] : []),
    { key: 'applications', label: 'Applications', Icon: ClipboardList, count: pending },
  ]

  const copy = (text, what) => {
    navigator.clipboard?.writeText(text).then(() => toast.success(`${what} copied`)).catch(() => {})
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-28 md:pb-12 space-y-6">
      <div>
        <p className="text-muted-foreground">Hi {user?.name?.split(' ')[0]}</p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-tight">
          {activeHome ? activeHome.property?.title : 'Find your next home'}
        </h1>
      </div>

      {/* Tabs (desktop) */}
      <div className="hidden md:flex gap-1 border-b" role="tablist">
        {TABS.map(({ key, label, count }) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors
              ${tab === key ? 'border-[#5A3418] text-[#5A3418] font-semibold' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            {label}
            {count > 0 && (
              <span className="text-xs rounded-full px-1.5 py-0.5 font-bold bg-[#D9A441] text-[#2E1C10]">{count}</span>
            )}
          </button>
        ))}
      </div>

      {/* Tabs (phone) */}
      <nav
        aria-label="Tenant"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t grid pb-[env(safe-area-inset-bottom)]"
        style={{ gridTemplateColumns: `repeat(${TABS.length}, minmax(0, 1fr))` }}
      >
        {TABS.map(({ key, label, Icon, count }) => (
          <button
            key={key}
            onClick={() => { setTab(key); window.scrollTo({ top: 0 }) }}
            aria-current={tab === key ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 h-16 text-[11px] ${tab === key ? 'text-[#5A3418] font-bold' : 'text-muted-foreground font-medium'}`}
          >
            {tab === key && <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[#5A3418]" />}
            <span className="relative">
              <Icon className="h-5 w-5" />
              {count > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D9A441] text-[#2E1C10] text-[10px] font-bold flex items-center justify-center">{count}</span>
              )}
            </span>
            {label}
          </button>
        ))}
      </nav>

      {/* ── Home tab ── */}
      {tab === 'home' && (activeHome ? (
        <motion.div variants={fadeIn} initial="hidden" animate="show" className="space-y-5">
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2">
            {/* Balance */}
            <section className="rounded-2xl bg-[#5A3418] text-[#FBF6EE] p-6 flex flex-col gap-3">
              <p className="text-[#E9D8C0] font-medium">{balanceTitle}</p>
              {paymentsLoading
                ? <div className="h-12 w-48 rounded-lg bg-white/10 animate-pulse" />
                : <p className="font-display text-5xl font-semibold leading-none">{balance === 0 ? <span className="flex items-center gap-3"><CheckCircle2 className="h-10 w-10 text-[#D9A441]" /> Paid</span> : kes(balance)}</p>}
              <div className="h-2 rounded-full bg-[#7A4E2C] overflow-hidden" role="progressbar" aria-valuenow={pctPaid} aria-valuemin={0} aria-valuemax={100} aria-label={`${currentMonthName()} rent paid`}>
                <div className="h-full rounded-full bg-[#D9A441]" style={{ width: `${pctPaid}%` }} />
              </div>
              <p className="text-sm text-[#E9D8C0]">
                {kes(thisMonth.paid)} of {thisMonth.due.toLocaleString()} paid for {currentMonthName()}
                {arrears > 0 && ` · ${kes(arrears)} from earlier months`}
              </p>
              {oldestDue && balance > 0 && (
                <button
                  onClick={() => payViaMpesa(oldestDue, Math.max(0, oldestDue.amount - (oldestDue.amountPaid || 0)))}
                  disabled={stkLoading === oldestDue._id}
                  className="mt-1 self-start inline-flex items-center gap-2 h-11 px-4 rounded-xl bg-[#D9A441] text-[#2E1C10] font-semibold text-sm hover:bg-[#E3B256] disabled:opacity-60 transition-colors"
                >
                  <Smartphone className="h-4 w-4" />
                  {stkLoading === oldestDue._id ? 'Sending prompt…' : 'Send an M-Pesa prompt to my phone'}
                </button>
              )}
            </section>

            {/* How to pay */}
            <section className="rounded-2xl bg-card border p-5 flex flex-col gap-3">
              <h2 className="font-semibold">Pay with M-Pesa Paybill</h2>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { label: 'Business no.', value: mpesaConfig?.paybill },
                  { label: 'Account no.',  value: activeHome.accountNumber },
                ].map(({ label, value }) => (
                  <button
                    key={label}
                    onClick={() => value && copy(value, label)}
                    aria-label={value ? `Copy ${label} ${value}` : label}
                    className="text-left rounded-xl border bg-[#FBF7F1] hover:bg-[#F6EFE4] px-3 py-2.5 transition-colors"
                  >
                    <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{label}</span>
                    <span className="flex items-center justify-between gap-2 font-bold text-lg tracking-wide">
                      {value || '—'} {value && <Copy className="h-4 w-4 text-[#8A6216] shrink-0" />}
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                M-Pesa › Lipa na M-Pesa › Pay Bill. Your payment shows here within a minute and you get an SMS receipt.
              </p>
              <div className="border-t pt-3 mt-auto text-sm">
                {!editingPhone ? (
                  <div className="flex items-center gap-3">
                    <p className="flex-1 text-muted-foreground">
                      {user?.phone
                        ? <>SMS receipts go to <span className="font-semibold text-foreground">{user.phone}</span></>
                        : <span className="font-medium text-[#92400E]">Add your phone number to get SMS receipts</span>}
                    </p>
                    <button onClick={() => { setPhoneInput(user?.phone || ''); setEditingPhone(true) }} className="font-semibold text-[#8A6216] hover:text-[#5A3418] py-1">
                      {user?.phone ? 'Change' : 'Add'}
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <Input value={phoneInput} onChange={e => setPhoneInput(e.target.value)} placeholder="0712 345 678" className="h-10" aria-label="Phone number" />
                    <Button className="h-10 px-4" onClick={savePhone} disabled={savingPhone}>{savingPhone ? '…' : 'Save'}</Button>
                    <Button variant="outline" className="h-10 px-3" onClick={() => setEditingPhone(false)}>Cancel</Button>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="grid gap-4 grid-cols-1 md:grid-cols-5 items-start">
            <section className="md:col-span-3 rounded-2xl bg-card border p-5">
              <div className="flex items-baseline justify-between mb-1">
                <h2 className="font-semibold">Recent payments</h2>
                {homePays.length > 0 && <button onClick={() => setTab('payments')} className="text-sm font-semibold text-[#8A6216] hover:text-[#5A3418]">See all</button>}
              </div>
              {homePays.length === 0 && <p className="text-sm text-muted-foreground py-3">Your payments will show here.</p>}
              {[...homePays].sort((a, b) => new Date(b.month) - new Date(a.month)).slice(0, 3).map(p => (
                <div key={p._id} className="flex items-center justify-between gap-3 py-3 border-b last:border-0">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">{monthName(p.month, { month: 'long', year: 'numeric' })}</p>
                    <p className={`text-xs ${p.status === 'paid' ? 'text-[#2F6B3A] font-semibold' : 'text-muted-foreground'}`}>
                      {p.status === 'paid' ? 'Paid in full' : p.amountPaid > 0 ? `Part paid${p.mpesaRefs?.length ? ` · M-Pesa ${p.mpesaRefs[p.mpesaRefs.length - 1]}` : ''}` : 'Not paid yet'}
                    </p>
                  </div>
                  <span className="font-bold text-sm whitespace-nowrap">{amountText(p)}</span>
                </div>
              ))}
            </section>

            <section className="md:col-span-2 rounded-2xl bg-card border p-5 space-y-3">
              <h2 className="font-semibold">Your home</h2>
              <div className="flex items-center gap-3">
                <span className="h-10 w-10 rounded-xl bg-[#F7EBD3] text-[#8A6216] flex items-center justify-center shrink-0"><KeyRound className="h-5 w-5" /></span>
                <div className="min-w-0 text-sm">
                  <p className="font-semibold">{activeHome.property?.address?.city} · {kes(rent)} a month</p>
                  <p className="text-muted-foreground truncate">Landlord: {activeHome.landlord?.name}</p>
                </div>
              </div>
              {activeHome.landlord?.email && (
                <a href={`mailto:${activeHome.landlord.email}`} className="block text-sm font-semibold text-[#8A6216] hover:text-[#5A3418]">Email {activeHome.landlord?.name?.split(' ')[0]}</a>
              )}
              <button onClick={() => { setTab('maintenance'); setShowMaintForm(true) }} className="flex items-center gap-2 text-sm font-semibold text-[#8A6216] hover:text-[#5A3418]">
                <Wrench className="h-4 w-4" /> Report a repair
              </button>
            </section>
          </div>
        </motion.div>
      ) : (
        applications.length === 0
          ? <EmptyState icon={<Home className="h-10 w-10" />} message="You haven't applied for a home yet" sub="Browse homes and apply. Your applications and their status will show up here." />
          : <div className="space-y-4">
              <p className="text-muted-foreground text-sm">Here is where your applications stand.</p>
              {applications.map(a => <TenantAppCard key={a._id} a={a} onWithdraw={withdraw} />)}
            </div>
      ))}

      {/* ── Applications tab ── */}
      {tab === 'applications' && (
        applications.length === 0
          ? <EmptyState icon={<ClipboardList className="h-10 w-10" />} message="No applications yet" sub="Browse properties and apply for a place to stay" />
          : <div className="space-y-4">
              {applications.map(a => <TenantAppCard key={a._id} a={a} onWithdraw={withdraw} />)}
            </div>
      )}

      {/* ── Payments tab ── */}
      {tab === 'payments' && (
        paymentsLoading
          ? <PageSpinner />
          : payments.length === 0
            ? <EmptyState icon={<Banknote className="h-10 w-10" />} message="No payment records yet" sub="Your landlord will log payment records here once you move in" />
            : <div className="space-y-2">
                {/* Summary strip */}
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <Card>
                    <CardContent className="pt-3 pb-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Total Paid</p>
                      <p className="font-bold text-green-600">
                        KES {payments.reduce((s, p) => s + paidOf(p), 0).toLocaleString()}
                      </p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="pt-3 pb-3 text-center">
                      <p className="text-xs text-muted-foreground mb-1">Outstanding</p>
                      <p className="font-bold text-amber-600">
                        KES {(() => {
                          // Per month: rent expected − amount paid that month
                          const groups = {}
                          const thisMonthKey = new Date().toISOString().slice(0, 7)
                          payments.forEach(p => {
                            const key = new Date(p.month).toISOString().slice(0, 7)
                            if (key > thisMonthKey) return // prepaid future months are not owed yet
                            if (!groups[key]) groups[key] = { rent: p.property?.rentPerMonth || 0, paid: 0 }
                            groups[key].paid += paidOf(p)
                          })
                          return Object.values(groups).reduce((s, g) => s + Math.max(0, g.rent - g.paid), 0).toLocaleString()
                        })()}
                      </p>
                    </CardContent>
                  </Card>
                </div>
                {payments.map(p => (
                  <div key={p._id} className="flex items-center justify-between gap-3 p-3 rounded-lg border hover:bg-muted/30 transition-colors">
                    <div className="min-w-0">
                      <p className="text-sm font-medium">
                        {new Date(p.month).toLocaleString('default', { month: 'long', year: 'numeric' })}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">{p.property?.title}</p>
                      {p.notes && <p className="text-xs italic text-muted-foreground">{p.notes}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className={`font-bold text-sm ${p.status === 'paid' ? 'text-green-600' : 'text-amber-600'}`}>
                          {amountText(p)}
                        </p>
                        <Badge variant={p.status === 'paid' ? 'success' : 'warning'} className="capitalize text-[10px] mt-0.5">
                          {paymentLabel(p)}
                        </Badge>
                      </div>
                      {p.status !== 'paid' && (
                        <Button
                          size="sm"
                          className="bg-[#2F7A3B] hover:bg-[#276832] text-white text-xs h-8 px-2.5 shrink-0"
                          onClick={() => payViaMpesa(p, Math.max(0, p.amount - (p.amountPaid || 0)))}
                          disabled={stkLoading === p._id}
                        >
                          <Smartphone className="h-3 w-3 mr-1" />
                          {stkLoading === p._id ? 'Sending…' : 'Pay M-Pesa'}
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
      )}

      {/* ── Maintenance tab ── */}
      {tab === 'maintenance' && (
        maintenanceLoading
          ? <PageSpinner />
          : (
            <div className="space-y-4">
              {/* Submit button / form toggle */}
              {!showMaintForm ? (
                <Button
                  className="bg-[#5A3418] hover:bg-[#4A2A12] text-white"
                  onClick={() => setShowMaintForm(true)}
                >
                  <Plus className="h-4 w-4 mr-2" /> New Request
                </Button>
              ) : (
                <Card className="border-[#5A3418]/30">
                  <CardHeader className="pb-3 pt-4 px-4">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-base flex items-center gap-2">
                        <Wrench className="h-4 w-4 text-[#5A3418]" /> Report an Issue
                      </CardTitle>
                      <button onClick={() => setShowMaintForm(false)} className="p-1 rounded hover:bg-muted">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="px-4 pb-4">
                    <form onSubmit={submitMaintenance} className="space-y-3">
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Title *</Label>
                        <Input
                          required
                          placeholder="e.g. Leaking pipe in bathroom"
                          value={newRequest.title}
                          onChange={e => setNewRequest(p => ({ ...p, title: e.target.value }))}
                        />
                      </div>
                      <div>
                        <Label className="text-xs text-muted-foreground mb-1 block">Description *</Label>
                        <Textarea
                          required
                          rows={3}
                          placeholder="Describe the issue in detail…"
                          value={newRequest.description}
                          onChange={e => setNewRequest(p => ({ ...p, description: e.target.value }))}
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">Priority</Label>
                          <Select
                            value={newRequest.priority}
                            onChange={e => setNewRequest(p => ({ ...p, priority: e.target.value }))}
                          >
                            <option value="low">Low</option>
                            <option value="medium">Medium</option>
                            <option value="high">High — Urgent</option>
                          </Select>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground mb-1 block">Photo URL (optional)</Label>
                          <Input
                            placeholder="https://..."
                            value={newRequest.photo}
                            onChange={e => setNewRequest(p => ({ ...p, photo: e.target.value }))}
                          />
                        </div>
                      </div>
                      <Button
                        type="submit"
                        className="bg-[#5A3418] hover:bg-[#4A2A12] text-white w-full"
                        disabled={submittingMaint}
                      >
                        {submittingMaint ? 'Submitting…' : 'Submit Request'}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}

              {/* Request list */}
              {maintenanceRequests.length === 0 && !showMaintForm && (
                <EmptyState
                  icon={<Wrench className="h-10 w-10" />}
                  message="No maintenance requests yet"
                  sub="Use the button above to report an issue to your landlord"
                />
              )}

              {maintenanceRequests.map(r => {
                const PRIORITY_STYLE = {
                  low:    'bg-green-100 text-green-700',
                  medium: 'bg-amber-100 text-amber-700',
                  high:   'bg-red-100 text-red-600',
                }
                const STATUS_STYLE = {
                  'open':        'bg-red-100 text-red-600',
                  'in-progress': 'bg-amber-100 text-amber-700',
                  'resolved':    'bg-green-100 text-green-700',
                }
                return (
                  <Card key={r._id} className={r.status === 'resolved' ? 'opacity-70' : ''}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <p className="font-semibold text-sm">{r.title}</p>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${PRIORITY_STYLE[r.priority]}`}>
                              {r.priority}
                            </span>
                            <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full capitalize ${STATUS_STYLE[r.status]}`}>
                              {r.status}
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">
                            {new Date(r.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </p>
                          <p className="text-sm text-foreground/80">{r.description}</p>
                          {r.photo && (
                            <img src={r.photo} alt="issue" className="mt-2 rounded-lg w-full max-h-40 object-cover border" />
                          )}
                          {r.landlordNote && (
                            <div className="mt-2 bg-[#5A3418]/5 border border-[#5A3418]/20 rounded-lg px-3 py-2">
                              <p className="text-xs text-[#5A3418]">
                                <span className="font-semibold">Landlord:</span> {r.landlordNote}
                              </p>
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => deleteMaintRequest(r._id)}
                          className="shrink-0 p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-destructive transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )
      )}
    </div>
  )
}

// Timeline card for a single application

const STEPS = [
  { key: 'applied',   label: 'Applied',      Icon: ClipboardList },
  { key: 'review',    label: 'Under Review',  Icon: Clock },
  { key: 'decision',  label: 'Decision',      Icon: CheckCircle2 },
]

function TenantAppCard({ a, onWithdraw }) {
  const stepIndex = a.status === 'pending' ? 1 : 2

  const stepColor = (idx) => {
    if (idx < stepIndex) return 'bg-[#5A3418] text-white border-[#5A3418]'
    if (idx === stepIndex) {
      if (a.status === 'approved') return 'bg-green-600 text-white border-green-600'
      if (a.status === 'rejected') return 'bg-red-500 text-white border-red-500'
      return 'bg-[#5A3418] text-white border-[#5A3418]'
    }
    return 'bg-muted text-muted-foreground border-border'
  }

  const lineColor = (idx) => idx < stepIndex ? 'bg-[#5A3418]' : 'bg-border'

  const img = a.property?.images?.[0]

  return (
    <Card className={`overflow-hidden ${a.status === 'approved' ? 'border-green-200' : a.status === 'rejected' ? 'border-red-200' : ''}`}>
      <CardContent className="pt-0 pb-0">
        {/* Property thumbnail + info row */}
        <div className="flex gap-0">
          <div className="shrink-0 w-20 h-20 relative overflow-hidden rounded-l-lg">
            {img
              ? <img src={img} alt={a.property?.title} className="w-full h-full object-cover" />
              : <div className="w-full h-full bg-[#EFE4D4] flex items-center justify-center">
                  <Building2 className="h-5 w-5 text-[#6B5B4E]" />
                </div>
            }
          </div>
          <div className="flex-1 min-w-0 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-sm leading-tight line-clamp-1">{a.property?.title}</p>
                <p className="text-xs text-muted-foreground">{a.property?.address?.city} · KES {a.property?.rentPerMonth?.toLocaleString()}/mo</p>
                <p className="text-xs text-muted-foreground">Landlord: {a.landlord?.name}</p>
              </div>
              <p className="text-xs text-muted-foreground shrink-0 mt-0.5">{new Date(a.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</p>
            </div>
          </div>
        </div>

        {/* Timeline */}
        <div className="px-4 py-3 border-t">
          <div className="flex items-center">
            {STEPS.map(({ key, label, Icon }, idx) => {
              const isDecision = key === 'decision'
              const DecisionIcon = a.status === 'rejected' ? XCircle : CheckCircle2
              return (
                <div key={key} className="flex items-center flex-1 min-w-0">
                  <div className="flex flex-col items-center shrink-0">
                    <div className={`h-7 w-7 rounded-full border-2 flex items-center justify-center transition-colors ${stepColor(idx)}`}>
                      {isDecision
                        ? <DecisionIcon className="h-3.5 w-3.5" />
                        : <Icon className="h-3.5 w-3.5" />
                      }
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1 text-center leading-tight max-w-[52px]">
                      {isDecision && a.status !== 'pending'
                        ? <span className={`font-semibold ${a.status === 'approved' ? 'text-green-600' : 'text-red-500'} capitalize`}>{a.status}</span>
                        : label
                      }
                    </p>
                  </div>
                  {idx < STEPS.length - 1 && (
                    <div className={`flex-1 h-0.5 mx-1 mb-3 transition-colors ${lineColor(idx)}`} />
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Landlord reply */}
        {a.landlordMessage && (
          <div className="mx-4 mb-3 bg-[#5A3418]/5 border border-[#5A3418]/20 rounded-lg p-3">
            <p className="text-xs font-medium text-[#5A3418] mb-1 flex items-center gap-1">
              <MessageSquare className="h-3 w-3" /> Landlord replied
            </p>
            <p className="text-sm">"{a.landlordMessage}"</p>
          </div>
        )}

        {/* Withdraw */}
        {a.status === 'pending' && (
          <div className="px-4 pb-3">
            <Button
              size="sm" variant="outline"
              className="text-destructive border-destructive hover:bg-destructive hover:text-white"
              onClick={() => onWithdraw(a._id)}
            >
              <Trash2 className="h-3.5 w-3.5 mr-1" /> Withdraw
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

export default DashboardPage
