import { Divider, Grid, Stack, Table, Text, Textarea, TextInput } from '@mantine/core'
import { useContext } from 'react'
import { useFormContext } from 'react-hook-form'

import { ReadOnlyContext } from '../../front/src/components/booking-form/readOnlyContext'
import { CustomCheckbox } from '../../front/src/components/custom-inputs/customCheckbox'
import { CustomSelect } from '../../front/src/components/custom-inputs/customSelect'
import { errorProps } from '../../front/src/utils'
import { TPersonResponse } from '../../lambda/endpoints/event/manage/getEventBookings'
import { PersonField } from '../personFields'
import { TBooking } from '../schemas/booking'
import { TEvent, TEventFiftyYearsKP } from '../schemas/event'
import { TPerson, TPersonFiftyYearsKPData } from '../schemas/person'
import { TRole } from '../schemas/role'
import { ageGroupFromPerson } from '../woodcraft'
import { fiftyYearsAllergenKeys, fiftyYearsAllergens, type FiftyYearsAllergen } from './fiftyYearsAllergens'
import { KPBasicOptions, KPPersonCardSection, KPStructure, ManageKPPageList } from './kp'

type FiftyYearsEvent = TEvent<TEventFiftyYearsKP>

const allergyText = (allergies: Partial<Record<FiftyYearsAllergen, boolean>> | undefined, other: string | undefined) => {
  // Support older data when rendering history or other responses that bypass DB getters.
  return [...fiftyYearsAllergenKeys.filter((key) => allergies?.[key]).map((key) => fiftyYearsAllergens[key]), ...(other?.trim() ? [`Other: ${other.trim()}`] : [])].join(', ')
}

export class FiftyYearsKP implements KPStructure<TEventFiftyYearsKP> {
  typeName = 'fiftyYears' as const

  PersonFormSection: React.FC<{ index: number }> = ({ index }) => {
    const readOnly = useContext(ReadOnlyContext)
    const { register, formState } = useFormContext<TBooking<FiftyYearsEvent>>()
    const e = errorProps(formState.errors)

    const TypedBox = CustomCheckbox<TBooking<FiftyYearsEvent>>

    return (
      <>
        <Grid.Col span={12}>
          <Divider my="xs" label="Dietary Requirements" labelPosition="center" />
          <CustomSelect disabled={readOnly} required label="Diet" id={`person-diet-${index}`} name={`people.${index}.kp.diet`} data={KPBasicOptions.map((d) => ({ value: d, label: d }))} />
        </Grid.Col>

        <Grid.Col span={12}>
          <Text mt={16} size="sm">
            <b>Dietary Requirements:</b> Please include any known allergies even if the diet you have selected would exclude them:
          </Text>
        </Grid.Col>

        <Grid.Col span={12}>
          <Text size="sm" fw={500}>Do you have a serious/airborne allergy to:</Text>
          <Text size="xs" c="dimmed">This impacts kitchen space and food allowed on site.</Text>
          <Grid mt="xs">
            {fiftyYearsAllergenKeys.map((key) => (
              <Grid.Col key={key} span={{ base: 6, xs: 4, sm: 3 }}>
                <TypedBox name={`people.${index}.kp.seriousAllergies.${key}`} label={fiftyYearsAllergens[key]} disabled={readOnly} />
              </Grid.Col>
            ))}
          </Grid>
          <TextInput disabled={readOnly} label="Other serious/airborne allergies" {...register(`people.${index}.kp.seriousAllergiesOther`)} {...e(`people.${index}.kp.seriousAllergiesOther`)} mt="sm" />
        </Grid.Col>
        <Grid.Col span={12}>
          <Text size="sm" fw={500}>Do you have an allergy/intolerance to:</Text>
          <Text size="xs" c="dimmed">This impacts what you can eat personally. Select all that apply, including allergies excluded by your chosen diet.</Text>
          <Stack gap="xs" mt="xs">
            {fiftyYearsAllergenKeys.map((key) => (
              <TypedBox key={key} name={`people.${index}.kp.allergies.${key}`} label={fiftyYearsAllergens[key]} disabled={readOnly} />
            ))}
          </Stack>
          <TextInput disabled={readOnly} label="Other allergies/intolerances" {...register(`people.${index}.kp.allergiesOther`)} {...e(`people.${index}.kp.allergiesOther`)} mt="sm" />
          <Textarea
            disabled={readOnly}
            label="Preferences (food you especially like or don't like)"
            {...register(`people.${index}.kp.preferences`)}
            {...e(`people.${index}.kp.preferences`)}
            autosize
            minRows={2}
            mt="md"
          />
          <TypedBox disabled={readOnly} label="I am complicated please talk to me about food" name={`people.${index}.kp.contactMe`} mt="md" />
        </Grid.Col>
      </>
    )
  }

