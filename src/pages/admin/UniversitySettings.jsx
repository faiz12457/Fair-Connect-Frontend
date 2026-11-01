import { useFormik } from "formik"
import { Plus, Save } from "lucide-react"
import {
  PageHeader,
  Card,
  CardHeader,
  Field,
  Input,
  Button,
  Chip,
} from "@/components/ui"
import { actions, toast } from "@/store/store"
import { useAdmin } from "./common"
import { domainSchema, normalizeDomain, universitySchema } from "@/lib/schemas"
import { errorsOf, fieldError, inputProps, setterFor } from "@/lib/form"

export default function UniversitySettings() {
  const { s } = useAdmin()
  const formik = useFormik({
    initialValues: s.university,
    validationSchema: universitySchema,
    onSubmit: (u) => {
      actions.updateUniversity(u)
      toast({ title: "Settings saved", tone: "success", duration: 2500 })
    },
  })
  const u = formik.values
  const errors = errorsOf(formik)
  const { set, touch } = setterFor(formik)
  // Separate tiny form for the "add domain" input; it feeds the main form's `domains` array.
  const domainForm = useFormik({
    initialValues: { domain: "" },
    validationSchema: domainSchema(u.domains),
    validateOnBlur: false,
    onSubmit: ({ domain }, helpers) => {
      formik.setFieldValue("domains", [...u.domains, normalizeDomain(domain)])
      helpers.resetForm()
    },
  })
  const save = async () => {
    const e = await formik.validateForm()
    if (Object.keys(e).length)
      toast({ title: "Check the highlighted fields", tone: "warning" })
    formik.submitForm()
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="University settings"
        description="Institution profile and who can register as a student."
      />
      <Card>
        <CardHeader title="Profile" />
        <div className="grid gap-5 p-5 sm:grid-cols-2">
          <Field label="University name" required htmlFor="uni-name" error={errors.name}>
            <Input {...inputProps(formik, "name", "uni-name")} />
          </Field>
          <Field label="Short name" required htmlFor="uni-short" error={errors.short}>
            <Input {...inputProps(formik, "short", "uni-short")} />
          </Field>
          <Field label="Campus" className="sm:col-span-2">
            <Input value={u.campus} onChange={set("campus")} />
          </Field>
          <Field label="Career office">
            <Input value={u.careerOffice} onChange={set("careerOffice")} />
          </Field>
          <Field label="Contact email" required htmlFor="uni-email" error={errors.contactEmail}>
            <Input {...inputProps(formik, "contactEmail", "uni-email")} type="email" />
          </Field>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Student email domains"
          description="Only addresses on these domains can register as students."
        />
        <div className="space-y-3 p-5">
          <div className="flex flex-wrap gap-2">
            {u.domains.map((d) => (
              <Chip
                key={d}
                onRemove={() =>
                  set("domains")(u.domains.filter((x) => x !== d))
                }
              >
                @{d}
              </Chip>
            ))}
          </div>
          <Field
            htmlFor="new-domain"
            error={fieldError(domainForm, "domain") || (typeof errors.domains === "string" ? errors.domains : undefined)}
          >
            <div className="flex gap-2">
              <Input
                {...inputProps(domainForm, "domain", "new-domain")}
                onBlur={undefined}
                onKeyDown={(e) =>
                  e.key === "Enter" && (e.preventDefault(), domainForm.submitForm())
                }
                placeholder="student.uol.edu.pk"
                aria-label="New domain"
              />
              <Button variant="secondary" icon={Plus} onClick={domainForm.submitForm}>
                Add
              </Button>
            </div>
          </Field>
        </div>
      </Card>
      <div className="flex justify-end">
        <Button icon={Save} onClick={save} disabled={formik.isSubmitting}>
          Save settings
        </Button>
      </div>
    </div>
  )
}
