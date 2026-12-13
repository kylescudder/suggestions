import { Link } from '@tanstack/react-router'
import { Sparkles } from 'lucide-react'

export function NotFoundPage() {
  return (
    <div className='relative min-h-screen overflow-hidden bg-linear-to-br from-purple-900 via-blue-900 to-indigo-900 px-4 py-8 text-white sm:px-8'>
      <div className='pointer-events-none absolute inset-0 overflow-hidden'>
        <div className='sparkle sparkle-1'></div>
        <div className='sparkle sparkle-3'></div>
        <div className='sparkle sparkle-5'></div>
      </div>
      <header className='relative z-10 mx-auto flex max-w-2xl items-center'>
        <Link to='/' className='flex items-center gap-2 text-xl font-bold'>
          <Sparkles aria-hidden='true' className='h-5 w-5' />
          Magical Ideas
        </Link>
      </header>
      <main className='relative z-10 mx-auto mt-12 max-w-2xl sm:mt-24'>
        <div className='magical-glow rounded-3xl border border-white/20 bg-white/10 p-8 text-center shadow-2xl backdrop-blur-md'>
          <h1 className='mb-4 text-4xl font-bold'>This page doesn't exist</h1>
          <p className='mb-8 text-lg text-purple-200'>
            The address may be mistyped, or the page may have moved.
          </p>
          <Link
            to='/'
            className='inline-block rounded-lg border border-white/30 bg-white/20 px-5 py-3 font-medium backdrop-blur-xs transition-all duration-300 hover:bg-white/30'
          >
            Back to Suggestions
          </Link>
        </div>
      </main>
    </div>
  )
}
