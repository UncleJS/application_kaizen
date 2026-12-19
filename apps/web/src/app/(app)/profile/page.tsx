import { useState, useEffect, FormEvent } from 'react'
import { useAuth } from '@/lib/auth-context'
import { api } from '@/lib/api'
import { PageHeader } from '@/components/shared/page-header'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { roleLabel } from '@/lib/roles'

export default function ProfilePage() {
  const auth = useAuth()
  const user = auth.status === 'authenticated' ? auth.user : null

  const [firstName, setFirstName] = useState(user?.firstName ?? '')
  const [lastName,  setLastName]  = useState(user?.lastName  ?? '')
  const [nameError, setNameError] = useState<string | null>(null)
  const [namePending, setNamePending] = useState(false)
  const [nameSuccess, setNameSuccess] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword,     setNewPassword]     = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [pwError,   setPwError]   = useState<string | null>(null)
  const [pwPending, setPwPending] = useState(false)
  const [pwSuccess, setPwSuccess] = useState(false)

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName)
      setLastName(user.lastName)
    }
  }, [user])

  async function handleNameSubmit(e: FormEvent) {
    e.preventDefault()
    setNameError(null)
    setNameSuccess(false)
    setNamePending(true)
    try {
      if (!user) throw new Error('Not authenticated')
      await api.users.update(user.sub, { firstName, lastName })
      // Refresh the auth context so the sidebar updates
      await auth.refetch?.()
      setNameSuccess(true)
    } catch (err: unknown) {
      setNameError(err instanceof Error ? err.message : 'Failed to save')
    } finally {
      setNamePending(false)
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault()
    setPwError(null)
    setPwSuccess(false)
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match')
      return
    }
    if (newPassword.length < 8) {
      setPwError('Password must be at least 8 characters')
      return
    }
    setPwPending(true)
    try {
      if (!user) throw new Error('Not authenticated')
      await api.users.changePassword(user.sub, currentPassword, newPassword)
      setPwSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err: unknown) {
      setPwError(err instanceof Error ? err.message : 'Failed to change password')
    } finally {
      setPwPending(false)
    }
  }

  if (!user) return null

  return (
    <div className="space-y-6 max-w-lg">
      <PageHeader
        title="Profile"
        description="Manage your account details"
      />

      {/* Name */}
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Personal Information</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleNameSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="firstName">First Name</Label>
                <Input id="firstName" required value={firstName} onChange={e => setFirstName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lastName">Last Name</Label>
                <Input id="lastName" required value={lastName} onChange={e => setLastName(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-email">Email</Label>
              <Input id="profile-email" value={user.email} disabled className="opacity-60" />
              <p className="text-xs text-foreground">Email cannot be changed here. Contact your admin.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-role">Role</Label>
              <Input id="profile-role" value={roleLabel(String(user.roleCode ?? ""))} disabled className="opacity-60" />
            </div>

            {nameError   && <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{nameError}</p>}
            {nameSuccess && <p className="text-sm text-green-700 dark:text-green-400 bg-green-500/10 rounded px-3 py-2">Profile updated.</p>}

            <Button type="submit" disabled={namePending}>
              {namePending ? 'Saving…' : 'Save Changes'}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Password */}
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Change Password</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="currentPassword">Current Password</Label>
              <Input id="currentPassword" type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="newPassword">New Password</Label>
              <Input id="newPassword" type="password" required minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword">Confirm New Password</Label>
              <Input id="confirmPassword" type="password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
            </div>

            {pwError   && <p className="text-sm text-destructive bg-destructive/10 rounded px-3 py-2">{pwError}</p>}
            {pwSuccess && <p className="text-sm text-green-700 dark:text-green-400 bg-green-500/10 rounded px-3 py-2">Password changed.</p>}

            <Button type="submit" disabled={pwPending}>
              {pwPending ? 'Changing…' : 'Change Password'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
