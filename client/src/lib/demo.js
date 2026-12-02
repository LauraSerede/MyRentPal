// One-click demo logins for the public portfolio deployment.
// Shown only when VITE_DEMO=true. Keep in sync with server/services/demo.js.
export const DEMO_ENABLED = import.meta.env.VITE_DEMO === 'true'

const DEMO_PASSWORD = 'demo-rentpal-2026'

export const DEMO_LOGINS = [
  { role: 'landlord', label: 'Landlord', email: 'landlord@demo.myrentpal.app', password: DEMO_PASSWORD },
  { role: 'tenant', label: 'Tenant', email: 'tenant@demo.myrentpal.app', password: DEMO_PASSWORD },
]
