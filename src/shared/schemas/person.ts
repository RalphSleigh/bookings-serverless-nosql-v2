import dayjs from 'dayjs'
import { z } from 'zod/v4'

import { KPBasicOptions } from '../kp/kp'
import { fiftyYearsAllergenKeys, fiftyYearsAllergens, type FiftyYearsAllergen } from '../kp/fiftyYearsAllergens'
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

export type TPersonBasicKPData = z.infer<typeof KPBasic>
export type TPersonLargeKPData = z.infer<typeof KPLarge>
export type TPersonFiftyYearsKPData = z.infer<typeof KPFiftyYears>
export type TPersonKPData = TPersonBasicKPData | TPersonLargeKPData | TPersonFiftyYearsKPData

const AttendanceWhole = z.object({})
const AttendanceFreeChoice = z.object({ bitMask: z.number().min(1, { message: 'Please select at least one night' }) })
const AttendanceOptions = z.object({ option: z.string().nonempty() })

export type TPersonWholeAttendance = z.infer<typeof AttendanceWhole>
export type TPersonFreeChoiceAttendance = z.infer<typeof AttendanceFreeChoice>
export type TPersonOptionsAttendance = z.infer<typeof AttendanceOptions>
export type TPersonAttendance = TPersonWholeAttendance | TPersonFreeChoiceAttendance | TPersonOptionsAttendance

const HealthSmall = z.object({ medical: z.string().optional() })
const HealthLarge = z.object({ medical: z.string().optional(), accessibility: z.string().optional(), contactMe: z.boolean().default(false) })
const HealthFiftyYears = z.object({
  accessibility: z.string().optional(),
  contactMe: z.boolean().default(false),
  medicalConditions: z.string().optional(),
  medications: z.string().optional(),
  gpSurgeryName: z.string().nonempty(),
  gpAddress: z.string().nonempty(),
  gpPhoneNumber: z.string().nonempty(),
})

const ConsentNone = z.undefined()
const ConsentPhoto = z.object({ photo: z.enum(['Yes', 'No']) })
const ConsentVCamp = ConsentPhoto.extend({ rse: z.enum(['Yes', 'No']).optional(), activities: z.enum(['Yes', 'No']) })

const PersonSchemaNoRefinements = (event: TEvent) => {
  let basic = event.allParticipantEmails
    ? z.object({
        name: z.string().nonempty(),
        dob: z.iso.datetime({ error: 'Please enter a valid date of birth' }).or(z.iso.date({ error: 'Please enter a valid date of birth' })),
        email: z.email(),
      })
    : z.object({
        name: z.string().nonempty(),
        dob: z.iso.datetime({ error: 'Please enter a valid date of birth' }).or(z.iso.date({ error: 'Please enter a valid date of birth' })),
      })

  if (event.fee.feeStructure === 'vcamp') basic = basic.extend({ role: z.enum(['participant', 'volunteer']) })

  return z
    .object({
      personId: z.string(),
      userId: z.uuidv7(),
      eventId: z.uuidv7(),
      cancelled: z.boolean().default(false),
      basic: basic,
      attendance: event.attendance.attendanceStructure === 'whole' ? AttendanceWhole : event.attendance.attendanceStructure === 'freechoice' ? AttendanceFreeChoice : AttendanceOptions,
      kp: event.kp.kpStructure === 'basic' ? KPBasic : event.kp.kpStructure === 'large' ? KPLarge : KPFiftyYears,
      health: event.healthStructure === 'medicalAccessibility' ? HealthLarge : event.healthStructure === 'medicalFiftyYears' ? HealthFiftyYears : HealthSmall,
      consents: event.consents.consentsStructure === 'none' ? ConsentNone : event.consents.consentsStructure === 'photo' ? ConsentPhoto : ConsentVCamp,
      firstAid: z.boolean().optional(),
      createdAt: z.number().optional(),
      updatedAt: z.number().optional(),
    })
}

export const PersonSchema = (event: TEvent) => {
  const startDate = dayjs(event.startDate)
  return PersonSchemaNoRefinements(event).refine(
      (data) => {
        const dob = dayjs(data.basic.dob)
        return !(event.consents.consentsStructure === 'vcamp' && dob.add(12, 'years').isBefore(startDate) && dob.add(18, 'years').isAfter(startDate) && (!data.consents || !('rse' in data.consents) || !data.consents.rse))
      },
      {
        path: ['consents', 'rse'],
        error: `RSE Consent is required for those aged 12 - 17`,
      },
    ).refine(
      (data) => {
        return event.attendance.attendanceStructure !== 'options' || event.attendance.attendanceOptions.some((option) => option.option === data.attendance.option)
      },
      {
        path: ['attendance', 'option'],
        error: 'Please select a valid attendance option',
      },
    )
}

export const PersonSchemaForClient = (event: TEvent) => {
  const startDate = dayjs(event.startDate)
  return PersonSchemaNoRefinements(event)
    .omit({ personId: true })
    .refine(
      (data) => {
        const dob = dayjs(data.basic.dob)
        return !(event.consents.consentsStructure === 'vcamp' && dob.add(12, 'years').isBefore(startDate) && dob.add(18, 'years').isAfter(startDate) && (!data.consents || !('rse' in data.consents) || !data.consents.rse))
      },
      {
        path: ['consents', 'rse'],
        error: `RSE Consent is required for those aged 12 - 17`,
      },
    )
    .refine(
      (data) => {
        const dob = dayjs(data.basic.dob)
        return dob.isAfter(startDate.subtract(120, 'years')) && dob.isBefore(startDate)
      },
      {
        path: ['basic', 'dob'],
        error: 'Please enter a valid date of birth',
      },
    ).refine(
      (data) => {
        return event.attendance.attendanceStructure !== 'options' || event.attendance.attendanceOptions.some((option) => option.option === data.attendance.option)
      },
      {
        path: ['attendance', 'option'],
        error: 'Please select a valid attendance option',
      },
    )
}

export const PersonSchemaForType = z.object({
  personId: z.string().optional(),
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
  health: HealthSmall.or(HealthLarge).or(HealthFiftyYears),
  consents: ConsentNone.or(ConsentVCamp).or(ConsentPhoto),
  firstAid: z.boolean().optional(),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
})

type MapEventKPToPersonKP<Event extends TEvent> = Event['kp'] extends TEventBasicKP ? TPersonBasicKPData : Event['kp'] extends TEventLargeKP ? TPersonLargeKPData : Event['kp'] extends TEventFiftyYearsKP ? TPersonFiftyYearsKPData : TPersonKPData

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
