import * as Yup from "yup"
import {
  ADMIN_PASSWORD_MIN,
  SUSPEND_REASON,
  adminDomainsLabel,
  isAdminEmail,
} from "@/lib/adminInvites"
import {
  STALL_LIMITS,
  MAX_ZONES,
  NEW_ZONE,
  ZONE_LABEL_LIMITS,
  normalizeZoneLabel,
  zoneLabelTaken,
} from "@/lib/stalls"

export const ROLL_RE = /^[A-Z]{3,5}-[FS]\d{2}-\d{3}$/i

export const email = (msg = "Enter a valid email.") =>
  Yup.string().trim().email(msg).required(msg)
export const password8 = () =>
  Yup.string()
    .min(8, "At least 8 characters.")
    .required("At least 8 characters.")

export const loginSchema = Yup.object({
  email: Yup.string()
    .trim()
    .email("Enter a valid email address.")
    .required("Email is required."),
  password: Yup.string().required("Password is required."),
})

export const isUolEmail = (value) => {
  const domain = value?.trim().split('@')[1]?.toLowerCase()
  return domain === 'uol.edu.pk' || domain?.endsWith('.uol.edu.pk')
}
export const studentRegisterSchema = () =>
  Yup.object({
    name: Yup.string().trim().max(80, 'Use at most 80 characters.').required('Enter your full name.'),
    email: email().test('uni-domain', 'Use your uol.edu.pk university email or a UOL subdomain.', isUolEmail),
    rollNo: Yup.string().trim().matches(ROLL_RE, 'Format: BSCS-F21-118').required('Format: BSCS-F21-118'),
    department: Yup.string().oneOf(['BSCS', 'BSSE', 'BSAI', 'BSIT', 'BSDS'], 'Choose a valid programme.').required('Choose a programme.'),
    password: password8(),
    agree: Yup.boolean().strict().oneOf([true], 'Please accept to continue.').required('Please accept to continue.'),
  })

export const forgotSchema = Yup.object({
  email: Yup.string()
    .trim()
    .email("Enter a valid email address.")
    .required("Email is required."),
})

export const resetPasswordSchema = Yup.object({
  password: password8().test('utf8-limit', 'Password must not exceed 72 UTF-8 bytes.',
    (value) => new TextEncoder().encode(value || '').length <= 72),
  confirmPassword: Yup.string().required('Confirm your new password.')
    .oneOf([Yup.ref('password')], 'Passwords must match.'),
})

export const WEBSITE_RE = /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i
export const optionalUrl = (msg = "Enter a valid URL.") =>
  Yup.string()
    .trim()
    .matches(WEBSITE_RE, { message: msg, excludeEmptyString: true })
export const optionalPhone = () =>
  Yup.string()
    .trim()
    .matches(/^\+?[\d\s()-]{7,20}$/, {
      message: "Enter a valid phone number.",
      excludeEmptyString: true,
    })
const required = (msg = "Required") => Yup.string().trim().required(msg)

export const recruiterRegisterSchema = Yup.object({
  companyName: required(),
  industry: Yup.string(),
  city: Yup.string(),
  website: required().matches(WEBSITE_RE, "Enter a website like company.com."),
  name: required(),
  title: required(),
  email: email("Enter a valid work email.").test(
    "corporate",
    "Use your company email address.",
    (v) => !/@(gmail|yahoo|hotmail|outlook)\./i.test(v || ""),
  ),
  password: password8(),
})

export const passwordChangeSchema = (currentPassword) =>
  Yup.object({
    current: Yup.string()
      .required("Enter your current password.")
      .test(
        "matches",
        "Current password is incorrect.",
        (v) => v === currentPassword,
      ),
    next: Yup.string()
      .min(8, "New password must be at least 8 characters.")
      .required("New password must be at least 8 characters."),
  })

const cgpaMsg = "Enter a CGPA between 0.00 and 4.00."
export const cgpa = ({ positive = false } = {}) => {
  const n = Yup.number().typeError(cgpaMsg).max(4, cgpaMsg).required(cgpaMsg)
  return positive ? n.moreThan(0, cgpaMsg) : n.min(0, cgpaMsg)
}
const links = Yup.object({
  github: optionalUrl(),
  linkedin: optionalUrl(),
  portfolio: optionalUrl(),
})

export const ONBOARDING_STEP_FIELDS = [
  ["cgpa"],
  ["skills"],
  [],
  [],
  ["links.github", "links.linkedin", "links.portfolio", "phone"],
  [],
]
export const onboardingSchema = Yup.object({
  cgpa: cgpa({ positive: true }),
  skills: Yup.array().min(3, "Add at least 3 skills so we can match you."),
  links,
  phone: optionalPhone(),
})

