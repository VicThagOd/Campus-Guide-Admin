import { useEffect, useState } from "react"
import { supabase } from "../lib/supabase"
import {
  ArrowLeft01Icon,
  Calendar03Icon,
  GraduationScrollIcon,
  House01Icon,
  Logout01Icon,
  Mail01Icon,
  Notification03Icon,
  QuestionIcon,
  UserGroupIcon,
  Wallet01Icon,
  Key01Icon,
  LaptopCheckIcon,
} from "hugeicons-react"
import UpdatesSection from "../components/UpdatesSection"
import ImportantDatesSection from "../components/ImportantDatesSection"
import AccommodationsSection from "../components/AccommodationsSection"
import EventsSection from "../components/EventsSection"
import AskQuestionsSection from "../components/AskQuestionsSection"
import EmailListSection from "../components/EmailListSection"
import FreshersHubSection from "../components/FreshersHubSection"
import FinancialLedgerSection from "../components/FinancialLedgerSection"
import PushNotificationsSection from "../components/PushNotificationsSection"
import PostUtmeCodesSection from "../components/PostUtmeCodesSection"
import UtmeReportsSection from "../components/UtmeReportsSection"

const PRIMARY = "#2F4EA2"
const INK = "#111827"
const MUTED = "#6B7280"
const BORDER = "#BFC3C6"
const SECTION_BG = "#F7F8FA"

type SectionId =
  | "utme"
  | "codes"
  | "notifications"
  | "updates"
  | "dates"
  | "accommodations"
  | "events"
  | "questions"
  | "emails"
  | "freshers"
  | "ledger"

const VALID_SECTIONS = new Set<SectionId>([
  "utme",
  "codes",
  "notifications",
  "updates",
  "dates",
  "accommodations",
  "events",
  "questions",
  "emails",
  "freshers",
  "ledger",
])

function getSectionFromUrl(): SectionId | null {
  const param = new URLSearchParams(window.location.search).get("section")
  return param && VALID_SECTIONS.has(param as SectionId) ? (param as SectionId) : null
}

const sectionMeta: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: "notifications", label: "Push Notifications", icon: <Notification03Icon size={26} color={PRIMARY} /> },
  { id: "updates", label: "Updates", icon: <Notification03Icon size={26} color={PRIMARY} /> },
  { id: "dates", label: "Important Dates", icon: <Calendar03Icon size={26} color={PRIMARY} /> },
  { id: "accommodations", label: "Accommodations", icon: <House01Icon size={26} color={PRIMARY} /> },
  { id: "events", label: "Events", icon: <UserGroupIcon size={26} color={PRIMARY} /> },
  { id: "questions", label: "Ask Campus Guide", icon: <QuestionIcon size={26} color={PRIMARY} /> },
  { id: "emails", label: "Email List", icon: <Mail01Icon size={26} color={PRIMARY} /> },
  { id: "freshers", label: "Freshers Hub", icon: <GraduationScrollIcon size={26} color={PRIMARY} /> },
  { id: "utme", label: "UTME Reports & Ops", icon: <LaptopCheckIcon size={26} color={PRIMARY} /> },
  { id: "codes", label: "Access Codes", icon: <Key01Icon size={26} color={PRIMARY} /> },
  { id: "ledger", label: "Financial Ledger", icon: <Wallet01Icon size={26} color={PRIMARY} /> },
]

interface SiteStats {
  totalUsers: number | null
  active24h: number | null
  active7d: number | null
  activeJamb: number | null
}

