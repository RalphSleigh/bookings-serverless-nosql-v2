import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { Entity, Service } from 'electrodb'
import { v7 as uuidv7 } from 'uuid'
import { KPBasicOptions } from '../shared/kp/kp'
import { fiftyYearsAllergenKeys, type FiftyYearsAllergen } from '../shared/kp/fiftyYearsAllergens'
import { am_in_lambda } from './utils'

const dynamodbClientOptions = am_in_lambda() ? { region: 'eu-west-2' } : { region: 'eu-west-2', endpoint: 'http://localhost:8000' }
const client = new DynamoDBClient(dynamodbClientOptions)

const table = 'Bookings'

export const DBUser = new Entity(
  {
    model: {
      entity: 'user',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      userId: {
        type: 'string',
        required: true,
        default: () => uuidv7(),
      },
      sub: {
        type: 'string',
        required: true,
      },
      name: {
        type: 'string',
        required: true,
      },
      email: {
        type: 'string',
        required: true,
      },
      avatar: {
        type: 'string',
      },
      isWoodcraft: {
        type: 'boolean',
        required: true,
      },
      isGroupAccount: {
        type: 'boolean',
        required: true,
      },
      preferences: {
        type: 'map',
        properties: {
          emailNopeList: {
            type: 'list',
            items: {
              type: 'string',
            },
          },
          driveSyncList: {
            type: 'list',
            items: {
              type: 'string',
            },
          },
        },
      },
    },
    indexes: {
      bySub: {
        pk: {
          field: 'pk',
          composite: [],
        },
        sk: {
          field: 'sk',
          composite: ['sub'],
        },
      },
      byUserId: {
        collection: 'userWithRoles',
        index: 'gsi1pk-gsi1sk-index',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: [],
        },
      },
    },
  },
  { client, table },
)

export const DBRole = new Entity(
  {
    model: {
      entity: 'role',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      roleId: {
        type: 'string',
        required: true,
        default: () => uuidv7(),
      },
      userId: {
        type: 'string',
        required: true,
      },
      role: {
        type: ['admin', 'owner', 'manager', 'viewer', 'comms', 'finance', 'amend'] as const,
        required: true,
      },
      eventId: {
        type: 'string',
        required: true,
        default: 'global',
      },
    },
    indexes: {
      natural: {
        pk: {
          field: 'pk',
          composite: [],
        },
        sk: {
          field: 'sk',
          composite: ['eventId', 'roleId'],
        },
      },
      byUserId: {
        index: 'gsi1pk-gsi1sk-index',
        collection: 'userWithRoles',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: [],
        },
      },
    },
  },
  { client, table },
)

