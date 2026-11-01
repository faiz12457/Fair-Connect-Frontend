import { useEffect, useState } from "react"
import { useStore, useSession, currentFair, stallFor } from "@/store/store"
import { chartTheme } from "@/lib/theme"

/** Shared recruiter context. Interactions are always scoped to the signed-in company. */
export function useRecruiter() {
  const s = useStore()
  const { user, company } = useSession()
  const fair = currentFair(s)
  const stall = company ? stallFor(s, fair.id, company.id) : null
  const jobs = company ? s.jobs.filter((j) => j.companyId === company.id) : []
  const interactions = company
    ? s.interactions.filter(
        (i) => i.companyId === company.id && i.fairId === fair.id,
      )
    : []
  return { s, user, company, fair, stall, jobs, interactions }
}

/** Re-renders periodically so relative times ("2 min ago") stay fresh. */
export function useTick(ms = 30000) {
  const [, set] = useState(0)
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms)
    return () => clearInterval(t)
  }, [ms])
}

export const CGPA_BANDS = [
  ["< 2.5", 0, 2.5],
  ["2.5–2.99", 2.5, 3],
  ["3.0–3.49", 3, 3.5],
  ["3.5+", 3.5, 5],
]

// Static light-theme chart values kept for compatibility; chart pages use useChartTheme() instead.
const LIGHT_CHART = chartTheme("light")
export const CHART = LIGHT_CHART.CHART
export const axisProps = LIGHT_CHART.axisProps
export const tooltipProps = LIGHT_CHART.tooltipProps
export { useChartTheme } from "@/lib/theme"