export const profileSchema = Yup.object({
  name: Yup.string().trim().required("Enter your full name."),
  phone: optionalPhone(),
  department: Yup.string().required("Choose a programme."),
  batch: Yup.string().trim().required("Enter your batch, e.g. Fall 2021."),
  semester: Yup.number()
    .typeError("Enter a semester between 1 and 12.")
    .integer("Enter a whole number.")
    .min(1, "Enter a semester between 1 and 12.")
    .max(12, "Enter a semester between 1 and 12.")
    .required("Enter a semester between 1 and 12."),
  cgpa: cgpa(),
  links,
})

export const jobSchema = Yup.object({
  title: Yup.string().trim().required("Give the role a title."),
  skills: Yup.array().min(
    1,
    "Add at least one required skill — it drives the match score.",
  ),
  minCgpa: Yup.number()
    .typeError("Enter a CGPA between 0.0 and 4.0.")
    .min(0, "Enter a CGPA between 0.0 and 4.0.")
    .max(4, "Enter a CGPA between 0.0 and 4.0.")
    .required("Enter a CGPA between 0.0 and 4.0."),
  departments: Yup.array().min(1, "Pick at least one department."),
  description: Yup.string()
    .trim()
    .min(30, "Describe the role in at least 30 characters.")
    .required("Describe the role in at least 30 characters."),
  capacity: Yup.number()
    .typeError("Capacity must be at least 1.")
    .integer("Capacity must be at least 1.")
    .min(1, "Capacity must be at least 1.")
    .required("Capacity must be at least 1."),
})

export const stallSchema = Yup.object({
  industry: Yup.string().trim().required("Add your industry."),
  city: Yup.string().trim().required("Add a city."),
  website: optionalUrl("Enter a website like company.com."),
  about: Yup.string()
    .trim()
    .min(40, "Write at least 40 characters so students know what you do.")
    .required("Write at least 40 characters so students know what you do."),
})

export const inviteSchema = (users) =>
  Yup.object({
    name: Yup.string().trim().required("Enter a name."),
    email: Yup.string()
      .trim()
      .required("Enter a valid work email.")
      .matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid work email.")
      .test(
        "unique",
        "Someone with this email already has an account.",
        (v) =>
          !users.some(
            (u) => u.email.toLowerCase() === (v || "").trim().toLowerCase(),
          ),
      ),
  })

const sumWeights = (w) => (w ? w.skills + w.cgpa + w.fyp + w.certs : 0)
export const FAIR_STEP_FIELDS = [
  ["name", "date", "endTime", "venue", "stallCount"],
  ["regOpen", "regClose"],
  [],
  ["weights"],
  [],
]
const STALL_COUNT_MSG = `Between ${STALL_LIMITS.min} and ${STALL_LIMITS.max} stalls.`
export const fairSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(4, "Give the fair a name.")
    .required("Give the fair a name."),
  date: Yup.string()
    .required("Pick a date.")
    .test(
      "future",
      "The date must be in the future.",
      (v) => !v || new Date(v) >= new Date(new Date().toDateString()),
    ),
  startTime: Yup.string(),
  endTime: Yup.string().test(
    "after-start",
    "End time must be after start.",
    (v, ctx) => (v || "") > (ctx.parent.startTime || ""),
  ),
  venue: Yup.string().trim().required("Enter a venue."),
  stallCount: Yup.number()
    .typeError(STALL_COUNT_MSG)
    .integer(STALL_COUNT_MSG)
    .min(STALL_LIMITS.min, STALL_COUNT_MSG)
    .max(STALL_LIMITS.max, STALL_COUNT_MSG)
    .required(STALL_COUNT_MSG),
  regOpen: Yup.string().required("Pick an opening date."),
  regClose: Yup.string()
    .required("Pick a closing date.")
    .test(
      "before-fair",
      "Registration must close on or before the fair date.",
      (v, ctx) => !v || !ctx.parent.date || v <= ctx.parent.date,
    )
    .test(
      "after-open",
      "Must be after the opening date.",
      (v, ctx) => !v || !ctx.parent.regOpen || v >= ctx.parent.regOpen,
    ),
  weights: Yup.object().test(
    "total",
    ({ value }) =>
      `Weights must add up to 100 (currently ${sumWeights(value)}).`,
    (v) => sumWeights(v) === 100,
  ),
})

export const DOMAIN_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/
export const normalizeDomain = (v) =>
  (v || "").trim().toLowerCase().replace(/^@/, "")
const domainRule = Yup.string()
  .transform(normalizeDomain)
  .matches(DOMAIN_RE, "Enter a domain like student.uol.edu.pk")

