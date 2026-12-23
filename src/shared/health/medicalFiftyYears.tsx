import { Divider, Grid, TextInput, Textarea } from '@mantine/core'
import { useContext } from 'react'
import { useFormContext, useWatch } from 'react-hook-form'
import { z } from 'zod/v4'

import { ReadOnlyContext } from '../../front/src/components/booking-form/readOnlyContext'
import { CustomCheckbox } from '../../front/src/components/custom-inputs/customCheckbox'
import { errorProps } from '../../front/src/utils'
import { BookingSchemaForType } from '../schemas/booking'
import { HealthStructure } from './healthStructure'

export class MedicalFiftyYearsHealth implements HealthStructure {
  typeName: 'medicalFiftyYears' = 'medicalFiftyYears'

  PersonFormSection: React.FC<{ index: number }> = ({ index }) => {
    const readOnly = useContext(ReadOnlyContext)
    const { register, control, formState } = useFormContext<z.infer<typeof BookingSchemaForType>>()
    const e = errorProps(formState.errors)

    return (
      <Grid.Col span={12}>
        <Divider my="xs" label="Accessibility" labelPosition="center" />
        <Textarea
          disabled={readOnly}
          label="Accessibility requirements"
          autoComplete={`section-person-${index} health-accessibility`}
          id={`person-health-accessibility-${index}`}
          {...register(`people.${index}.health.accessibility` as const)}
          {...e(`people.${index}.health.accessibility`)}
          autosize
          minRows={2}
        />
        <CustomCheckbox
          disabled={readOnly}
          mt={12}
          label="I would like to talk to the accessibility team about my accessibility requirements"
          id={`person-health-contactme-${index}`}
          name={`people.${index}.health.contactMe`}
          control={control}
        />

        <Divider my="md" label="Medical Information" labelPosition="center" />
        <Textarea
          disabled={readOnly}
          label="Medical Conditions"
          autoComplete={`section-person-${index} health-medical-conditions`}
          id={`person-health-medical-conditions-${index}`}
          {...register(`people.${index}.health.medicalConditions` as const)}
          {...e(`people.${index}.health.medicalConditions`)}
          autosize
          minRows={2}
        />
        <Textarea
          disabled={readOnly}
          mt={12}
          label="Medications Taken"
          autoComplete={`section-person-${index} health-medications`}
          id={`person-health-medications-${index}`}
          {...register(`people.${index}.health.medications` as const)}
          {...e(`people.${index}.health.medications`)}
          autosize
          minRows={2}
        />
        <TextInput
          disabled={readOnly}
          mt={12}
          label="GP Surgery Name"
          autoComplete={`section-person-${index} health-gp-surgery-name`}
          id={`person-health-gp-surgery-name-${index}`}
          {...register(`people.${index}.health.gpSurgeryName` as const)}
          {...e(`people.${index}.health.gpSurgeryName`)}
          required
        />
        <Textarea
          disabled={readOnly}
          mt={12}
          label="GP Address"
          autoComplete={`section-person-${index} health-gp-address`}
          id={`person-health-gp-address-${index}`}
          {...register(`people.${index}.health.gpAddress` as const)}
          {...e(`people.${index}.health.gpAddress`)}
          autosize
          minRows={2}
          required
        />
        <TextInput
          disabled={readOnly}
          mt={12}
          label="GP Phone Number"
          autoComplete={`section-person-${index} health-gp-phone`}
          id={`person-health-gp-phone-${index}`}
          {...register(`people.${index}.health.gpPhoneNumber` as const)}
          {...e(`people.${index}.health.gpPhoneNumber`)}
          required
        />
      </Grid.Col>
    )
  }
}