export const DBEvent = new Entity(
  {
    model: {
      entity: 'event',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      eventId: {
        type: 'string',
        required: true,
        default: () => uuidv7(),
      },
      deleted: {
        type: 'boolean',
        required: true,
        default: false,
      },
      name: {
        type: 'string',
        required: true,
      },
      description: {
        type: 'string',
      },
      startDate: {
        type: 'string',
        required: true,
      },
      endDate: {
        type: 'string',
        required: true,
      },
      bookingDeadline: {
        type: 'string',
        required: true,
      },
      fee: {
        type: 'map',
        required: true,
        properties: {
          feeStructure: {
            type: ['free', 'ealing', 'ealing2026', 'vcamp', 'ealing2026options', 'fiftyYears'] as const,
            required: true,
          },
          bands: {
            type: 'list',
            items: {
              type: 'map',
              properties: {
                name: { type: 'string', required: true },
                a: { type: 'number', required: true },
                b: { type: 'number', required: true },
              },
            },
          },
          ealingData: {
            type: 'map',
            properties: {
              accompanied: {
                type: 'number',
                required: true,
              },
              unaccompanied: {
                type: 'number',
                required: true,
              },
              accompaniedDiscount: {
                type: 'number',
                required: true,
              },
              unaccompaniedDiscount: {
                type: 'number',
                required: true,
              },
              paymentInstructions: {
                type: 'string',
                required: true,
              },
            },
          },
          ealingData2026: {
            type: 'map',
            properties: {
              adult: {
                type: 'number',
                required: true,
              },
              child: {
                type: 'number',
                required: true,
              },
              adultDiscount: {
                type: 'number',
                required: true,
              },
              childDiscount: {
                type: 'number',
                required: true,
              },
              paymentInstructions: {
                type: 'string',
                required: true,
              },
            },
          },
          ealingData2026options: {
            type: 'map',
            properties: {
              options: {
                type: 'list',
                items: {
                  type: 'map',
                  properties: {
                    adult: {
                      type: 'number',
                      required: true,
                    },
                    child: {
                      type: 'number',
                      required: true,
                    },
                    adultDiscount: {
                      type: 'number',
                      required: true,
                    },
                    childDiscount: {
                      type: 'number',
                      required: true,
                    },
                  },
                },
              },
              paymentInstructions: {
                type: 'string',
                required: true,
              },
            },
          },
          participant: {
            type: 'map',
            properties: {
              a: {
                type: 'number',
                required: true,
              },
              b: {
                type: 'number',
                required: true,
              },
            },
          },
          volunteer: {
            type: 'map',
            properties: {
              a: {
                type: 'number',
                required: true,
              },
              b: {
                type: 'number',
                required: true,
              },
            },
          },
        },
      },
      kp: {
        type: 'map',
        properties: {
          kpStructure: {
            type: ['basic', 'large', 'fiftyYears'] as const,
            required: true,
          },
        },
      },
      consents: {
        type: 'map',
        properties: {
          consentsStructure: {
            type: ['none', 'photo', 'vcamp'] as const,
            required: true,
          },
        },
      },
      attendance: {
        type: 'map',
        properties: {
          attendanceStructure: {
            type: ['whole', 'freechoice', 'options'] as const,
            required: true,
          },
          attendanceOptions: {
            type: 'list',
            items: {
              type: 'map',
              properties: {
                option: {
                  type: 'string',
                  required: true,
                },
              },
            },
            required: false,
          },
        },
      },
      healthStructure: {
        type: ['medical', 'medicalAccessibility', 'medicalFiftyYears'] as const,
        required: true,
        default: 'medical',
      },
      emailSubjectTag: {
        type: 'string',
        required: true,
      },
      replyTo: {
        type: 'string',
        required: true,
      },
      bigCampMode: {
        type: 'boolean',
        required: true,
      },
      showDistrictInput: {
        type: 'boolean',
        required: true,
        default: false,
      },
      requireWoodcraftMfaForRoles: {
        type: 'boolean',
        required: true,
        default: false,
      },
      askWhatsAppQuestion: {
        type: 'boolean',
        required: true,
        default: false,
      },
      organisations: {
        type: 'boolean',
        required: true,
        default: false,
      },
      applicationsRequired: {
        type: 'boolean',
        required: true,
      },
      allParticipantEmails: {
        type: 'boolean',
        required: true,
      },
      howDidYouHear: {
        type: 'boolean',
        required: true,
      },
      customQuestions: {
        type: 'list',
        items: {
          type: 'map',
          properties: {
            questionType: {
              type: ['yesnochoice', 'text', 'longtext'] as const,
              required: true,
            },
            questionLabel: {
              type: 'string',
              required: true,
            },
          },
        },
      },
      emailTemplates: {
        type: ['default', 'vcamp'] as const,
        required: true,
        default: 'default',
      },
      dobInput: {
        type: ['date', 'dropdown'] as const,
        required: true,
        default: 'date',
      },
      u16Policy: {
        type: ['allow', 'withO18'] as const,
        required: true,
        default: 'allow',
      }
    },
    indexes: {
      natural: {
        pk: {
          field: 'pk',
          composite: [],
        },
        sk: {
          field: 'sk',
          composite: ['eventId'],
        },
      },
    },
  },
  { client, table },
)

const BookingAttributes = {
  userId: {
    type: 'string',
    required: true,
  },
  eventId: {
    type: 'string',
    required: true,
  },
  cancelled: {
    type: 'boolean',
    required: true,
    default: false,
  },
  basic: {
    type: 'map',
    properties: {
      name: { type: 'string', required: true },
      email: { type: 'string', required: true },
      telephone: { type: 'string', required: true },
      organisation: { type: 'string' },
      district: { type: 'string' },
      type: {
        type: ['individual', 'group'] as const,
      },
      emergencyName: { type: 'string' },
      emergencyTelephone: { type: 'string' },
      emergencyRelationship: { type: 'string' },
      feeBand: { type: 'string' },
    },
  },
  extraContacts: {
    type: 'list',
    items: {
      type: 'map',
      properties: {
        name: { type: 'string', required: true },
        email: { type: 'string', required: true },
      },
    },
  },
  camping: {
    type: 'map',
    properties: {
      who: { type: 'string' },
      equipment: { type: 'string' },
      accessibility: { type: 'string' },
    },
  },
  other: {
    type: 'map',
    properties: {
      anythingElse: {
        type: 'string',
        required: false,
      },
      whatsApp: {
        type: ['yes', 'no'] as const,
        required: false,
      },
      shuttle: {
        type: ['yes', 'no', 'maybe'] as const,
        required: false,
      },
    },
  },
} as const

