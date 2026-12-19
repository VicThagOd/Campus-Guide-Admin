import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import {
  RefreshIcon,
  CheckmarkCircle02Icon,
  Cancel01Icon,
  Delete02Icon,
  Search01Icon,
  Book01Icon,
  InformationCircleIcon,
  Mail01Icon,
} from 'hugeicons-react'

const PRIMARY = '#2F4EA2'
const INK = '#111827'
const MUTED = '#6B7280'
const BORDER = '#BFC3C6'

interface QuestionReport {
  id: string
  user_id: string | null
  user_email: string | null
  question_id: string
  subject_slug: string | null
  subject_name: string | null
  year: number | null
  question_text: string | null
  reason: string
  status: string
  created_at: string
}

interface TammyAbuseReport {
  id: string
  user_id: string | null
  user_name: string | null
  user_email: string | null
  violation_category: string
  message_snippet: string
  strike_count: number
  status: 'open' | 'reviewed' | 'suspended' | string
  created_at: string
}

interface UtmeAdminMetrics {
  currently_on_jamb: number
  subscribed_this_month: number
  subscribed_last_month: number
  jamb_codes_usable: number
  jamb_codes_used: number
}

type ActiveTab = 'questions' | 'abuse' | 'bulk_email'
type EmailAudience = 'all_users' | 'all_contacts' | 'opt_in' | 'active_jamb'

function statusBadgeClass(status: string): string {
  switch (status) {
    case 'pending':
    case 'open':
      return 'bg-amber-50 text-amber-800 border-amber-200'
    case 'resolved':
    case 'reviewed':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200'
    case 'suspended':
      return 'bg-red-50 text-red-700 border-red-200'
    case 'dismissed':
      return 'bg-slate-100 text-slate-600 border-slate-200'
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200'
  }
}

