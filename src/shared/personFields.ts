import dayjs from 'dayjs'
import relativeTime from 'dayjs/plugin/relativeTime.js'
import { getProperty } from 'dot-prop'
import { MRT_ColumnDef } from 'mantine-react-table'

import { TPersonResponse } from '../lambda/endpoints/event/manage/getEventBookings'
import { getAttendanceType } from './attendance/attendance'
import { getHealthStructureType } from './health/healthStructure'
import { getKPType } from './kp/kp'
import { TBooking } from './schemas/booking'
import { TEvent } from './schemas/event'
import { TRole } from './schemas/role'
import { TVillages } from './schemas/villages'
import { ageGroupFromPerson } from './woodcraft'

dayjs.extend(relativeTime)

export abstract class PersonField<T extends TEvent = TEvent> {
  event: TEvent
  villages?: TVillages
  abstract name: string
  enabledForDrive: (event: TEvent) => boolean = () => true
  enabled: (event: TEvent) => boolean = () => true
  abstract accessor: string | (({ p, b }: { p: TPersonResponse<T>; b: TBooking<T> }) => string | Date | boolean | number)
  hideByDefault: boolean = false
  filterVariant: 'text' | 'date-range' = 'text'
  Cell?: MRT_ColumnDef<{ p: TPersonResponse<T>; b: TBooking<T> }>['Cell']
  size: number = 100
  roles: TRole['role'][] = ['owner', 'manager', 'viewer', 'comms', 'finance']
  available: (roles: TRole[]) => boolean = (roles) => roles.some((role) => this.roles.includes(role.role) && role.eventId === this.event.eventId)
  titleForDrive: () => string = () => this.name
  valueForDrive: ({ p, b }: { p: TPersonResponse<T>; b: TBooking<T> }) => string = ({ p, b }) => {
    if (typeof this.accessor === 'function') {
      const v = this.accessor({ p, b })
      switch (typeof v) {
        case 'string':
          return v
        case 'boolean':
          return v.toString()
        case 'object':
          return v.toISOString()
        case 'number':
          return v.toString()
      }
    } else {
      const v = getProperty<{ p: TPersonResponse<T>; b: TBooking<T> }, string, string>({ p, b }, this.accessor, '')
      return v
    }
  }
  sortingFn?: MRT_ColumnDef<{ p: TPersonResponse<T>; b: TBooking<T> }>['sortingFn']

  constructor(event: TEvent, villages?: TVillages) {
    this.event = event
    this.villages = villages
  }

  personTableDef: () => MRT_ColumnDef<{ p: TPersonResponse<T>; b: TBooking<T> }> = () => {
    const def = {
      header: this.name,
      filterVariant: this.filterVariant,
      size: this.size,
      minSize: 20,
    } as MRT_ColumnDef<{ p: TPersonResponse<T>; b: TBooking<T> }>

    if (this.sortingFn) {
      def.sortingFn = this.sortingFn
    }

    if (typeof this.accessor === 'function') {
      def.accessorFn = this.accessor
      def.id = this.name
    } else {
      def.accessorKey = this.accessor
    }

    if (this.Cell) {
      def.Cell = this.Cell
    }

    return def
  }
}

class GUID extends PersonField {
  name = 'Person ID'
  accessor = 'p.personId'
  hideByDefault = true
}

class Name extends PersonField {
  name = 'Name'
  accessor = 'p.basic.name'
  size = 150
}

class Email extends PersonField {
  name = 'Email'
  accessor = 'p.basic.email'
  enabled = (event: TEvent) => event.allParticipantEmails
}

class Dob extends PersonField {
  name = 'DoB'
  accessor = ({ p, b }: { p: TPersonResponse; b: TBooking }) => new Date(p.basic.dob)
  hideByDefault = true
  filterVariant = 'date-range' as const
  Cell: MRT_ColumnDef<{ p: TPersonResponse; b: TBooking }>['Cell'] = ({ cell }) => cell.getValue<Date>().toLocaleDateString('en-GB')
  size: number = 100
}

class Age extends PersonField {
  name = 'Age Group'
  accessor = ({ p, b }: { p: TPersonResponse; b: TBooking }) => {
    const age = dayjs(this.event.endDate).diff(dayjs(p.basic.dob), 'year')
    const group = ageGroupFromPerson(this.event)(p)
    return group.toAgeGroupString()
  }
  size: number = 130
  sortingFn: MRT_ColumnDef<{ p: TPersonResponse; b: TBooking }>['sortingFn'] = (a, b, id) => {
    return new Date(a.original.p.basic.dob).getTime() - new Date(b.original.p.basic.dob).getTime()
  }
}

class Role extends PersonField {
  name = 'Role'
  accessor = ({ p }: { p: TPersonResponse }) => ('role' in p.basic ? p.basic.role || '' : '')
  enabled = (event: TEvent) => event.fee.feeStructure === 'vcamp'
}

class Medical extends PersonField {
  name = 'Medical'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p ? ('medical' in p.health && p.health.medical) || ('medicalConditions' in p.health ? p.health.medicalConditions : '') || '' : '')
}

class Accessibility extends PersonField {
  name = 'Accessibility'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalAccessibility', 'medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'accessibility' in p.health ? (p.health?.accessibility ?? '') : '')
}

