import {
  Bell,
  CircleCheck,
  CircleX,
  Info,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react"

const ICONS = {
  success: CircleCheck,
  danger: CircleX,
  warning: TriangleAlert,
  info: Info,
  ai: Sparkles,
  default: Bell,
}

export default function CustomToast({
  title,
  description,
  tone = "default",
  action,
  closeToast,
}) {
  const Icon = ICONS[tone] || ICONS.default
  return (
    <div className="flex w-full items-start gap-3">
      <span className="fc-toast__icon mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg">
        <Icon className="size-[16px]" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-ink-900">{title}</div>
        {description && (
          <div className="mt-0.5 text-[13px] leading-snug text-ink-600">
            {description}
          </div>
        )}
        {action && (
          <button
            type="button"
            className="mt-2 text-[13px] font-semibold text-brand-600 hover:text-brand-700"
            onClick={() => {
              action.onClick?.()
              closeToast?.()
            }}
          >
            {action.label}
          </button>
        )}
      </div>
      <button
        type="button"
        aria-label="Dismiss notification"
        onClick={() => closeToast?.()}
        className="-mr-1 rounded-md p-1 text-ink-400 hover:bg-ink-300/20 hover:text-ink-700"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