export default function UtmeReportsSection() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('questions')
  const [questionReports, setQuestionReports] = useState<QuestionReport[]>([])
  const [abuseReports, setAbuseReports] = useState<TammyAbuseReport[]>([])
  const [metrics, setMetrics] = useState<UtmeAdminMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [questionStatusFilter, setQuestionStatusFilter] = useState<string>('all')
  const [questionSubjectFilter, setQuestionSubjectFilter] = useState<string>('all')
  const [abuseStatusFilter, setAbuseStatusFilter] = useState<string>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [emailAudience, setEmailAudience] = useState<EmailAudience>('all_users')
  const [emailSubject, setEmailSubject] = useState('')
  const [emailMessage, setEmailMessage] = useState('')
  const [testEmail, setTestEmail] = useState('')
  const [adminMasterKey, setAdminMasterKey] = useState(() => sessionStorage.getItem('cg_admin_key') || '')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [emailFeedback, setEmailFeedback] = useState<{
    type: 'success' | 'error'
    text: string
    details?: string[]
  } | null>(null)
  const [audienceCounts, setAudienceCounts] = useState<Record<EmailAudience, number | null>>({
    all_users: null,
    all_contacts: null,
    opt_in: null,
    active_jamb: null,
  })
  const [selectedMetric, setSelectedMetric] = useState<
    | 'currently_on_jamb'
    | 'subscribed_this_month'
    | 'subscribed_last_month'
    | 'jamb_codes_usable'
    | 'pending_questions'
    | 'resolved_questions'
    | 'open_abuse'
    | 'suspended_abuse'
  >('currently_on_jamb')

  const fetchAll = async () => {
    setLoading(true)
    setError(null)
    try {
      const [qRes, aRes, mRes] = await Promise.all([
        supabase
          .from('jamb_question_reports')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase
          .from('tammy_abuse_reports')
          .select('*')
          .order('created_at', { ascending: false }),
        supabase.rpc('get_utme_admin_metrics'),
      ])

      const errors: string[] = []
      if (qRes.error) errors.push(`Question reports: ${qRes.error.message}`)
      else setQuestionReports((qRes.data as QuestionReport[]) || [])

      if (aRes.error) errors.push(`Tammy abuse: ${aRes.error.message}`)
      else setAbuseReports((aRes.data as TammyAbuseReport[]) || [])

      if (!mRes.error && mRes.data) {
        setMetrics(mRes.data as UtmeAdminMetrics)
      }

      if (errors.length > 0) {
        setError(errors.join(' | '))
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to load UTME reports')
    } finally {
      setLoading(false)
    }
  }

  const [countsLoaded, setCountsLoaded] = useState(false)

  const fetchAudienceCounts = async () => {
    try {
      const nowIso = new Date().toISOString()
      const [allUsersRes, optInRes, newsletterRes, activeJambRes] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }).not('email', 'is', null),
        supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .eq('email_opt_in', true)
          .not('email', 'is', null),
        supabase.from('newsletter_subscribers').select('id', { count: 'exact', head: true }),
        supabase
          .from('user_access')
          .select('user_id', { count: 'exact', head: true })
          .eq('cbt_access', true)
          .or(`cbt_expires_at.is.null,cbt_expires_at.gt.${nowIso}`),
      ])
      const allUsers = allUsersRes.count ?? null
      const newsletter = newsletterRes.count ?? 0
      setAudienceCounts({
        all_users: allUsers,
        all_contacts: allUsers !== null ? allUsers + newsletter : null,
        opt_in: optInRes.count ?? null,
        active_jamb: activeJambRes.count ?? metrics?.currently_on_jamb ?? null,
      })
    } catch {
      // Non-blocking count preview
    } finally {
      setCountsLoaded(true)
    }
  }

  useEffect(() => {
    void fetchAll()
  }, [])

  useEffect(() => {
    if (activeTab === 'bulk_email') {
      void fetchAudienceCounts()
    }
  }, [activeTab, metrics])

  const handleSendBulkEmail = async (isTest: boolean) => {
    setEmailFeedback(null)
    const subject = emailSubject.trim()
    const message = emailMessage.trim()
    if (!subject || !message) {
      setEmailFeedback({ type: 'error', text: 'Enter both a subject and a message.' })
      return
    }
    if (isTest && !testEmail.trim()) {
      setEmailFeedback({ type: 'error', text: 'Enter a test email address first.' })
      return
    }

    if (!isTest) {
      const countLabel =
        audienceCounts[emailAudience] !== null ? ` (~${audienceCounts[emailAudience]!.toLocaleString()} recipients)` : ''
      if (!window.confirm(`Send this email to the selected audience${countLabel}?`)) {
        return
      }
    }

    setSendingEmail(true)
    try {
      const { data: sessionData } = await supabase.auth.getSession()
      const serviceRoleKey = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY as string | undefined
      const bearerToken = sessionData?.session?.access_token || serviceRoleKey || ''
      const headers: Record<string, string> = {}
      if (bearerToken) {
        headers.Authorization = `Bearer ${bearerToken}`
      }
      const keyToSend = adminMasterKey.trim() || sessionStorage.getItem('cg_admin_key') || ''
      if (keyToSend) {
        headers['x-admin-key'] = keyToSend
        sessionStorage.setItem('cg_admin_key', keyToSend)
      }

      const { data, error: fnErr } = await supabase.functions.invoke('send-bulk-email', {
        headers,
        body: {
          subject,
          message,
          audience: isTest ? 'test' : emailAudience,
          testEmail: isTest ? testEmail.trim() : undefined,
        },
      })

      if (fnErr) {
        let serverMsg = fnErr.message || 'Failed to invoke email service.'
        const ctx = (fnErr as { context?: Response }).context
        if (ctx && typeof ctx.json === 'function') {
          try {
            const parsed = await ctx.json()
            if (parsed?.error) serverMsg = String(parsed.error)
          } catch {
            // Keep default message
          }
        }
        setEmailFeedback({ type: 'error', text: serverMsg })
        return
      }

      const sent = Number(data?.sent ?? 0)
      const failed = Number(data?.failed ?? 0)
      const total = Number(data?.total ?? 0)
      const excluded = Number(data?.excluded ?? 0)
      const details = Array.isArray(data?.errors) ? (data.errors as string[]) : undefined

      if (total === 0) {
        setEmailFeedback({ type: 'error', text: 'No valid recipient emails found for this audience.' })
        return
      }

      const excludedNote = excluded > 0 ? ` · ${excluded.toLocaleString()} temp/unverified skipped` : ''
      setEmailFeedback({
        type: failed > 0 && sent === 0 ? 'error' : 'success',
        text: isTest
          ? `Test email ${sent > 0 ? 'sent' : 'failed'} (${sent}/${total}).`
          : `Sent ${sent.toLocaleString()} of ${total.toLocaleString()} emails${failed > 0 ? ` (${failed} failed)` : ''}${excludedNote}.`,
        details: details && details.length > 0 ? details : undefined,
      })

      if (!isTest && sent > 0 && failed === 0) {
        setEmailSubject('')
        setEmailMessage('')
      }
    } catch (err: unknown) {
      setEmailFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unexpected error while sending emails.',
      })
    } finally {
      setSendingEmail(false)
    }
  }

  const subjectOptions = useMemo(() => {
    const set = new Set<string>()
    for (const r of questionReports) {
      const label = r.subject_name || r.subject_slug
      if (label) set.add(label)
    }
    return Array.from(set).sort()
  }, [questionReports])

  const filteredQuestionReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return questionReports.filter((r) => {
      if (questionStatusFilter !== 'all' && r.status !== questionStatusFilter) return false
      const subj = r.subject_name || r.subject_slug || ''
      if (questionSubjectFilter !== 'all' && subj !== questionSubjectFilter) return false
      if (!q) return true
      return (
        r.question_id.toLowerCase().includes(q) ||
        (r.question_text || '').toLowerCase().includes(q) ||
        r.reason.toLowerCase().includes(q) ||
        (r.user_email || '').toLowerCase().includes(q) ||
        subj.toLowerCase().includes(q) ||
        String(r.year || '').includes(q)
      )
    })
  }, [questionReports, questionStatusFilter, questionSubjectFilter, searchQuery])

  const filteredAbuseReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return abuseReports.filter((r) => {
      if (abuseStatusFilter !== 'all' && r.status !== abuseStatusFilter) return false
      if (!q) return true
      return (
        (r.user_name || '').toLowerCase().includes(q) ||
        (r.user_email || '').toLowerCase().includes(q) ||
        (r.user_id || '').toLowerCase().includes(q) ||
        r.message_snippet.toLowerCase().includes(q) ||
        r.violation_category.toLowerCase().includes(q)
      )
    })
  }, [abuseReports, abuseStatusFilter, searchQuery])

  const updateQuestionStatus = async (id: string, status: 'pending' | 'resolved' | 'dismissed') => {
    setBusyId(id)
    const { error: err } = await supabase
      .from('jamb_question_reports')
      .update({ status })
      .eq('id', id)

    if (!err) {
      setQuestionReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
    } else {
      setError(err.message)
    }
    setBusyId(null)
  }

  const deleteQuestionReport = async (id: string) => {
    if (!window.confirm('Delete this question report permanently?')) return
    setBusyId(id)
    const { error: err } = await supabase.from('jamb_question_reports').delete().eq('id', id)
    if (!err) {
      setQuestionReports((prev) => prev.filter((r) => r.id !== id))
    } else {
      setError(err.message)
    }
    setBusyId(null)
  }

  const updateAbuseStatus = async (id: string, status: 'open' | 'reviewed' | 'suspended') => {
    setBusyId(id)
    const { error: err } = await supabase
      .from('tammy_abuse_reports')
      .update({ status })
      .eq('id', id)

    if (!err) {
      setAbuseReports((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)))
    } else {
      setError(err.message)
    }
    setBusyId(null)
  }

  const deleteAbuseReport = async (id: string) => {
    if (!window.confirm('Delete this Tammy abuse report permanently?')) return
    setBusyId(id)
    const { error: err } = await supabase.from('tammy_abuse_reports').delete().eq('id', id)
    if (!err) {
      setAbuseReports((prev) => prev.filter((r) => r.id !== id))
    } else {
      setError(err.message)
    }
    setBusyId(null)
  }

  const handleCopy = (value: string) => {
    void navigator.clipboard.writeText(value)
    setCopiedId(value)
    setTimeout(() => setCopiedId(null), 1500)
  }

  const pendingQCount = questionReports.filter((r) => r.status === 'pending').length
  const resolvedQCount = questionReports.filter((r) => r.status === 'resolved').length
  const openAbuseCount = abuseReports.filter((r) => r.status === 'open').length
  const suspendedAbuseCount = abuseReports.filter(
    (r) => r.status === 'suspended' || r.strike_count >= 3
  ).length

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight" style={{ color: INK }}>
            UTME Operations & Reports
          </h2>
        </div>
        <button
          onClick={() => void fetchAll()}
          className="inline-flex items-center gap-2 rounded-lg border bg-white px-3.5 py-2 text-sm font-medium transition-colors hover:bg-slate-50 cursor-pointer"
          style={{ borderColor: BORDER, color: INK }}
        >
          <RefreshIcon size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {/* Single Metric Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border bg-white px-5 py-4" style={{ borderColor: BORDER }}>
        <div className="flex items-center gap-3">
          <label htmlFor="utme-metric-select" className="text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
            Metric
          </label>
          <select
            id="utme-metric-select"
            value={selectedMetric}
            onChange={(e) => setSelectedMetric(e.target.value as typeof selectedMetric)}
            className="rounded-lg border bg-white px-3 py-1.5 text-sm font-semibold focus:outline-none"
            style={{ borderColor: BORDER, color: INK }}
          >
            <option value="currently_on_jamb">Currently on JAMB</option>
            <option value="subscribed_this_month">Subscribed This Month</option>
            <option value="subscribed_last_month">Subscribed Last Month</option>
            <option value="jamb_codes_usable">JAMB Codes Available</option>
            <option value="pending_questions">Pending Question Reports</option>
            <option value="resolved_questions">Resolved Question Reports</option>
            <option value="open_abuse">Open Tammy Abuse Cases</option>
            <option value="suspended_abuse">High-Strike / Suspended</option>
          </select>
        </div>
        <span className="text-2xl font-bold tabular-nums" style={{ color: PRIMARY }}>
          {(() => {
            switch (selectedMetric) {
              case 'currently_on_jamb':
                return metrics ? metrics.currently_on_jamb.toLocaleString() : '-'
              case 'subscribed_this_month':
                return metrics ? metrics.subscribed_this_month.toLocaleString() : '-'
              case 'subscribed_last_month':
                return metrics ? metrics.subscribed_last_month.toLocaleString() : '-'
              case 'jamb_codes_usable':
                return metrics ? metrics.jamb_codes_usable.toLocaleString() : '-'
              case 'pending_questions':
                return pendingQCount.toLocaleString()
              case 'resolved_questions':
                return resolvedQCount.toLocaleString()
              case 'open_abuse':
                return openAbuseCount.toLocaleString()
              case 'suspended_abuse':
                return suspendedAbuseCount.toLocaleString()
            }
          })()}
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Tabs & Search Bar */}
      <div className="flex flex-col gap-3 rounded-xl border bg-white p-3 sm:flex-row sm:items-center sm:justify-between" style={{ borderColor: BORDER }}>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('questions')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: activeTab === 'questions' ? PRIMARY : '#F3F4F6',
              color: activeTab === 'questions' ? '#FFFFFF' : INK,
            }}
          >
            <Book01Icon size={15} />
            Question Reports ({questionReports.length})
          </button>
          <button
            onClick={() => setActiveTab('abuse')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: activeTab === 'abuse' ? PRIMARY : '#F3F4F6',
              color: activeTab === 'abuse' ? '#FFFFFF' : INK,
            }}
          >
            <InformationCircleIcon size={15} />
            Tammy AI Abuse ({abuseReports.length})
          </button>
          <button
            onClick={() => setActiveTab('bulk_email')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer"
            style={{
              backgroundColor: activeTab === 'bulk_email' ? PRIMARY : '#F3F4F6',
              color: activeTab === 'bulk_email' ? '#FFFFFF' : INK,
            }}
          >
            <Mail01Icon size={15} />
            Bulk Email
          </button>
        </div>

        {activeTab !== 'bulk_email' && (
          <div className="relative flex-1 sm:max-w-xs">
            <Search01Icon
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'questions'
                  ? 'Search question ID, subject, issue...'
                  : 'Search email, student, message...'
              }
              className="w-full rounded-lg border py-1.5 pl-9 pr-3 text-xs sm:text-sm focus:outline-none focus:border-[#2F4EA2]"
              style={{ borderColor: BORDER, color: INK }}
            />
          </div>
        )}
      </div>

      {/* Tab 1: Question Reports */}
      {activeTab === 'questions' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'pending', 'resolved', 'dismissed'].map((st) => (
              <button
                key={st}
                onClick={() => setQuestionStatusFilter(st)}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer"
                style={{
                  borderColor: questionStatusFilter === st ? PRIMARY : BORDER,
                  backgroundColor: questionStatusFilter === st ? '#EEF2FC' : '#FFFFFF',
                  color: questionStatusFilter === st ? PRIMARY : MUTED,
                }}
              >
                {st}
              </button>
            ))}

            {subjectOptions.length > 0 && (
              <select
                value={questionSubjectFilter}
                onChange={(e) => setQuestionSubjectFilter(e.target.value)}
                className="ml-auto rounded-lg border bg-white px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[#2F4EA2]"
                style={{ borderColor: BORDER, color: INK }}
              >
                <option value="all">All Subjects</option>
                {subjectOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>

          {filteredQuestionReports.length === 0 ? (
            <div className="rounded-xl border bg-white p-8 text-center text-sm" style={{ borderColor: BORDER, color: MUTED }}>
              {loading ? 'Loading question reports...' : 'No question reports match the current filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuestionReports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border bg-white p-4 space-y-3"
                  style={{ borderColor: BORDER }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                      <span className="rounded-md bg-[#EEF2FC] px-2 py-0.5 text-xs font-semibold" style={{ color: PRIMARY }}>
                        {r.subject_name || r.subject_slug || 'UTME'} {r.year ? `(${r.year})` : ''}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopy(r.question_id)}
                        className="rounded-md border px-2 py-0.5 text-xs font-mono hover:bg-slate-50 cursor-pointer"
                        style={{ borderColor: BORDER, color: MUTED }}
                        title="Click to copy Question ID"
                      >
                        ID: {r.question_id.slice(0, 12)}... {copiedId === r.question_id ? '(Copied)' : ''}
                      </button>
                    </div>
                    <span className="text-xs tabular-nums" style={{ color: MUTED }}>
                      {format(new Date(r.created_at), 'dd MMM yyyy, HH:mm')}
                    </span>
                  </div>

                  {r.question_text && (
                    <div className="rounded-lg bg-[#F7F8FA] p-3 text-xs sm:text-sm leading-relaxed" style={{ color: INK }}>
                      {r.question_text}
                    </div>
                  )}

                  <div className="text-xs sm:text-sm">
                    <span className="font-semibold" style={{ color: INK }}>Reported Issue: </span>
                    <span style={{ color: INK }}>{r.reason}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-gray-100">
                    <span className="text-xs" style={{ color: MUTED }}>
                      Reporter: {r.user_email || r.user_id || 'Anonymous'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status !== 'resolved' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateQuestionStatus(r.id, 'resolved')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                        >
                          <CheckmarkCircle02Icon size={13} />
                          Resolve
                        </button>
                      )}
                      {r.status !== 'dismissed' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateQuestionStatus(r.id, 'dismissed')}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          style={{ borderColor: BORDER, color: MUTED }}
                        >
                          <Cancel01Icon size={13} />
                          Dismiss
                        </button>
                      )}
                      {r.status !== 'pending' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateQuestionStatus(r.id, 'pending')}
                          className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          style={{ borderColor: BORDER, color: INK }}
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void deleteQuestionReport(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                      >
                        <Delete02Icon size={13} />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Tammy AI Abuse Reports */}
      {activeTab === 'abuse' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {['all', 'open', 'reviewed', 'suspended'].map((st) => (
              <button
                key={st}
                onClick={() => setAbuseStatusFilter(st)}
                className="rounded-lg border px-3 py-1.5 text-xs font-semibold capitalize transition-colors cursor-pointer"
                style={{
                  borderColor: abuseStatusFilter === st ? PRIMARY : BORDER,
                  backgroundColor: abuseStatusFilter === st ? '#EEF2FC' : '#FFFFFF',
                  color: abuseStatusFilter === st ? PRIMARY : MUTED,
                }}
              >
                {st}
              </button>
            ))}
          </div>

          {filteredAbuseReports.length === 0 ? (
            <div className="rounded-xl border bg-white p-8 text-center text-sm" style={{ borderColor: BORDER, color: MUTED }}>
              {loading ? 'Loading Tammy abuse reports...' : 'No Tammy abuse reports match the current filter.'}
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAbuseReports.map((r) => (
                <div
                  key={r.id}
                  className="rounded-xl border bg-white p-4 space-y-3"
                  style={{ borderColor: BORDER }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`rounded-md border px-2 py-0.5 text-xs font-semibold capitalize ${statusBadgeClass(r.status)}`}>
                        {r.status}
                      </span>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums ${
                          r.strike_count >= 5
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        Strikes: {r.strike_count}
                      </span>
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {r.violation_category.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <span className="text-xs tabular-nums" style={{ color: MUTED }}>
                      {format(new Date(r.created_at), 'dd MMM yyyy, HH:mm')}
                    </span>
                  </div>

                  <div className="rounded-lg border border-red-100 bg-red-50/50 p-3 text-xs sm:text-sm" style={{ color: INK }}>
                    {r.message_snippet}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-gray-100">
                    <div className="text-xs" style={{ color: MUTED }}>
                      <span className="font-semibold" style={{ color: INK }}>
                        {r.user_name || 'Student'}
                      </span>{' '}
                      ({r.user_email || r.user_id || 'Unknown ID'})
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {r.status !== 'reviewed' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateAbuseStatus(r.id, 'reviewed')}
                          className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                        >
                          <CheckmarkCircle02Icon size={13} />
                          Mark Reviewed
                        </button>
                      )}
                      {r.status !== 'suspended' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateAbuseStatus(r.id, 'suspended')}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 cursor-pointer disabled:opacity-50"
                        >
                          <Cancel01Icon size={13} />
                          Mark Suspended
                        </button>
                      )}
                      {r.status !== 'open' && (
                        <button
                          type="button"
                          disabled={busyId === r.id}
                          onClick={() => void updateAbuseStatus(r.id, 'open')}
                          className="rounded-lg border px-2.5 py-1 text-xs font-semibold hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                          style={{ borderColor: BORDER, color: INK }}
                        >
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyId === r.id}
                        onClick={() => void deleteAbuseReport(r.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                      >
                        <Delete02Icon size={13} />
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {/* Tab 3: Bulk Email */}
      {activeTab === 'bulk_email' && (
        <div className="rounded-xl border bg-white p-5 space-y-5" style={{ borderColor: BORDER }}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
            <h3 className="text-base font-bold tracking-tight" style={{ color: INK }}>
              Send Bulk Email
            </h3>
            <span className="rounded-md bg-[#EEF2FC] px-2.5 py-1 text-xs font-semibold tabular-nums" style={{ color: PRIMARY }}>
              {audienceCounts[emailAudience] !== null
                ? `${audienceCounts[emailAudience]!.toLocaleString()} recipients`
                : countsLoaded
                  ? 'Count unavailable'
                  : 'Loading count...'}
            </span>
          </div>

          {emailFeedback && (
            <div
              className={`rounded-lg border px-4 py-3 text-xs sm:text-sm ${
                emailFeedback.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <p className="font-semibold">{emailFeedback.text}</p>
              {emailFeedback.details && (
                <ul className="mt-1.5 list-disc pl-4 text-xs opacity-90">
                  {emailFeedback.details.map((d, idx) => (
                    <li key={idx}>{d}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="bulk-email-admin-key" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                Admin Master Key
              </label>
              <input
                id="bulk-email-admin-key"
                type="password"
                value={adminMasterKey}
                onChange={(e) => {
                  setAdminMasterKey(e.target.value)
                  if (e.target.value.trim()) {
                    sessionStorage.setItem('cg_admin_key', e.target.value.trim())
                  } else {
                    sessionStorage.removeItem('cg_admin_key')
                  }
                }}
                placeholder="Required to authorize sending"
                className="w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#2F4EA2]"
                style={{ borderColor: BORDER, color: INK }}
              />
            </div>

            <div>
              <label htmlFor="bulk-email-audience" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                Recipients
              </label>
              <select
                id="bulk-email-audience"
                value={emailAudience}
                onChange={(e) => setEmailAudience(e.target.value as EmailAudience)}
                className="w-full rounded-lg border bg-white px-3 py-2 text-sm font-medium focus:outline-none focus:border-[#2F4EA2]"
                style={{ borderColor: BORDER, color: INK }}
              >
                <option value="all_users">
                  All Registered Users {audienceCounts.all_users !== null ? `(${audienceCounts.all_users.toLocaleString()})` : ''}
                </option>
                <option value="all_contacts">
                  All Users + Newsletter Subscribers {audienceCounts.all_contacts !== null ? `(${audienceCounts.all_contacts.toLocaleString()})` : ''}
                </option>
                <option value="opt_in">
                  Opted-In Users Only {audienceCounts.opt_in !== null ? `(${audienceCounts.opt_in.toLocaleString()})` : ''}
                </option>
                <option value="active_jamb">
                  Active JAMB Subscribers {audienceCounts.active_jamb !== null ? `(${audienceCounts.active_jamb.toLocaleString()})` : ''}
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="bulk-email-subject" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                Subject
              </label>
              <input
                id="bulk-email-subject"
                type="text"
                value={emailSubject}
                onChange={(e) => setEmailSubject(e.target.value)}
                placeholder="e.g. JAMB 2026 Mock Update"
                className="w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:border-[#2F4EA2]"
                style={{ borderColor: BORDER, color: INK }}
              />
            </div>

            <div>
              <label htmlFor="bulk-email-message" className="mb-1.5 block text-xs font-semibold uppercase tracking-wider" style={{ color: MUTED }}>
                Message
              </label>
              <textarea
                id="bulk-email-message"
                rows={7}
                value={emailMessage}
                onChange={(e) => setEmailMessage(e.target.value)}
                placeholder="Write your message to students..."
                className="w-full rounded-lg border bg-white px-3 py-2 text-sm leading-relaxed focus:outline-none focus:border-[#2F4EA2]"
                style={{ borderColor: BORDER, color: INK }}
              />
            </div>

            <div className="flex flex-col gap-3 border-t border-gray-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmail}
                  onChange={(e) => setTestEmail(e.target.value)}
                  placeholder="Test email address"
                  className="w-52 rounded-lg border bg-white px-3 py-1.5 text-xs focus:outline-none focus:border-[#2F4EA2]"
                  style={{ borderColor: BORDER, color: INK }}
                />
                <button
                  type="button"
                  disabled={sendingEmail}
                  onClick={() => void handleSendBulkEmail(true)}
                  className="rounded-lg border bg-white px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-slate-50 cursor-pointer disabled:opacity-50"
                  style={{ borderColor: BORDER, color: INK }}
                >
                  Send Test
                </button>
              </div>

              <button
                type="button"
                disabled={sendingEmail}
                onClick={() => void handleSendBulkEmail(false)}
                className="inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2 text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: PRIMARY }}
              >
                <Mail01Icon size={16} />
                {sendingEmail ? 'Sending...' : 'Send Bulk Email'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
