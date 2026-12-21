import { Divider, Grid, Text, Textarea } from '@mantine/core'
import { useContext } from 'react'
import { useFormContext } from 'react-hook-form'
import { z } from 'zod/v4'

import { BookingSchemaForType } from '../schemas/booking'
import { errorProps } from '../../front/src/utils'
import { CustomCheckbox } from '../../front/src/components/custom-inputs/customCheckbox'
import { ReadOnlyContext } from '../../front/src/components/booking-form/readOnlyContext'
import { HealthStructure } from './healthStructure'

export class MedicalAccessibilityHealth implements HealthStructure {
  typeName: 'medicalAccessibility' = 'medicalAccessibility'

  PersonFormSection: React.FC<{ index: number }> = ({ index }) => {
    const readOnly = useContext(ReadOnlyContext)
    const { register, formState } = useFormContext<z.infer<typeof BookingSchemaForType>>()
    const e = errorProps(formState.errors)

    return (
      <Grid.Col span={12}>
        <Divider my="xs" label="Medical & Accessbility" labelPosition="center" />
        <Textarea
          disabled={readOnly}
          autoComplete={`section-person-${index} health-medical`}
          id={`person-health-medical-${index}`}
          data-form-type="other"
          label="Details of relevant medical conditions, medication taken or addtional needs"
          {...register(`people.${index}.health.medical` as const)}
          {...e(`people.${index}.health.medical`)}
          autosize
          minRows={2}
        />
        <Text size="sm" mt={16}>
          Please provide us with details of any accessibility requirements, this may include mobility issues, a requirement for power or other access requirements.
        </Text>
        <Textarea
          disabled={readOnly}
          mt={16}
          autoComplete={`section-person-${index} health-accessibility`}
          id={`person-health-accessibility-${index}`}
          data-form-type="other"
          label="Accessibility requirements"
          {...register(`people.${index}.health.accessibility` as const)}
          {...e(`people.${index}.health.accessibility`)}
          autosize
          minRows={2}
        />
        <CustomCheckbox
          disabled={readOnly}
          mt={16}
          label="I would like to talk to the accessibility team about my accessibility requirements"
          id={`person-health-contactme-${index}`}
          name={`people.${index}.health.contactMe`}
          m={4}
        />
      </Grid.Col>
    )
  }
}
