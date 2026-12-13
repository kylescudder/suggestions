import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { authQueryKeys } from '@better-auth-ui/core'
import { useSession } from '@better-auth-ui/react'
import { useEffect, useState } from 'react'
import { authClient } from '@/lib/auth-client'
import { ChangePassword } from '@/components/auth/settings/security/change-password'
import { UserProfile } from '@/components/auth/settings/account/user-profile'
import { Passkeys } from '@/components/auth/passkey/passkeys'
import { clearPendingSignIn } from '@/lib/pending-sign-in'
import { BetterAuthUIProvider } from '@/components/BetterAuthUIProvider'

export function ProfilePage() {
  return (
    <div className='min-h-screen bg-linear-to-br from-purple-900 via-blue-900 to-indigo-900 px-4 py-8 text-white sm:px-8'>
      <main className='mx-auto w-full max-w-3xl'>
        <Link to='/' className='text-purple-100 underline underline-offset-4'>
          Back to Suggestions
        </Link>
        <h1 className='mt-6 mb-8 text-3xl font-bold'>Your profile</h1>
        <BetterAuthUIProvider redirectTo='/profile'>
          <BetterAuthProfile />
        </BetterAuthUIProvider>
      </main>
    </div>
  )
}

function BetterAuthProfile() {
  // Better Auth UI's session query, not the client's nanostore: sign-in awaits
  // this query before navigating here, while the nanostore can still hold the
  // signed-out value from a "Sign in again" round trip and bounce to sign-in.
  const {
    data: session,
    isPending,
    error: sessionError,
    failureReason,
    refetch
  } = useSession(authClient)
  // A check that failed (or is failing and being retried, such as when rate
  // limited) says nothing about whether the member is signed in, so it must
  // neither wait silently nor send them to the sign-in page.
  const checkFailed = !session && !!(sessionError ?? failureReason)
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [signingOut, setSigningOut] = useState(false)
  useEffect(() => {
    if (session) clearPendingSignIn()
    else if (!isPending && !checkFailed)
      void navigate({
        href: '/auth/sign-in?redirectTo=%2Fprofile',
        replace: true
      })
  }, [checkFailed, isPending, navigate, session])
  // A query with no data that is waiting to retry ignores refetch() until its
  // backoff ends, so cancel the waiting retry and check again now.
  async function checkAgain() {
    await queryClient.cancelQueries({ queryKey: authQueryKeys.session })
    await refetch()
  }
  if (checkFailed)
    return (
      <div role='alert' className='text-purple-100'>
        <p>We couldn't check your sign-in. Please try again in a moment.</p>
        <button
          type='button'
          onClick={() => void checkAgain()}
          className='mt-4 rounded-lg border border-white/30 px-5 py-3 text-white hover:bg-white/10'
        >
          Try again
        </button>
      </div>
    )
  if (!session)
    return (
      <p role='status' className='text-purple-100'>
        Checking sign-in…
      </p>
    )
  async function signOut() {
    setSigningOut(true)
    setError('')
    try {
      const result = await authClient.signOut()
      if (result.error) {
        setError('Unable to sign out. Please try again.')
        return
      }
      queryClient.clear()
      await navigate({ to: '/' })
    } catch {
      setError('Unable to sign out. Please try again.')
    } finally {
      setSigningOut(false)
    }
  }
  return (
    <>
      <UserProfile key={session.user.id} />
      <div className='mt-8'>
        <ChangePassword />
      </div>
      <Passkeys className='mt-8' />
      <p className='mt-4 text-sm text-purple-100'>
        Email codes remain available for recovery.
      </p>
      {error && (
        <p role='alert' className='mt-6 text-red-100'>
          {error}
        </p>
      )}
      <button
        type='button'
        disabled={signingOut}
        onClick={() => void signOut()}
        className='mt-8 rounded-lg border border-white/30 px-5 py-3 text-white hover:bg-white/10 disabled:opacity-60'
      >
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </>
  )
}