export const universitySchema = Yup.object({
  name: Yup.string().trim().required("University name is required."),
  short: Yup.string().trim().required("Short name is required."),
  contactEmail: Yup.string()
    .trim()
    .required("Enter a valid contact email.")
    .matches(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid contact email."),
  domains: Yup.array()
    .of(domainRule)
    .min(1, "Add at least one student email domain.")
    .test(
      "unique",
      "Domains must be unique.",
      (v) => !v || new Set(v).size === v.length,
    ),
})
export const domainSchema = (existing) =>
  Yup.object({
    domain: domainRule
      .required("Enter a domain like student.uol.edu.pk")
      .test("dup", "Already added.", (v) => !existing.includes(v)),
  })

export const rejectSchema = Yup.object({
  reason: Yup.string()
    .trim()
    .min(5, "Add a short reason (at least 5 characters).")
    .required("Add a short reason (at least 5 characters)."),
})

export const slotSchema = (slots) =>
  Yup.object({
    time: Yup.string()
      .matches(/^\d{2}:\d{2}$/, "Pick a valid time.")
      .required("Pick a valid time.")
      .test(
        "dup",
        ({ value }) => `You already have a ${value} slot.`,
        (v) => !slots.some((sl) => sl.time === v),
      ),
    location: Yup.string(),
  })

/** Add stall slots to an existing fair. `current` = stalls the fair already has. */
export const addStallsSchema = ({ current, zones }) => {
  const remaining = Math.max(0, STALL_LIMITS.max - current)
  return Yup.object({
    count: Yup.number()
      .transform((v, raw) => (raw === "" || raw == null ? undefined : v))
      .typeError("Use a whole number.")
      .required("Enter how many stalls to add.")
      .integer("Use a whole number.")
      .min(1, "Add at least 1 stall.")
      .max(
        remaining,
        remaining > 0
          ? `This fair can have up to ${STALL_LIMITS.max} stalls \u2014 you can add ${remaining} more.`
          : `This fair has reached the ${STALL_LIMITS.max}-stall limit.`,
      ),
    zone: Yup.string()
      .required("Choose a zone.")
      .test(
        "zone-limit",
        `A fair can have up to ${MAX_ZONES} zones.`,
        (v) => v !== NEW_ZONE || zones.length < MAX_ZONES,
      ),
    newZoneLabel: Yup.string().when("zone", {
      is: NEW_ZONE,
      then: (sch) =>
        sch
          .transform(normalizeZoneLabel)
          .required("Name the new zone.")
          .min(ZONE_LABEL_LIMITS.min, `Use ${ZONE_LABEL_LIMITS.min}\u2013${ZONE_LABEL_LIMITS.max} characters.`)
          .max(ZONE_LABEL_LIMITS.max, `Use ${ZONE_LABEL_LIMITS.min}\u2013${ZONE_LABEL_LIMITS.max} characters.`)
          .test(
            "unique",
            "A zone with this name already exists.",
            (v) => !zoneLabelTaken(zones, v),
          ),
      otherwise: (sch) => sch.strip(),
    }),
  })
}

/** Email-only form used to request a new verification link. */
export const resendSchema = () => Yup.object({ email: email('Enter a valid email address.') })

export const stallCodeSchema = Yup.object({
  code: Yup.string()
    .trim()
    .required("Enter the code printed under the stall QR."),
})

// ---------- Super Admin ----------
export const adminInviteSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(2, "Enter the full name.")
    .max(80, "Keep the name under 80 characters.")
    .required("Enter the full name."),
  email: Yup.string()
    .trim()
    .required("Enter a UOL staff email.")
    .email("Enter a valid email address.")
    .test(
      "admin-domain",
      `Use a ${adminDomainsLabel} staff address. Student addresses can't be invited.`,
      (v) => isAdminEmail(v),
    ),
})

export const acceptInviteSchema = Yup.object({
  name: Yup.string()
    .trim()
    .min(2, "Enter your full name.")
    .max(80, "Keep the name under 80 characters.")
    .required("Enter your full name."),
  password: Yup.string()
    .min(ADMIN_PASSWORD_MIN, `At least ${ADMIN_PASSWORD_MIN} characters.`)
    .max(128, "Keep it under 128 characters.")
    .required(`At least ${ADMIN_PASSWORD_MIN} characters.`),
  confirm: Yup.string()
    .oneOf([Yup.ref("password")], "Passwords don't match.")
    .required("Confirm your password."),
})

export const suspendSchema = Yup.object({
  reason: Yup.string()
    .trim()
    .min(SUSPEND_REASON.min, `Give a reason of at least ${SUSPEND_REASON.min} characters.`)
    .max(SUSPEND_REASON.max, `Keep it under ${SUSPEND_REASON.max} characters.`)
    .required("A reason is required."),
})
