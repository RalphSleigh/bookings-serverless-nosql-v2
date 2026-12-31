import dayjs from 'dayjs'
import { z } from 'zod/v4'

import { fiftyYearsAllergenKeys, type FiftyYearsAllergen } from '../kp/fiftyYearsAllergens'
import { KPBasicOptions } from '../kp/kp'
import { TEvent, TEventBasicKP, TEventFiftyYearsKP, TEventFreeChoiceAttendance, TEventLargeKP, TEventOptionsAttendance, TEventWholeAttendance } from './event'

const KPBasic = z.object({ diet: z.enum(KPBasicOptions), details: z.string().optional() })
const KPLarge = z.object({
  diet: z.enum(KPBasicOptions),
  details: z.string().optional(),
  preferences: z.string().optional(),
  nut: z.boolean().default(false),
  gluten: z.boolean().default(false),
  soya: z.boolean().default(false),
  dairy: z.boolean().default(false),
  egg: z.boolean().default(false),
  pork: z.boolean().default(false),
  chickpea: z.boolean().default(false),
  diabetic: z.boolean().default(false),
  contactMe: z.boolean().default(false),
})
const fiftyYearsAllergyShape = Object.fromEntries(fiftyYearsAllergenKeys.map((key) => [key, z.boolean().default(false)])) as Record<FiftyYearsAllergen, z.ZodDefault<z.ZodBoolean>>
const fiftyYearsAllergies = z.object(fiftyYearsAllergyShape).prefault({})

const KPFiftyYears = z.object({
  diet: z.enum(KPBasicOptions),
  seriousAllergies: fiftyYearsAllergies,
  seriousAllergiesOther: z.string().optional(),
  allergies: fiftyYearsAllergies,
  allergiesOther: z.string().optional(),
  preferences: z.string().optional(),
  contactMe: z.boolean().default(false),
})

const KPMap: Record<TEvent['kp']['kpStructure'], z.ZodType> = {
  basic: KPBasic,
  large: KPLarge,
  fiftyYears: KPFiftyYears,
}

export type TPersonBasicKPData = z.infer<typeof KPBasic>
export type TPersonLargeKPData = z.infer<typeof KPLarge>
export type TPersonFiftyYearsKPData = z.infer<typeof KPFiftyYears>
export type TPersonKPData = TPersonBasicKPData | TPersonLargeKPData | TPersonFiftyYearsKPData

const AttendanceWhole = z.object({})
const AttendanceFreeChoice = z.object({ bitMask: z.number().min(1, { message: 'Please select at least one night' }) })
const AttendanceOptions = z.object({ option: z.string().nonempty({ message: 'Please select an attendance option' }) })

const AttendanceMap: Record<TEvent['attendance']['attendanceStructure'], z.ZodType> = {
  whole: AttendanceWhole,
  freechoice: AttendanceFreeChoice,
  options: AttendanceOptions,
}

export type TPersonWholeAttendance = z.infer<typeof AttendanceWhole>
export type TPersonFreeChoiceAttendance = z.infer<typeof AttendanceFreeChoice>
export type TPersonOptionsAttendance = z.infer<typeof AttendanceOptions>
export type TPersonAttendance = TPersonWholeAttendance | TPersonFreeChoiceAttendance | TPersonOptionsAttendance

const HealthMedical = z.object({ medical: z.string().optional() })
const HealthmedicalAccessibility = z.object({ medical: z.string().optional(), accessibility: z.string().optional(), contactMe: z.boolean().default(false) })
const HealthFiftyYears = z.object({
  accessibility: z.string().optional(),
  contactMe: z.boolean().default(false),
  medicalConditions: z.string().optional(),
  medications: z.string().optional(),
  gpSurgeryName: z.string().nonempty(),
  gpAddress: z.string().nonempty(),
  gpPhoneNumber: z.string().nonempty(),
})

const HealthMap: Record<TEvent['healthStructure'], z.ZodType> = {
  medical: HealthMedical,
  medicalAccessibility: HealthmedicalAccessibility,
  medicalFiftyYears: HealthFiftyYears,
}

const ConsentNone = z.undefined()
const ConsentPhoto = z.object({ photo: z.enum(['Yes', 'No']), firstAid: z.enum(['Yes', 'No']) })

const ConsentVCamp = z.object({ photo: z.enum(['Yes', 'No']), rse: z.enum(['Yes', 'No']).optional(), activities: z.enum(['Yes', 'No']) })

const ConsentMap: Record<TEvent['consents']['consentsStructure'], z.ZodType> = {
  none: ConsentNone,
  photo: ConsentPhoto,
  vcamp: ConsentVCamp,
}

const BasicSchema = (event: TEvent) => {
  let basicSchema = z.object({
    name: z.string().nonempty(),
    dob: z.iso.datetime({ error: 'Please enter a valid date of birth' }).or(z.iso.date({ error: 'Please enter a valid date of birth' })),
  })

  if (event.allParticipantEmails) basicSchema = basicSchema.extend({ email: z.email() })

  if (event.fee.feeStructure === 'vcamp') basicSchema = basicSchema.extend({ role: z.enum(['participant', 'volunteer']) })

  return basicSchema
}

