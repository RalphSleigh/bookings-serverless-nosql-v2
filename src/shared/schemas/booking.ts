import dayjs from 'dayjs'
import { PartialDeep } from 'type-fest'
import { z, ZodType } from 'zod/v4'

import { TEvent } from './event'
import { PersonSchema, PersonSchemaForClient, PersonSchemaForType, PersonSchemaForTypeClient, TPerson, TPersonKPData } from './person'

//Basic Information/Contact Details

const basicAll = z.object({
  name: z.string().nonempty(),
  email: z.email(),
  telephone: z.string().nonempty(),
  district: z.string().optional(),
  feeBand: z.enum(['0', '1', '2', '3']).optional(),
})

const basicSmall = basicAll.extend({
  emergencyName: z.string().nonempty().default(''),
  emergencyTelephone: z.string().nonempty().default(''),
  emergencyRelationship: z.string().nonempty().default(''),
})

const basicBigIndividual = basicAll.extend({
  emergencyName: z.string().nonempty().default(''),
  emergencyTelephone: z.string().nonempty().default(''),
  emergencyRelationship: z.string().nonempty().default(''),
})

const basicBigIndividualWithOrg = basicBigIndividual.extend({
  organisation: z.string().nonempty(),
})

const basicBigGroup = basicAll
const basicBigGroupDistrictRequired = basicBigGroup.extend({ district: z.string().nonempty() })

const basicBigGroupWithOrg = basicBigGroup.extend({
  organisation: z.string().nonempty(),
})

const basicBigNoOrg = z.discriminatedUnion('type', [basicBigIndividual.extend({ type: z.literal('individual') }), basicBigGroup.extend({ type: z.literal('group') })])
const basicBigWithOrg = z.discriminatedUnion('type', [basicBigIndividualWithOrg.extend({ type: z.literal('individual') }), basicBigGroupWithOrg.extend({ type: z.literal('group') })])

const basicBigForType = basicBigWithOrg.or(basicBigNoOrg)
const basicBigNoOrgDistrictRequired = z.discriminatedUnion('type', [basicBigIndividual.extend({ type: z.literal('individual') }), basicBigGroupDistrictRequired.extend({ type: z.literal('group') })])
const basicBigWithOrgDistrictRequired = z.discriminatedUnion('type', [
  basicBigIndividualWithOrg.extend({ type: z.literal('individual') }),
  basicBigGroupDistrictRequired.extend({ type: z.literal('group'), organisation: z.string().nonempty() }),
])
// Extra Contacts

const extraContact = z.object({
  name: z.string().nonempty(),
  email: z.email(),
})

// Camping

const campingBig = z.object({
  who: z.string().optional(),
  equipment: z.string().optional(),
  accessibility: z.string().optional(),
})

const campingSmall = z.undefined().optional()

// Other Stuff

const otherBig = z.object({
  anythingElse: z.string().optional(),
  shuttle: z.enum(['yes', 'no', 'maybe']),
})

const otherSmall = z.object({
  anythingElse: z.string().optional(),
  whatsApp: z.enum(['yes', 'no']),
})

const otherSmallWithoutWhatsApp = z.object({
  anythingElse: z.string().optional(),
})

//Schemas used for types, these don't depend on the event, but are used for type checking:

export const BookingSchemaForType = z.object({
  userId: z.uuidv7(),
  eventId: z.uuidv7(),
  cancelled: z.boolean().default(false),
  basic: basicSmall.or(basicBigForType),
  extraContacts: z.array(extraContact).optional(),
  people: z.array(PersonSchemaForTypeClient).min(1),
  camping: campingBig.or(campingSmall),
  other: otherBig.or(otherSmall).or(otherSmallWithoutWhatsApp),
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
})

export type TBookingForType = z.infer<typeof BookingSchemaForType>

export const BookingSchemaForTypeBasicSmall = BookingSchemaForType.extend({
  basic: basicSmall,
})

export const BookingSchemaForTypeBasicBig = BookingSchemaForType.extend({
  basic: basicBigForType,
})

export const BookingSchemaForTypeBasicBigGroup = BookingSchemaForType.extend({
  basic: basicBigGroup.and(z.object({ organisation: z.string().optional() })),
})

export type TBookingSchemaForTypeBasicSmall = z.infer<typeof BookingSchemaForTypeBasicSmall>
export type TBookingSchemaForTypeBasicBig = z.infer<typeof BookingSchemaForTypeBasicBig>
export type TBookingSchemaForTypeBasicBigGroup = z.infer<typeof BookingSchemaForTypeBasicBigGroup>

export type TBooking<Event extends TEvent = TEvent> = z.infer<typeof BookingSchemaForType> & { people: TPerson<Event>[] }

export type PartialBookingType = PartialDeep<TBookingForType, { recurseIntoArrays: true }>

// Main Booking Schema, which is used for validation, depends on the event

const under16PolicyRefine = (event: TEvent) =>
  z.superRefine<z.infer<typeof BookingSchemaForType>>((booking, ctx) => {
    if (event.u16Policy == 'allow') return
    const startdate = dayjs(event.startDate)

    const hasOver18 = booking.people.some((person) => dayjs(person.basic.dob).add(18, 'year').isBefore(startdate))
    const hasUnder16 = booking.people.some((person) => dayjs(person.basic.dob).add(16, 'year').isAfter(startdate))

    if (hasUnder16 && !hasOver18) {
      ctx.addIssue({
        code: 'custom',
        message: `Booking contains under 16s without any over 18s`,
        path: ['people'],
      })
    }
  })

const feeBandRefine = (event: TEvent) =>
  z.superRefine<z.infer<typeof BookingSchemaForType>>((booking, ctx) => {
    if (event.fee.feeStructure === 'fiftyYears' && booking.basic.feeBand === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'Please select a fee band',
        path: ['feeBand'],
      })
    }
  })

const BaseBookingSchema = (event: TEvent) =>
  //@ts-expect-error TypeScript cannot infer the correct type for the dynamic schema based on event properties
  z.object({
    userId: z.uuidv7(),
    eventId: z.uuidv7(),
    cancelled: z.boolean().default(false),
    basic: event.bigCampMode
      ? event.organisations
        ? event.showDistrictInput
          ? basicBigWithOrgDistrictRequired
          : basicBigWithOrg
        : event.showDistrictInput
          ? basicBigNoOrgDistrictRequired
          : basicBigNoOrg
      : basicSmall,
    extraContacts: z.array(extraContact).optional(),
    camping: event.bigCampMode ? campingBig : campingSmall,
    other: event.bigCampMode ? otherBig : event.askWhatsAppQuestion ? otherSmall : otherSmallWithoutWhatsApp,
    createdAt: z.number().optional(),
    updatedAt: z.number().optional(),
  }) as typeof BookingSchemaForType

export const BookingSchema = (event: TEvent) => {
  let schema = BaseBookingSchema(event)
  schema = schema.extend({
    people: z.array(PersonSchema(event)).min(1),
  })
  schema = schema.check(under16PolicyRefine(event))
  schema = schema.check(feeBandRefine(event))
  return schema
}

export const BookingSchemaForClient = (event: TEvent) => {
  let schema = BaseBookingSchema(event)
  schema = schema.extend({
    people: z.array(PersonSchemaForClient(event)).min(1),
  })
  schema = schema.check(under16PolicyRefine(event))
  schema = schema.check(feeBandRefine(event))
  return schema
}