export const DBBooking = new Entity(
  {
    model: {
      entity: 'booking',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      ...BookingAttributes,
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
      updatedAt: {
        type: 'number',
        watch: '*',
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'booking',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['userId'],
        },
      },
      byUserId: {
        collection: 'bookingByUserId',
        index: 'gsi1pk-gsi1sk-index',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId'],
        },
      },
    },
  },
  { client, table },
)

export const DBBookingHistory = new Entity(
  {
    model: {
      entity: 'bookingHistory',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      userId: {
        type: 'string',
        required: true,
      },
      eventId: {
        type: 'string',
        required: true,
      },
      versions: {
        required: true,
        type: 'list',
        items: {
          type: 'map',
          properties: {
            ...BookingAttributes,
            createdAt: {
              type: 'number',
              readOnly: true,
              required: true,
            },
            updatedAt: {
              type: 'number',
              readOnly: true,
              required: true,
            },
          },
        },
      },
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
      updatedAt: {
        type: 'number',
        watch: '*',
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'bookingHistory',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['userId'],
        },
      },
      byUserId: {
        index: 'gsi1pk-gsi1sk-index',
        collection: 'bookingHistoryByUserId',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId'],
        },
      },
    },
  },
  { client, table },
)

const fiftyYearsAllergyProperties = Object.fromEntries(fiftyYearsAllergenKeys.map((key) => [key, { type: 'boolean' as const }])) as Record<FiftyYearsAllergen, { readonly type: 'boolean' }>
const allergyFlagsAttribute = () => ({
  type: 'map' as const,
  properties: fiftyYearsAllergyProperties,
})

const PersonAttributes = {
  personId: {
    type: 'string',
    required: true,
    default: () => uuidv7(),
  },
  userId: {
    type: 'string',
    required: true,
  },
  eventId: {
    type: 'string',
    required: true,
  },
  cancelled: {
    type: 'boolean',
    required: true,
    default: false,
  },
  basic: {
    type: 'map',
    properties: {
      name: { type: 'string', required: true },
      dob: { type: 'string', required: true },
      email: { type: 'string' },
      role: { type: ['volunteer', 'participant'] as const },
    },
  },
  attendance: {
    type: 'map',
    properties: {
      bitMask: { type: 'number' },
      option: { type: 'string' },
      // No properties for whole attendance
    },
  },
  kp: {
    type: 'map',
    properties: {
      diet: { type: KPBasicOptions, required: true },
      details: { type: 'string' },
      preferences: { type: 'string' },
      seriousAllergies: allergyFlagsAttribute(),
      seriousAllergiesOther: { type: 'string' },
      allergies: allergyFlagsAttribute(),
      allergiesOther: { type: 'string' },
      nut: { type: 'boolean' },
      gluten: { type: 'boolean' },
      soya: { type: 'boolean' },
      dairy: { type: 'boolean' },
      egg: { type: 'boolean' },
      pork: { type: 'boolean' },
      chickpea: { type: 'boolean' },
      diabetic: { type: 'boolean' },
      contactMe: { type: 'boolean' },
    },
  },
  health: {
    type: 'map',
    properties: {
      medical: { type: 'string' },
      accessibility: { type: 'string' },
      contactMe: { type: 'boolean' },
      medicalConditions: { type: 'string' },
      medications: { type: 'string' },
      gpSurgeryName: { type: 'string' },
      gpAddress: { type: 'string' },
      gpPhoneNumber: { type: 'string' },
    },
  },
  consents: {
    type: 'map',
    properties: {
      photo: { type: ['Yes', 'No'] as const },
      rse: { type: ['Yes', 'No'] as const },
      activities: { type: ['Yes', 'No'] as const },
      firstAid: { type: ['Yes', 'No'] as const }
    },
  },
  firstAid: { type: 'boolean', default: false },
} as const

