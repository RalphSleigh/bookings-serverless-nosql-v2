import { Divider, Group, Input, Radio } from '@mantine/core'
import { useContext } from 'react'

import { CustomRadioGroup } from '../../front/src/components/custom-inputs/customRadioGroup'
import { ReadOnlyContext } from '../../front/src/components/booking-form/readOnlyContext'
import { TBooking } from '../schemas/booking'
import { TEvent, TEventPhotoConsents } from '../schemas/event'
import { ConsentPersonFormSection, ConsentStructure } from './consents'

export const PhotoConsentQuestion: ConsentPersonFormSection = ({ index }) => {
  const readOnly = useContext(ReadOnlyContext)

  return (<>
    <CustomRadioGroup<TBooking<TEvent<any, TEventPhotoConsents>>>
      mt={16}
      name={`people.${index}.consents.photo`}
      required
    >
      <Group mt={8}>
        <Input.Label required><b>Image Consent:</b> I have permission for photos and recordings of this individual to be taken at the event and used by Woodcraft Folk. IFM and other external bodies for publications, social media and during the event on site.</Input.Label>
        <Radio disabled={readOnly} value={'Yes'} label="Yes" />
        <Radio disabled={readOnly} value={'No'} label="No" />
      </Group>
    </CustomRadioGroup>
      <CustomRadioGroup<TBooking<TEvent<any, TEventPhotoConsents>>>
      mt={16}
      name={`people.${index}.consents.firstAid`}
      required
    >
      <Group mt={8}>
        <Input.Label required><b>First Aid Consent:</b> I give consent for first aid to be administered to this individual if necessary during the event. (PLACEHOLDER FOR ADDITIONAL INFORMATION)</Input.Label>
        <Radio disabled={readOnly} value={'Yes'} label="Yes" />
        <Radio disabled={readOnly} value={'No'} label="No" />
      </Group>
    </CustomRadioGroup>
  </>)
}

export class PhotoConsents implements ConsentStructure<TEventPhotoConsents> {
  typeName: 'photo' = 'photo'
  FormSection: ConsentPersonFormSection = ({ index }) => (
    <>
      <Divider my="xs" label="Consents" labelPosition="center" />
      <PhotoConsentQuestion index={index} />
    </>
  )
}