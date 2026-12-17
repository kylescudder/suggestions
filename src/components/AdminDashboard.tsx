import { useState } from 'react'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import { TRPCClientError } from '@trpc/client'
import { useTRPC } from '@/lib/trpc'
import type { STATUSES } from '@/server/trpc'
import { toast } from 'sonner'
import { Hourglass, Eye, CheckCircle2, XCircle, Sparkles } from 'lucide-react'

export function AdminDashboard() {
  type Status = (typeof STATUSES)[number]
  const [selectedStatus, setSelectedStatus] = useState<Status | ''>('')
  const trpc = useTRPC()
  const queryClient = useQueryClient()
  const list = useQuery(
    trpc.suggestions.list.queryOptions(
      { status: selectedStatus || undefined },
      // Keep the current list on screen while another filter loads.
      { placeholderData: keepPreviousData }
    )
  )
  const statsQuery = useQuery(trpc.suggestions.stats.queryOptions())
  const updateStatus = useMutation(
    trpc.suggestions.updateStatus.mutationOptions()
  )
  const suggestions = list.data
  const stats = statsQuery.data
  const loadError = list.error ?? statsQuery.error

  const handleStatusChange = async (
    suggestionId: number,
    newStatus: Status
  ) => {
    try {
      await updateStatus.mutateAsync({ id: suggestionId, status: newStatus })
      await queryClient.invalidateQueries({
        queryKey: trpc.suggestions.pathKey()
      })
      toast.success('Status updated successfully!')
    } catch (error) {
      if (
        error instanceof TRPCClientError &&
        error.data?.code === 'NOT_FOUND'
      ) {
        // Removed since this list loaded: say so and drop it from the list.
        toast.error('This idea no longer exists.')
        await queryClient.invalidateQueries({
          queryKey: trpc.suggestions.pathKey()
        })
        return
      }
      toast.error('Failed to update status')
      console.error(error)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'implemented':
        return 'bg-green-500/20 text-green-300 border-green-500/30'
      case 'reviewed':
        return 'bg-blue-500/20 text-blue-300 border-blue-500/30'
      case 'rejected':
        return 'bg-red-500/20 text-red-300 border-red-500/30'
      default:
        return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'implemented':
        return <CheckCircle2 className='h-4 w-4' />
      case 'reviewed':
        return <Eye className='h-4 w-4' />
      case 'rejected':
        return <XCircle className='h-4 w-4' />
      default:
        return <Hourglass className='h-4 w-4' />
    }
  }

  if (loadError) {
    return (
      <p className='py-20 text-center text-xl text-white'>
        {loadError instanceof TRPCClientError &&
        loadError.data?.code === 'FORBIDDEN'
          ? "Your account doesn't have admin access."
          : 'Failed to load suggestions.'}
      </p>
    )
  }

  if (suggestions === undefined || stats === undefined) {
    return (
      <div className='flex items-center justify-center py-20'>
        <div className='h-12 w-12 animate-spin rounded-full border-b-2 border-white'></div>
      </div>
    )
  }

  const filters: {
    status: Status | ''
    label: string
    Icon?: typeof Hourglass
    count: { value: number; className: string }
    ring: string
  }[] = [
    {
      status: '',
      label: 'All Ideas',
      count: { value: stats.all, className: 'text-white' },
      ring: 'ring-purple-400'
    },
    {
      status: 'pending',
      label: 'Pending',
      Icon: Hourglass,
      count: { value: stats.pending, className: 'text-yellow-300' },
      ring: 'ring-yellow-400'
    },
    {
      status: 'reviewed',
      label: 'Reviewed',
      Icon: Eye,
      count: { value: stats.reviewed, className: 'text-blue-300' },
      ring: 'ring-blue-400'
    },
    {
      status: 'implemented',
      label: 'Implemented',
      Icon: CheckCircle2,
      count: { value: stats.implemented, className: 'text-green-300' },
      ring: 'ring-green-400'
    },
    {
      status: 'rejected',
      label: 'Rejected',
      Icon: XCircle,
      count: { value: stats.rejected, className: 'text-red-300' },
      ring: 'ring-red-400'
    }
  ]

  return (
    <div className='mx-auto max-w-6xl'>
      <div className='mb-8 text-center'>
        <h1 className='mb-4 flex items-center justify-center gap-2 text-4xl font-bold text-white'>
          <Sparkles className='h-7 w-7' />
          Admin Dashboard
          <Sparkles className='h-7 w-7' />
        </h1>
        <p className='text-lg text-purple-200'>
          Manage the magical ideas from your community
        </p>
      </div>

      {/* Status filters */}
      <div className='mb-8 grid grid-cols-2 gap-4 md:grid-cols-5'>
        {filters.map(({ status, label, Icon, count, ring }) => (
          <button
            key={status || 'all'}
            type='button'
            aria-pressed={selectedStatus === status}
            onClick={() => setSelectedStatus(status)}
            className={`cursor-pointer rounded-xl border border-white/20 bg-white/10 p-4 text-center backdrop-blur-md transition-all duration-300 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-hidden ${selectedStatus === status ? `ring-2 ${ring}` : ''}`}
          >
            <span className={`block text-2xl font-bold ${count.className}`}>
              {count.value}
            </span>
            <span className='flex items-center justify-center gap-1 text-sm text-purple-200'>
              {Icon && <Icon className='h-4 w-4' />} {label}
            </span>
          </button>
        ))}
      </div>

      {/* Filter Info */}
      <div className='mb-6'>
        <p className='text-center text-purple-200'>
          {selectedStatus
            ? `Showing ${selectedStatus} suggestions`
            : 'Showing all suggestions'}
          ({suggestions.length} total)
        </p>
      </div>

      {/* Suggestions List */}
      {suggestions.length === 0 ? (
        <div className='py-12 text-center'>
          <Sparkles className='mx-auto mb-4 h-16 w-16 text-white/80' />
          <p className='text-xl text-white'>No magical ideas yet!</p>
          <p className='text-purple-200'>
            Encourage your community to share their sparks.
          </p>
        </div>
      ) : (
        <div className='space-y-4'>
          {suggestions.map((suggestion) => (
            <div
              key={suggestion.id}
              className='magical-glow rounded-xl border border-white/20 bg-white/10 p-6 backdrop-blur-md'
            >
              <div className='mb-4 flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'>
                <div className='min-w-0 flex-1'>
                  <h3 className='mb-2 flex items-start gap-2 text-xl font-semibold text-white'>
                    <Sparkles className='mt-1 h-5 w-5 shrink-0' />
                    <span className='min-w-0 wrap-anywhere'>
                      {suggestion.title}
                    </span>
                  </h3>
                  <div className='mb-3 flex flex-wrap items-center gap-3'>
                    <span
                      className={`flex items-center gap-1 rounded-full border px-3 py-1 text-sm font-medium ${getStatusColor(suggestion.status)}`}
                    >
                      {getStatusIcon(suggestion.status)} {suggestion.status}
                    </span>
                    <span className='text-sm text-purple-200'>
                      {new Date(suggestion.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  {(suggestion.authorName || suggestion.authorEmail) && (
                    <p className='mb-3 text-sm wrap-anywhere text-purple-200'>
                      By: {suggestion.authorName || 'Anonymous'}
                      {suggestion.authorEmail && ` (${suggestion.authorEmail})`}
                    </p>
                  )}
                </div>
                <div className='w-full min-w-0 sm:w-auto sm:shrink-0'>
                  <select
                    aria-label={`Status for ${suggestion.title}`}
                    value={suggestion.status}
                    onChange={(e) =>
                      handleStatusChange(
                        suggestion.id,
                        e.target.value as Status
                      )
                    }
                    className='w-full max-w-full rounded-lg border border-white/30 bg-white/20 px-3 py-2 text-white backdrop-blur-xs focus:ring-2 focus:ring-purple-400 focus:outline-hidden sm:w-auto'
                  >
                    <option value='pending' className='bg-gray-800'>
                      Pending
                    </option>
                    <option value='reviewed' className='bg-gray-800'>
                      Reviewed
                    </option>
                    <option value='implemented' className='bg-gray-800'>
                      Implemented
                    </option>
                    <option value='rejected' className='bg-gray-800'>
                      Rejected
                    </option>
                  </select>
                </div>
              </div>
              <p className='leading-relaxed wrap-anywhere text-purple-100'>
                {suggestion.description}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
