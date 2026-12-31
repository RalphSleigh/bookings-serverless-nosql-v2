import { z } from 'zod/v4'

const basicKP = z.object({ kpStructure: z.literal('basic') })
const largeKP = z.object({ kpStructure: z.literal('large') })
const fiftyYearsKP = z.object({ kpStructure: z.literal('fiftyYears') })
const kpOptions = z.discriminatedUnion('kpStructure', [basicKP, largeKP, fiftyYearsKP])

export type TEventKPUnion = z.infer<typeof kpOptions>
export type TEventBasicKP = z.infer<typeof basicKP>
export type TEventLargeKP = z.infer<typeof largeKP>
export type TEventFiftyYearsKP = z.infer<typeof fiftyYearsKP>

const noneConsents = z.object({ consentsStructure: z.literal('none') })
const photoConsents = z.object({ consentsStructure: z.literal('photo') })
const vcampConsents = z.object({ consentsStructure: z.literal('vcamp') })
const consentsOptions = z.discriminatedUnion('consentsStructure', [noneConsents, photoConsents, vcampConsents])

export type TEventConsentsUnion = z.infer<typeof consentsOptions>
export type TEventNoneConsents = z.infer<typeof noneConsents>
export type TEventPhotoConsents = z.infer<typeof photoConsents>
export type TEventVCampConsents = z.infer<typeof vcampConsents>

const wholeAttendance = z.object({ attendanceStructure: z.literal('whole') })
const freeChoiceAttendance = z.object({ attendanceStructure: z.literal('freechoice') })
const optionsAttendance = z.object({ attendanceStructure: z.literal('options'), attendanceOptions: z.array(z.object({ option: z.string().nonempty() })).min(1) })
const attendanceOptions = z.discriminatedUnion('attendanceStructure', [wholeAttendance, freeChoiceAttendance, optionsAttendance])

export type TEventAttendanceUnion = z.infer<typeof attendanceOptions>
export type TEventWholeAttendance = z.infer<typeof wholeAttendance>
export type TEventFreeChoiceAttendance = z.infer<typeof freeChoiceAttendance>
export type TEventOptionsAttendance = z.infer<typeof optionsAttendance>

const healthStructure = z.enum(['medical', 'medicalAccessibility', 'medicalFiftyYears'])
export type TEventHealthStructure = z.infer<typeof healthStructure>

const ealingFee = z.object({
  feeStructure: z.literal('ealing'),
  ealingData: z.object({
    accompanied: z.number(),
    unaccompanied: z.number(),
    accompaniedDiscount: z.number(),
    unaccompaniedDiscount: z.number(),
    paymentInstructions: z.string().nonempty(),
  }),
})

const ealingFees2026 = z.object({
  feeStructure: z.literal('ealing2026'),
  ealingData2026: z.object({
    adult: z.number(),
    child: z.number(),
    adultDiscount: z.number(),
    childDiscount: z.number(),
    paymentInstructions: z.string().nonempty(),
  }),
})

const ealing2026Options = z.object({
  feeStructure: z.literal('ealing2026options'),
  ealingData2026options: z.object({
    options: z
      .array(
        z.object({
          adult: z.number(),
          child: z.number(),
          adultDiscount: z.number(),
          childDiscount: z.number(),
        }),
      )
      .min(1),
    paymentInstructions: z.string().nonempty(),
  }),
})

const freeFee = z.object({ feeStructure: z.literal('free') })
const vcampFee = z.object({ feeStructure: z.literal('vcamp'), participant: z.object({ a: z.number(), b: z.number() }), volunteer: z.object({ a: z.number(), b: z.number() }) })
const fiftyYearsFee = z.object({
  feeStructure: z.literal('fiftyYears'),
  bands: z.array(z.object({ name: z.string().nonempty(), a: z.number(), b: z.number() })).length(4),
})

const feeOptions = z.discriminatedUnion('feeStructure', [freeFee, ealingFee, ealingFees2026, ealing2026Options, vcampFee, fiftyYearsFee])

export type TEventFeesUnion = z.infer<typeof feeOptions>
export type TEventEalingFees = z.infer<typeof ealingFee>
export type TEventEalingFees2026 = z.infer<typeof ealingFees2026>
export type TEventEalingFees2026Options = z.infer<typeof ealing2026Options>
export type TEventFreeFees = z.infer<typeof freeFee>
export type TEventVCampFees = z.infer<typeof vcampFee>
export type TEventFiftyYearsFees = z.infer<typeof fiftyYearsFee>

const customQuestion = z.object({
  questionType: z.enum(['yesnochoice', 'text', 'longtext']),
  questionLabel: z.string().nonempty(),
})

export type TCustomQuestion = z.infer<typeof customQuestion>

export const EventSchema = z.object({
  eventId: z.uuidv7(),
  deleted: z.boolean().default(false),
  name: z.string().nonempty(),
  description: z.string().optional(),
  startDate: z.iso.datetime(),
  endDate: z.iso.datetime(),
  bookingDeadline: z.iso.datetime(),
  fee: feeOptions,
  kp: kpOptions,
  consents: consentsOptions,
  attendance: attendanceOptions,
  healthStructure: healthStructure.default('medical'),
  emailSubjectTag: z.string().nonempty(),
  replyTo: z.string().nonempty(),
  bigCampMode: z.boolean().default(false),
  showDistrictInput: z.boolean().default(false),
  requireWoodcraftMfaForRoles: z.boolean().default(false),
  organisations: z.boolean().default(false),
  applicationsRequired: z.boolean().default(false),
  allParticipantEmails: z.boolean().default(false),
  howDidYouHear: z.boolean().default(false),
  customQuestions: z.array(customQuestion),
  emailTemplates: z.enum(['default', 'vcamp']).default('default'),
  dobInput: z.enum(['date', 'dropdown']).default('date'),
  u16Policy: z.enum(['allow', 'withO18']).default('allow'),
  askWhatsAppQuestion: z.boolean().default(false),
})

export const EventSchemaWhenCreating = EventSchema.partial({ eventId: true })

export type TEvent<
  KP extends TEventKPUnion = TEventKPUnion,
  C extends TEventConsentsUnion = TEventConsentsUnion,
  A extends TEventAttendanceUnion = TEventAttendanceUnion,
  F extends TEventFeesUnion = TEventFeesUnion,
> = Omit<z.infer<typeof EventSchema>, 'kp' | 'consents' | 'attendance' | 'fee'> & { kp: KP; consents: C; attendance: A; fee: F }

export type TEventWhenCreating = z.infer<typeof EventSchemaWhenCreating>
