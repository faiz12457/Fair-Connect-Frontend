import { getIn, setIn } from "formik"

// Small adapters that bind existing UI controls to a useFormik() instance.
// Errors show once a field is touched (blurred/changed) or after a submit attempt.
export const fieldError = (formik, name) =>
  getIn(formik.touched, name) || formik.submitCount > 0
    ? getIn(formik.errors, name)
    : undefined

// `errors.foo` / `errors['links.github']` style access for templates.
export const errorsOf = (formik) =>
  new Proxy({}, {
    get: (_, name) =>
      typeof name === "string" ? fieldError(formik, name) : undefined,
  })

export function inputProps(formik, name, id = name) {
  const err = fieldError(formik, name)
  return {
    id,
    name,
    value: getIn(formik.values, name) ?? "",
    onChange: formik.handleChange,
    onBlur: formik.handleBlur,
    "aria-invalid": Boolean(err),
    "aria-describedby": err ? `${id}-error` : undefined,
  }
}

// Numeric inputs keep numbers in form state so store actions receive numbers.
export function numberProps(
  formik,
  name,
  id = name,
  { blankZero = false } = {},
) {
  const base = inputProps(formik, name, id)
  return {
    ...base,
    value: blankZero ? base.value || "" : base.value,
    onChange: (e) =>
      formik.setFieldValue(
        name,
        e.target.value === "" ? (blankZero ? 0 : "") : Number(e.target.value),
      ),
  }
}

// For Checkbox / Switch (boolean callbacks) and SkillInput / chips (array callbacks).
export function valueProps(formik, name, key = "value") {
  return {
    [key]: getIn(formik.values, name),
    onChange: (v) => {
      formik.setFieldTouched(name, true, false)
      formik.setFieldValue(name, v)
    },
  }
}
export const boolProps = (formik, name) => valueProps(formik, name, "checked")

const touchFields = (formik, fields) =>
  formik.setTouched(
    fields.reduce((t, f) => setIn(t, f, true), formik.touched),
    false,
  )

// Validate only the given step's fields (whole schema runs, other steps' errors are ignored).
export async function validateStep(formik, fields) {
  const errors = await formik.validateForm()
  await touchFields(formik, fields)
  return !fields.some((f) => getIn(errors, f))
}

export const firstInvalidStep = (errors, stepFields) =>
  stepFields.findIndex((fields) => fields.some((f) => getIn(errors, f)))

// Validate every step before final submit; jump to the first invalid one instead of submitting.
export async function submitSteps(formik, stepFields, goTo) {
  const errors = await formik.validateForm()
  const bad = firstInvalidStep(errors, stepFields)
  if (bad >= 0) {
    await touchFields(formik, stepFields[bad])
    goTo(bad)
    return false
  }
  await formik.submitForm()
  return true
}

// Drop-in replacement for the `set(key)(eventOrValue)` pattern used across pages.
// Custom controls (arrays/booleans) mark the field touched; text inputs touch on blur via `touch(key)`.
export function setterFor(formik) {
  const set = (name) => (e) => {
    if (e?.target)
      return formik.setFieldValue(
        name,
        e.target.type === "checkbox" ? e.target.checked : e.target.value,
      )
    formik.setFieldTouched(name, true, false)
    return formik.setFieldValue(name, e)
  }
  const touch = (name) => () => formik.setFieldTouched(name, true)
  return { set, touch }
}
