import { useEffect, useMemo } from "react"
import { useFormik } from "formik"
import { Minus, Plus } from "lucide-react"
import { Modal, Button, Field, Input, Select, Callout } from "@/components/ui"
import { actions, toast } from "@/store/store"
import { addStallsSchema } from "@/lib/schemas"
import { fieldError } from "@/lib/form"
import { cx } from "@/lib/format"
import {
  STALL_LIMITS,
  MAX_ZONES,
  NEW_ZONE,
  nextStallNumbers,
  nextZoneId,
  normalizeZoneLabel,
  stallRange,
  zoneTitle,
  zonesFor,
} from "@/lib/stalls"

const PREVIEW_MAX = 12
const PREVIEW_HEAD = 10

export default function AddStallSlotsModal({ open, onClose, fair, stalls, onAdded }) {
  const zones = zonesFor(fair)
  const current = stalls.length
  const remaining = Math.max(0, STALL_LIMITS.max - current)
  const zoneFull = zones.length >= MAX_ZONES
  const newZoneId = nextZoneId(zones)
  const perZone = useMemo(() => {
    const m = {}
    stalls.forEach((st) => (m[st.zone] = (m[st.zone] || 0) + 1))
    return m
  }, [stalls])

  const initialValues = {
    count: Math.min(4, remaining) || "",
    zone: zones[zones.length - 1]?.id || "",
    newZoneLabel: "",
  }

  const formik = useFormik({
    initialValues,
    validationSchema: addStallsSchema({ current, zones }),
    validateOnMount: true,
    onSubmit: (v, helpers) => {
      const res = actions.addStallSlots(fair.id, {
        count: Number(v.count),
        zone: v.zone,
        newZoneLabel: v.newZoneLabel,
      })
      if (!res?.ok) {
        if (res?.code === "quantity") helpers.setFieldError("count", res.message)
        else if (res?.code === "zone")
          helpers.setFieldError(v.zone === NEW_ZONE ? "newZoneLabel" : "zone", res.message)
        else toast({ title: "Couldn\u2019t add stall slots", description: res?.message, tone: "danger" })
        return
      }
      const n = res.numbers.length
      toast({
        title: `${n} stall slot${n === 1 ? "" : "s"} added`,
        description: `${stallRange(res.numbers)} ${n === 1 ? "is" : "are"} ready in ${zoneTitle(res.zone)}.`,
        tone: "success",
      })
      onAdded?.(res)
      onClose()
    },
  })

  // Fresh form every time the modal opens; focus the quantity (after Modal's own autofocus).
  useEffect(() => {
    if (!open) return
    formik.resetForm({ values: initialValues })
    const t = setTimeout(() => document.getElementById("add-count")?.select(), 90)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const v = formik.values
  const countError = fieldError(formik, "count")
  const labelError = fieldError(formik, "newZoneLabel")
  const zoneError = fieldError(formik, "zone")
  const countValid = !formik.errors.count && v.count !== ""
  const count = countValid ? Number(v.count) : 0
  const numbers = countValid ? nextStallNumbers(stalls, count) : []
  const isNew = v.zone === NEW_ZONE
  const label = normalizeZoneLabel(v.newZoneLabel)
  const targetTitle = isNew
    ? newZoneId && label
      ? zoneTitle({ id: newZoneId, label })
      : `Zone ${newZoneId || "?"} (new)`
    : zoneTitle(zones.find((z) => z.id === v.zone))
  const step = (delta) => {
    const base = Number(v.count) || 0
    const next = Math.min(Math.max(base + delta, 1), Math.max(remaining, 1))
    formik.setFieldTouched("count", true, false)
    formik.setFieldValue("count", next)
  }

  const head = numbers.length > PREVIEW_MAX ? numbers.slice(0, PREVIEW_HEAD) : numbers
  const tail = numbers.length > PREVIEW_MAX ? numbers.slice(PREVIEW_HEAD) : []

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add stall slots"
      description="New stalls are numbered after the current highest stall."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="add-stall-slots"
            icon={Plus}
            disabled={!formik.isValid || remaining === 0}
            loading={formik.isSubmitting}
          >
            {countValid ? `Add ${count} slot${count === 1 ? "" : "s"}` : "Add slots"}
          </Button>
        </>
      }
    >
      <form id="add-stall-slots" onSubmit={formik.handleSubmit} noValidate className="space-y-5">
        <Field
          label="Number of stalls to add"
          required
          htmlFor="add-count"
          error={countError}
          hint={
            remaining > 0
              ? `You can add up to ${remaining} more (limit ${STALL_LIMITS.max} per fair).`
              : `This fair has reached the ${STALL_LIMITS.max}-stall limit.`
          }
        >
          <div className="flex items-center gap-2">
            <StepButton icon={Minus} label="Fewer stalls" onClick={() => step(-1)} disabled={!remaining || Number(v.count) <= 1} />
            <div className="w-24">
            <Input
              id="add-count"
              name="count"
              type="number"
              inputMode="numeric"
              min={1}
              max={remaining}
              step={1}
              value={v.count}
              onChange={(e) => {
                formik.setFieldTouched("count", true, false)
                formik.setFieldValue("count", e.target.value === "" ? "" : Number(e.target.value))
              }}
              onBlur={formik.handleBlur}
              aria-invalid={Boolean(countError)}
              aria-describedby={countError ? "add-count-error" : undefined}
              className="text-center font-semibold tabular"
              disabled={!remaining}
            />
            </div>
            <StepButton icon={Plus} label="More stalls" onClick={() => step(1)} disabled={!remaining || Number(v.count) >= remaining} />
          </div>
        </Field>

        <Field label="Zone" required htmlFor="add-zone" error={zoneError}>
          <Select
            id="add-zone"
            name="zone"
            value={v.zone}
            onChange={(e) => {
              formik.setFieldValue("zone", e.target.value)
              if (e.target.value !== NEW_ZONE) formik.setFieldTouched("newZoneLabel", false, false)
            }}
            aria-invalid={Boolean(zoneError)}
          >
            {zones.map((z) => (
              <option key={z.id} value={z.id}>
                {zoneTitle(z)} — {perZone[z.id] || 0} stall{perZone[z.id] === 1 ? "" : "s"}
              </option>
            ))}
            <option value={NEW_ZONE} disabled={zoneFull}>
              {zoneFull ? `+ New zone\u2026 (maximum ${MAX_ZONES} zones)` : "+ New zone\u2026"}
            </option>
          </Select>
        </Field>

        {isNew && (
          <div className="rounded-xl bg-surface-muted p-4 ring-1 ring-line ring-inset">
            <Field
              label="New zone name"
              required
              htmlFor="add-zone-label"
              error={labelError}
              hint={label ? `Will be created as \u201c${zoneTitle({ id: newZoneId, label })}\u201d` : `Becomes Zone ${newZoneId}, for example \u201cAnnex\u201d or \u201cFood court\u201d.`}
            >
              <Input
                id="add-zone-label"
                name="newZoneLabel"
                value={v.newZoneLabel}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                maxLength={40}
                placeholder="Annex"
                autoComplete="off"
                aria-invalid={Boolean(labelError)}
                aria-describedby={labelError ? "add-zone-label-error" : undefined}
              />
            </Field>
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          <Tile label="Current stalls" value={current} />
          <Tile label="Adding" value={countValid ? `+${count}` : "\u2014"} tone="brand" />
          <Tile label="Updated total" value={countValid ? current + count : "\u2014"} strong />
        </div>

        <div aria-live="polite">
          {countValid ? (
            <>
              <div className="mb-2 text-[13px] text-ink-600">
                <span className="font-semibold text-ink-900">New stall numbers</span> → {targetTitle}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {head.map((n) => (
                  <NumberChip key={n} n={n} />
                ))}
                {tail.length > 0 && (
                  <span className="px-1 text-[13px] font-semibold text-ink-400 tabular">
                    … {tail[0]}–{tail[tail.length - 1]}
                  </span>
                )}
              </div>
              {numbers.length > PREVIEW_MAX && (
                <div className="mt-2 text-[13px] text-ink-400">{stallRange(numbers)}</div>
              )}
            </>
          ) : (
            <p className="text-[13px] text-ink-400">Enter a valid number to preview the new stall numbers.</p>
          )}
        </div>

        <Callout tone="brand">
          Existing stalls, company assignments and QR codes are not changed. New stalls start empty with QR
          &ldquo;Not generated&rdquo;.
        </Callout>
      </form>
    </Modal>
  )
}

function StepButton({ icon: Icon, label, ...rest }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="grid size-10 shrink-0 place-items-center rounded-[10px] border border-line text-ink-700 transition-colors hover:border-ink-300 hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-40"
      {...rest}
    >
      <Icon className="size-4" strokeWidth={2} />
    </button>
  )
}

function Tile({ label, value, tone, strong }) {
  return (
    <div className="rounded-xl bg-surface-muted px-3 py-2.5 ring-1 ring-line ring-inset">
      <div className="text-[11px] font-semibold tracking-wide text-ink-400 uppercase">{label}</div>
      <div
        className={cx(
          "mt-1 text-xl leading-none font-bold tabular",
          tone === "brand" ? "text-brand-600" : "text-ink-900",
          strong && "text-2xl",
        )}
      >
        {value}
      </div>
    </div>
  )
}

function NumberChip({ n }) {
  return (
    <span className="grid h-7 min-w-9 place-items-center rounded-lg border border-dashed border-ink-300 bg-surface-muted px-2 text-xs font-bold text-ink-700 tabular">
      {n}
    </span>
  )
}