class AccessibilityContactMe extends PersonField {
  name = 'Accessibility Contact Me'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalAccessibility', 'medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'contactMe' in p.health ? (p.health?.contactMe ? '✅' : '') : '')
}

class Medications extends PersonField {
  name = 'Medications Taken'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'medications' in p.health ? p.health.medications || '' : '')
}

/*
    new GPSurgeryName(event),
    new GPAddress(event),
    new GPPhoneNumber(event),
*/

class GPSurgeryName extends PersonField {
  name = 'GP Surgery Name'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'gpSurgeryName' in p.health ? p.health.gpSurgeryName || '' : '')
}

class GPAddress extends PersonField {
  name = 'GP Address'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'gpAddress' in p.health ? p.health.gpAddress || '' : '')
}

class GPPhoneNumber extends PersonField {
  name = 'GP Phone Number'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  enabled = (event: TEvent) => ['medicalFiftyYears'].includes(getHealthStructureType(event))
  accessor = ({ p }: { p: TPersonResponse }) => ('health' in p && 'gpPhoneNumber' in p.health ? p.health.gpPhoneNumber || '' : '')
}

class Created extends PersonField {
  name = 'Created'
  filterVariant = 'date-range' as const
  accessor = ({ p }: { p: TPersonResponse }) => new Date(p.createdAt!)
  Cell: MRT_ColumnDef<{ p: TPersonResponse; b: TBooking }>['Cell'] = ({ cell }) => dayjs(cell.getValue<Date>()).fromNow()
}

class Updated extends PersonField {
  name = 'Updated'
  filterVariant = 'date-range' as const
  accessor = ({ p }: { p: TPersonResponse }) => new Date(p.updatedAt!)
  Cell: MRT_ColumnDef<{ p: TPersonResponse; b: TBooking }>['Cell'] = ({ cell }) => dayjs(cell.getValue<Date>()).fromNow()
}

class BookedBy extends PersonField {
  name = 'Booked By'
  accessor = ({ p, b }: { p: TPersonResponse; b: TBooking }) => b.basic.name
}

class BookedByDistrict extends PersonField {
  name = 'District'
  enabled = (event: TEvent) => event.bigCampMode
  accessor = ({ p, b }: { p: TPersonResponse; b: TBooking }) => ('district' in b.basic ? b.basic.district || '' : '')
}

class Village extends PersonField {
  name = 'Village'
  private villageByUserId = new Map<string, string>()

  constructor(event: TEvent, villages?: TVillages) {
    super(event, villages)

    if (villages) {
      for (const village of villages.villages) {
        for (const userId of village.bookings) {
          this.villageByUserId.set(userId, village.name)
        }
      }
    }
  }

  enabled = (event: TEvent) => !!this.villages && this.villages.villages.length > 0
  accessor = ({ p, b }: { p: TPersonResponse; b: TBooking }) => this.villageByUserId.get(b.userId) || ''
}

const consentMap = (value: string | undefined): string => {
  if (value === 'Yes') return '✅'
  if (value === 'No') return '❌'
  return ''
}

class PhotoConsent extends PersonField {
  enabled: (event: TEvent) => boolean = (event) => event.consents.consentsStructure === 'vcamp' || event.consents.consentsStructure === 'photo'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  name = 'Photo Consent'
  accessor = ({ p }: { p: TPersonResponse }) => ('consents' in p ? consentMap(p.consents?.photo) : '')
}

class ActivityConsent extends PersonField {
  enabled: (event: TEvent) => boolean = (event) => event.consents.consentsStructure === 'vcamp'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  name = 'Activity Consent'
  accessor = ({ p }: { p: TPersonResponse }) => ('consents' in p && p.consents && 'activities' in p.consents ? consentMap(p.consents.activities) : '')
}

class RSEConsent extends PersonField {
  enabled: (event: TEvent) => boolean = (event) => event.consents.consentsStructure === 'vcamp'
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  name = 'RSE Consent'
  accessor = ({ p }: { p: TPersonResponse }) => ('consents' in p && p.consents && 'rse' in p.consents ? consentMap(p.consents.rse) : '')
}

class FirstAid extends PersonField {
  name = 'First Aid'
  enabled: (event: TEvent) => boolean = (event) => event.bigCampMode
  roles: TRole['role'][] = ['owner', 'manager', 'viewer']
  accessor = ({ p }: { p: TPersonResponse }) => (p.firstAid ? '✅' : '')
}

export class Current extends PersonField {
  name = 'Current'
  accessor = ({ p }: { p: TPersonResponse }) => !p.cancelled
}

export const personFields = <E extends TEvent>(event: E, villages?: TVillages): PersonField<E>[] => {
  const attendance = getAttendanceType(event)
  const kp = getKPType(event)
  return [
    new GUID(event),
    new Name(event),
    new BookedBy(event),
    new BookedByDistrict(event),
    new Village(event, villages),
    new Email(event),
    new Dob(event),
    new Age(event),
    new Role(event),
    ...kp.PersonFields(event),
    new Medical(event),
    new Accessibility(event),
    new AccessibilityContactMe(event),
    new Medications(event),
    new GPSurgeryName(event),
    new GPAddress(event),
    new GPPhoneNumber(event),
    ...attendance.PersonFields(event),
    new PhotoConsent(event),
    new ActivityConsent(event),
    new RSEConsent(event),
    new FirstAid(event),
    new Created(event),
    new Updated(event),
  ]
}
