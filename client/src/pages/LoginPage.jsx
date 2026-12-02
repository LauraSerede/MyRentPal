import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Button } from '../components/ui/Button'
import { Input, Label } from '../components/ui/Input'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '../components/ui/Card'
import { Spinner } from '../components/ui/Spinner'
import toast from 'react-hot-toast'
import { Building2 } from 'lucide-react'
import { DEMO_ENABLED, DEMO_LOGINS } from '../lib/demo'

function LoginPage() {
  const { login, loading } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ email: '', password: '' })

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value })

  const signIn = async (email, password) => {
    try {
      await login(email, password)
      toast.success('Welcome back!')
      navigate('/dashboard')
    } catch (err) {
      toast.error(err.response?.data?.message || 'Login failed')
    }
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    signIn(form.email, form.password)
  }

  return (
    <div className="flex items-center justify-center min-h-[calc(100vh-4rem)] px-4 py-8">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader className="text-center">
          <Building2 className="h-10 w-10 text-[#5A3418] mx-auto mb-2" />
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>Login to your MyRentPal account</CardDescription>
        </CardHeader>
        <CardContent>
          {DEMO_ENABLED && (
            <div className="mb-6 rounded-lg border border-[#5A3418]/20 bg-[#5A3418]/5 p-4">
              <p className="text-sm font-medium">Just looking around?</p>
              <p className="text-xs text-muted-foreground mt-0.5 mb-3">
                Try a demo account. Demo data resets every night.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {DEMO_LOGINS.map((demo) => (
                  <Button
                    key={demo.role}
                    type="button"
                    variant="outline"
                    disabled={loading}
                    onClick={() => signIn(demo.email, demo.password)}
                  >
                    {demo.label} demo
                  </Button>
                ))}
              </div>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" placeholder="you@example.com" value={form.email} onChange={handleChange} required />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password">Password</Label>
              <Input id="password" name="password" type="password" placeholder="••••••••" value={form.password} onChange={handleChange} required />
            </div>
            <Button type="submit" className="w-full bg-[#5A3418] hover:bg-[#5A3418]/90" disabled={loading}>
              {loading ? <Spinner className="mr-2" /> : null}
              {loading ? 'Logging in...' : 'Login'}
            </Button>
          </form>
          <p className="text-center text-sm text-muted-foreground mt-4">
            Don't have an account?{' '}
            <Link to="/register" className="text-[#5A3418] hover:underline font-medium">Register</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

export default LoginPage