  ManageKPPageList: ManageKPPageList<TEventFiftyYearsKP> = ({ event, campers }) => {
    const ageFn = ageGroupFromPerson(event)
    const people = (campers as TPerson<TEvent<TEventFiftyYearsKP>>[]).filter(
      ({ kp }) => allergyText(kp.seriousAllergies, kp.seriousAllergiesOther) || allergyText(kp.allergies, kp.allergiesOther) || kp.preferences || kp.contactMe,
    )

    return (
      <Table mt={16} striped>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Name</Table.Th>
            <Table.Th>Age</Table.Th>
            <Table.Th>Serious/airborne allergies</Table.Th>
            <Table.Th>Allergies/intolerances</Table.Th>
            <Table.Th>Preferences</Table.Th>
            <Table.Th>Contact me</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {people.map((person) => (
            <Table.Tr key={person.personId}>
              <Table.Td>{person.basic.name}</Table.Td>
              <Table.Td>{ageFn(person).toAgeGroupString()}</Table.Td>
              <Table.Td>{allergyText(person.kp.seriousAllergies, person.kp.seriousAllergiesOther)}</Table.Td>
              <Table.Td>{allergyText(person.kp.allergies, person.kp.allergiesOther)}</Table.Td>
              <Table.Td>{person.kp.preferences}</Table.Td>
              <Table.Td>{person.kp.contactMe ? 'Yes' : ''}</Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    )
  }

  PersonCardSection: KPPersonCardSection<TEventFiftyYearsKP> = ({ person }) => {
    const serious = allergyText(person.kp.seriousAllergies, person.kp.seriousAllergiesOther)
    const allergies = allergyText(person.kp.allergies, person.kp.allergiesOther)
    return (
      <>
        <Text>
          <b>Diet:</b> {person.kp.diet}
        </Text>
        {serious && (
          <Text>
            <b>Serious/airborne allergies:</b> {serious}
          </Text>
        )}
        {allergies && (
          <Text>
            <b>Allergies/intolerances:</b> {allergies}
          </Text>
        )}
        {person.kp.preferences && (
          <Text>
            <b>Preferences:</b> {person.kp.preferences}
          </Text>
        )}
        {person.kp.contactMe && (
          <Text>
            <b>Contact me:</b> Yes
          </Text>
        )}
      </>
    )
  }

  PersonFields = (event: FiftyYearsEvent): PersonField<FiftyYearsEvent>[] => {
    class KPField extends PersonField<FiftyYearsEvent> {
      roles: TRole['role'][] = ['owner', 'manager', 'viewer']
      constructor(
        name: string,
        private value: (kp: TPersonFiftyYearsKPData) => string | boolean,
      ) {
        super(event)
        this.name = name
      }
      name: string
      accessor = ({ p }: { p: TPersonResponse<FiftyYearsEvent> }) => ('kp' in p ? this.value(p.kp) : '')
    }
    return [
      new KPField('Diet', (kp) => kp.diet),
      new KPField('Serious/airborne allergies', (kp) => allergyText(kp.seriousAllergies, kp.seriousAllergiesOther)),
      new KPField('Allergies/intolerances', (kp) => allergyText(kp.allergies, kp.allergiesOther)),
      new KPField('Diet Preferences', (kp) => kp.preferences || ''),
      new KPField('Diet Contact Me', (kp) => kp.contactMe || false),
    ]
  }
}