export default function DashboardPage() {
  const [activeSection, setActiveSection] = useState<SectionId | null>(() => getSectionFromUrl())

  useEffect(() => {
    const onPopState = () => {
      setActiveSection(getSectionFromUrl())
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [])

  const openSection = (id: SectionId) => {
    const url = new URL(window.location.href)
    url.searchParams.set("section", id)
    window.history.pushState({ section: id }, "", url.toString())
    setActiveSection(id)
  }

  const backToDashboard = () => {
    if (window.history.state?.section) {
      window.history.back()
      return
    }
    const url = new URL(window.location.href)
    url.searchParams.delete("section")
    window.history.replaceState(null, "", url.toString())
    setActiveSection(null)
  }
  const [stats, setStats] = useState<SiteStats>({
    totalUsers: null,
    active24h: null,
    active7d: null,
    activeJamb: null,
  })

  useEffect(() => {
    let active = true
    const loadStats = async () => {
      const now = Date.now()
      const iso24h = new Date(now - 24 * 60 * 60 * 1000).toISOString()
      const iso7d = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString()

      const [totalRes, d1Res, d7Res, utmeRes] = await Promise.all([
        supabase.from("profiles").select("*", { count: "exact", head: true }),
        supabase.from("profiles").select("*", { count: "exact", head: true }).gte("last_login_at", iso24h),
        supabase.from("profiles").select("*", { count: "exact", head: true }).gte("last_login_at", iso7d),
        supabase.rpc("get_utme_admin_metrics"),
      ])

      if (!active) return
      setStats({
        totalUsers: totalRes.count ?? null,
        active24h: d1Res.count ?? null,
        active7d: d7Res.count ?? null,
        activeJamb: utmeRes.data?.currently_on_jamb ?? null,
      })
    }
    void loadStats()
    return () => {
      active = false
    }
  }, [])

  const handleLogout = async () => {
    localStorage.removeItem("cg_admin_auth")
    sessionStorage.removeItem("cg_admin_key")
    await (supabase.auth as any).signOut()
    window.location.reload()
  }

  if (activeSection) {
    return (
      <div className="min-h-screen" style={{ backgroundColor: SECTION_BG }}>
        <div className="mx-auto max-w-5xl px-4 py-8">
          <div className="mb-6 flex items-center justify-between">
            <button
              onClick={backToDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-4 py-1.5 text-sm font-semibold transition-colors duration-150 hover:border-[#2F4EA2] hover:bg-[#F7F8FA] cursor-pointer"
              style={{ borderColor: BORDER, color: PRIMARY }}
            >
              <ArrowLeft01Icon size={14} />
              Back to Dashboard
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-opacity duration-150 hover:opacity-70 cursor-pointer"
              style={{ color: MUTED }}
            >
              <Logout01Icon size={16} />
              Log Out
            </button>
          </div>

          {activeSection === "utme" && <UtmeReportsSection />}
          {activeSection === "codes" && <PostUtmeCodesSection />}
          {activeSection === "notifications" && <PushNotificationsSection />}
          {activeSection === "updates" && <UpdatesSection />}
          {activeSection === "dates" && <ImportantDatesSection />}
          {activeSection === "accommodations" && <AccommodationsSection />}
          {activeSection === "events" && <EventsSection />}
          {activeSection === "questions" && <AskQuestionsSection />}
          {activeSection === "emails" && <EmailListSection />}
          {activeSection === "freshers" && <FreshersHubSection />}
          {activeSection === "ledger" && <FinancialLedgerSection />}
        </div>
      </div>
    )
  }

  const formatStat = (v: number | null) => (v === null ? "--" : v.toLocaleString())

  return (
    <div className="min-h-screen" style={{ backgroundColor: SECTION_BG }}>
      <div className="mx-auto max-w-5xl px-4 py-8">
        <header className="mb-8 flex items-center justify-between">
          <h1 className="text-xl font-bold tracking-tight" style={{ color: INK }}>
            Campus Guide Admin
          </h1>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 rounded-lg border bg-white px-3.5 py-1.5 text-sm font-medium transition-colors duration-150 hover:border-[#2F4EA2] cursor-pointer"
            style={{ borderColor: BORDER, color: MUTED }}
          >
            <Logout01Icon size={16} />
            Log Out
          </button>
        </header>

        {/* Site Analytics */}
        <section className="mb-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border bg-white p-5" style={{ borderColor: BORDER }}>
            <p className="text-xs font-semibold" style={{ color: MUTED }}>Total Users</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: INK }}>
              {formatStat(stats.totalUsers)}
            </p>
          </div>
          <div className="rounded-xl border bg-white p-5" style={{ borderColor: BORDER }}>
            <p className="text-xs font-semibold" style={{ color: MUTED }}>Active Today (24h)</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: PRIMARY }}>
              {formatStat(stats.active24h)}
            </p>
          </div>
          <div className="rounded-xl border bg-white p-5" style={{ borderColor: BORDER }}>
            <p className="text-xs font-semibold" style={{ color: MUTED }}>Active This Week (7d)</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: INK }}>
              {formatStat(stats.active7d)}
            </p>
          </div>
          <div className="rounded-xl border bg-white p-5" style={{ borderColor: BORDER }}>
            <p className="text-xs font-semibold" style={{ color: MUTED }}>Active JAMB Plans</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums" style={{ color: "#15803D" }}>
              {formatStat(stats.activeJamb)}
            </p>
          </div>
        </section>

        <div className="grid grid-cols-2 gap-4 lg:grid-cols-3">
          {sectionMeta.map((section) => (
            <button
              key={section.id}
              onClick={() => openSection(section.id)}
              className="flex flex-col items-start gap-3 rounded-xl border bg-white p-6 text-left transition-colors duration-150 hover:border-[#2F4EA2] cursor-pointer"
              style={{ borderColor: BORDER }}
            >
              {section.icon}
              <span className="text-base font-semibold tracking-tight" style={{ color: INK }}>
                {section.label}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