export const PersonSchemaForType = z.object({
  personId: z.string(),
  userId: z.uuidv7(),
  eventId: z.uuidv7(),
  cancelled: z.boolean().default(false),
  basic: z.object({
    name: z.string().nonempty(),
    dob: z.iso.datetime(),
    email: z.email().optional(),
    role: z.enum(['participant', 'volunteer']).optional(),
  }),
  attendance: AttendanceWhole.or(AttendanceFreeChoice).or(AttendanceOptions),
  kp: KPFiftyYears.or(KPBasic).or(KPLarge),
  health: HealthMedical.or(HealthmedicalAccessibility).or(HealthFiftyYears),
  consents: ConsentNone.or(ConsentVCamp).or(ConsentPhoto),
  firstAid: z.boolean().optional(),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
})

export const PersonSchemaForTypeClient = PersonSchemaForType.omit({ personId: true })

const PersonSchemaNoRefinements: (event: TEvent) => typeof PersonSchemaForType = (event: TEvent) => {
  //@ts-expect-error
  return z.object({
    personId: z.string(),
    userId: z.uuidv7(),
    eventId: z.uuidv7(),
    cancelled: z.boolean().default(false),
    basic: BasicSchema(event),
    attendance: AttendanceMap[event.attendance.attendanceStructure],
    kp: KPMap[event.kp.kpStructure],
    health: HealthMap[event.healthStructure],
    consents: ConsentMap[event.consents.consentsStructure],
    firstAid: z.boolean().optional(),
    createdAt: z.number().optional(),
    updatedAt: z.number().optional(),
  }) as typeof PersonSchemaForType
}

const dateOfBirthRefine = (event: TEvent) =>
  z.superRefine<Omit<z.infer<typeof PersonSchemaForType>, 'personId'>>((person, ctx) => {
    const startDate = dayjs(event.startDate)
    const dob = dayjs(person.basic.dob)
    if (dob.isAfter(startDate)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Date of birth cannot be in the future',
        path: ['basic', 'dob'],
      })
    }

    if (dob.isBefore(startDate.subtract(120, 'years'))) {
      ctx.addIssue({
        code: 'custom',
        message: 'Date of birth cannot be more than 120 years ago',
        path: ['basic', 'dob'],
      })
    }
  })

const vcampConsentRefine = (event: TEvent) =>
  z.superRefine<Omit<z.infer<typeof PersonSchemaForType>, 'personId'>>((person, ctx) => {
    if (event.consents.consentsStructure !== 'vcamp') return
    const startDate = dayjs(event.startDate)
    const dob = dayjs(person.basic.dob)
    const consent = (person.consents as z.infer<typeof ConsentVCamp>).rse
    if (dob.add(12, 'years').isBefore(startDate) && dob.add(18, 'years').isAfter(startDate) && (!person.consents || !('rse' in person.consents) || !person.consents.rse)) {
      ctx.addIssue({
        code: 'custom',
        message: `RSE Consent is required for those aged 12 - 17`,
        path: ['consents', 'rse'],
      })
    }
  })

const attendanceOptionRefine = (event: TEvent) =>
  z.superRefine<Omit<z.infer<typeof PersonSchemaForType>, 'personId'>>((person, ctx) => {
    if (event.attendance.attendanceStructure !== 'options') return
    if (!person.attendance || !('option' in person.attendance) || !event.attendance.attendanceOptions.some((option) => 'option' in person.attendance && option.option === person.attendance.option)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Please select a valid attendance option',
        path: ['attendance', 'option'],
      })
    }
  })

const firstAidConsentRefine = (event: TEvent) =>
  z.superRefine<Omit<z.infer<typeof PersonSchemaForType>, 'personId'>>((person, ctx) => {
    if (event.consents.consentsStructure !== 'photo') return
    if (!person.consents || !('firstAid' in person.consents) || person.consents.firstAid !== 'Yes') {
      ctx.addIssue({
        code: 'custom',
        message: `First Aid Consent is required`,
        path: ['consents', 'firstAid'],
      })
    }
  })

export const PersonSchema = (event: TEvent) => {
  let schema = PersonSchemaNoRefinements(event)
  schema = schema.check(dateOfBirthRefine(event))
  schema = schema.check(vcampConsentRefine(event))
  schema = schema.check(attendanceOptionRefine(event))
  schema = schema.check(firstAidConsentRefine(event))
  return schema
}

export const PersonSchemaForClient = (event: TEvent) => {
  let schema = PersonSchemaNoRefinements(event).omit({ personId: true })
  schema = schema.check(dateOfBirthRefine(event))
  schema = schema.check(vcampConsentRefine(event))
  schema = schema.check(attendanceOptionRefine(event))
  schema = schema.check(firstAidConsentRefine(event))
  return schema
}

type MapEventKPToPersonKP<Event extends TEvent> = Event['kp'] extends TEventBasicKP
  ? TPersonBasicKPData
  : Event['kp'] extends TEventLargeKP
    ? TPersonLargeKPData
    : Event['kp'] extends TEventFiftyYearsKP
      ? TPersonFiftyYearsKPData
      : TPersonKPData

type MapEventAttendanceToPersonAttendance<Event extends TEvent> = Event['attendance'] extends TEventWholeAttendance
  ? TPersonWholeAttendance
  : Event['attendance'] extends TEventFreeChoiceAttendance
    ? TPersonFreeChoiceAttendance
    : Event['attendance'] extends TEventOptionsAttendance
      ? TPersonOptionsAttendance
      : TPersonAttendance

export type TPerson<Event extends TEvent = TEvent> = Omit<z.infer<typeof PersonSchemaForType>, 'attendance' | 'kp'> & {
  kp: MapEventKPToPersonKP<Event>
  attendance: MapEventAttendanceToPersonAttendance<Event>
}
