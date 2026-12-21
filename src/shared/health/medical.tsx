import { Grid, Textarea } from '@mantine/core'
import { useFormContext } from 'react-hook-form'
import { z } from 'zod/v4'

import { BookingSchemaForType } from '../schemas/booking'
import { errorProps } from '../../front/src/utils'
import { HealthStructure } from './healthStructure'

export class MedicalHealth implements HealthStructure {
  typeName: 'medical' = 'medical'

  PersonFormSection: React.FC<{ index: number }> = ({ index }) => {
    const { register, formState } = useFormContext<z.infer<typeof BookingSchemaForType>>()
    const e = errorProps(formState.errors)

    return (
      <Grid.Col span={12}>
        <Textarea
          autoComplete={`section-person-${index} health-medical`}
          id={`person-health-medical-${index}`}
          data-form-type="other"
          label="Details of relevant medical conditions, medication taken or addtional needs"
          {...register(`people.${index}.health.medical` as const)}
          {...e(`people.${index}.health.medical`)}
          autosize
          minRows={2}
        />
      </Grid.Col>
    )
  }
}
