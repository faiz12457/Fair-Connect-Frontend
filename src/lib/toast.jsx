import { toast as toastify } from "react-toastify"
import CustomToast from "@/components/shared/CustomToast"

// Compatibility adapter: keeps the original `toast(string | { title, description, tone, duration, action })` API.
const TYPE = {
  success: "success",
  danger: "error",
  warning: "warning",
  info: "info",
  ai: "default",
  default: "default",
}

export function toast(input) {
  const t = typeof input === "string" ? { title: input } : input || {}
  const tone = TYPE[t.tone] ? t.tone : "default"
  return toastify(
    ({ closeToast }) => (
      <CustomToast {...t} tone={tone} closeToast={closeToast} />
    ),
    {
      type: TYPE[tone],
      autoClose: t.duration || 5000,
      icon: false,
      closeButton: false,
      className: `fc-toast fc-toast--${tone}`,
      progressClassName: "fc-toast__progress",
    },
  )
}

export const dismiss = (id) => toastify.dismiss(id)