export const DBPerson = new Entity(
  {
    model: {
      entity: 'person',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      ...PersonAttributes,
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
      updatedAt: {
        type: 'number',
        watch: '*',
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'booking',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['userId', 'personId'],
        },
      },
      byUserId: {
        collection: 'bookingByUserId',
        index: 'gsi1pk-gsi1sk-index',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId', 'personId'],
        },
      },
    },
  },
  { client, table },
)

export const DBPersonHistory = new Entity(
  {
    model: {
      entity: 'personHistory',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      personId: {
        type: 'string',
        required: true,
      },
      userId: {
        type: 'string',
        required: true,
      },
      eventId: {
        type: 'string',
        required: true,
      },
      versions: {
        required: true,
        type: 'list',
        items: {
          type: 'map',
          properties: {
            ...PersonAttributes,
            createdAt: {
              type: 'number',
              readOnly: true,
              required: true,
            },
            updatedAt: {
              type: 'number',
              readOnly: true,
              required: true,
            },
          },
        },
      },
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
      updatedAt: {
        type: 'number',
        watch: '*',
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'bookingHistory',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['userId', 'personId'],
        },
      },
      byUserId: {
        collection: 'bookingHistoryByUserId',
        index: 'gsi1pk-gsi1sk-index',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId', 'personId'],
        },
      },
    },
  },
  { client, table },
)

const FeeAttributes = {
  feeId: {
    type: 'string',
    required: true,
    default: () => uuidv7(),
  },
  type: {
    type: ['payment', 'adjustment'] as const,
  },
  userId: {
    type: 'string',
    required: true,
  },
  eventId: {
    type: 'string',
    required: true,
  },
  amount: {
    type: 'number',
    required: true,
  },
  note: {
    type: 'string',
  },
} as const

export const DBFee = new Entity(
  {
    model: {
      entity: 'fee',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      ...FeeAttributes,
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'fee',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['feeId'],
        },
      },
      byUserId: {
        collection: 'bookingByUserId',
        index: 'gsi1pk-gsi1sk-index',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId', 'feeId'],
        },
      },
    },
  },
  { client, table },
)

export const DBApplication = new Entity(
  {
    model: {
      entity: 'application',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      eventId: {
        type: 'string',
        required: true,
      },
      userId: {
        type: 'string',
        required: true,
      },
      status: {
        type: ['pending', 'approved', 'declined'] as const,
        required: true,
        default: 'pending',
      },
      type: {
        type: ['individual', 'group'] as const,
        required: true,
      },
      name: {
        type: 'string',
        required: true,
      },
      email: {
        type: 'string',
        required: true,
      },
      district: {
        type: 'string',
        required: false,
      },
      minPredicted: {
        type: 'number',
        required: true,
      },
      maxPredicted: {
        type: 'number',
        required: true,
      },
      createdAt: {
        type: 'number',
        readOnly: true,
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
      updatedAt: {
        type: 'number',
        watch: '*',
        required: true,
        default: () => Date.now(),
        set: () => Date.now(),
      },
    },
    indexes: {
      natural: {
        collection: 'application',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['userId'],
        },
      },
      byUserId: {
        collection: 'bookingByUserId',
        index: 'gsi1pk-gsi1sk-index',
        type: 'clustered',
        pk: {
          field: 'gsi1pk',
          composite: ['userId'],
        },
        sk: {
          field: 'gsi1sk',
          composite: ['eventId'],
        },
      },
    },
  },
  { client, table },
)

export const DBVillage = new Entity(
  {
    model: {
      entity: 'village',
      version: '1',
      service: 'bookings',
    },
    attributes: {
      eventId: {
        type: 'string',
        required: true,
      },
      villages: {
        type: 'list',
        required: true,
        items: {
          type: 'map',
          properties: {
            id: { type: 'string', required: true },
            name: { type: 'string', required: true },
            bookings: {
              type: 'list',
              items: {
                type: 'string',
              },
              required: true,
            },
          },
        },
      },
    },
    indexes: {
      natural: {
        collection: 'booking',
        type: 'clustered',
        pk: {
          field: 'pk',
          composite: ['eventId'],
        },
        sk: {
          field: 'sk',
          composite: ['eventId'],
        },
      },
    },
  },
  { client, table },
)

export const DB = new Service({
  user: DBUser,
  role: DBRole,
  booking: DBBooking,
  bookingHistory: DBBookingHistory,
  person: DBPerson,
  personHistory: DBPersonHistory,
  fee: DBFee,
  application: DBApplication,
  villages: DBVillage,
})
