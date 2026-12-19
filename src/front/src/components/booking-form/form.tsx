//import { FormGroup, Grid, Paper, TextField, Typography, Box, Button, FormControlLabel, Switch, MenuItem, Select, FormControl, InputLabel, ButtonGroup, Stack, IconButton, Card, CardContent, Grow, Checkbox, Alert, AlertTitle } from "@mui/material"
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert, Box, Button, Flex, Grid, NumberInput, Paper, Switch, Text, Title } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import { useDebounce } from '@react-hook/debounce'
import { IconAlertTriangle, IconInfoCircle } from '@tabler/icons-react'
import { UseMutationResult } from '@tanstack/react-query'
import { useRouteContext } from '@tanstack/react-router'
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DefaultValues, FormProvider, useForm } from 'react-hook-form'
import { z } from 'zod/v4'

import { getFeeType } from '../../../../shared/fees/fees.js'
import { TApplication } from '../../../../shared/schemas/application.js'
//import { getAttendance } from "../../../shared/attendance/attendance.js";
//import { organisations } from "../../../shared/ifm.js";
//import { MemoBookingExtraContactFields } from "./extraContacts.js";
//import { MemoCampingFields } from "./camping.js";
//import { consent } from "../../../shared/consents/consent.js";
import { BookingSchemaForClient, PartialBookingType, TBooking } from '../../../../shared/schemas/booking.js'
import { TEvent } from '../../../../shared/schemas/event.js'
import { TFee } from '../../../../shared/schemas/fees.js'
import { cancelBooking } from '../../mutations/cancelBooking.js'
import { WatchDebounce } from '../../utils.js'
import { BasicFieldsBig, BasicFieldsSmall } from './basicFields.js'
import { CampingFormSection } from './camping.js'
import { ChangesDisplay } from './changes.js'
import { EmergencyContactSection } from './emergencyFields.js'
import { ExtraContactsForm } from './extraContacts.js'
import { OtherQuestionsForm } from './otherQuestions.js'
import { PeopleForm } from './people.js'
import { PermissionForm } from './permission.js'
import { ReadOnlyContext } from './readOnlyContext.js'
import { BookingStepper } from './stepper.js'
import { BookingSummary } from './summary.js'
import { MemoValidationErrors } from './validation.js'

//const MemoParticipantsForm = React.memo(ParticipantsForm)

type BookingFormProps = {
  mode: 'create' | 'edit' | 'rebook' | 'view'
  event: TEvent
  application?: TApplication
  inputData: DefaultValues<TBooking> & { userId: string; eventId: string }
  mutation: UseMutationResult<any, any, any, any>
  payments: TFee[]
}

type PredictedNumbers = Pick<TApplication, 'minPredicted' | 'maxPredicted'>

export const BookingForm: React.FC<BookingFormProps> = ({ mode, event, inputData, mutation, payments, application }) => {
  // export function BookingForm({ data, originalData, event, user, update, submit, mode, deleteBooking, submitLoading, deleteLoading }: { data: PartialDeep<JsonBookingType>, originalData: PartialDeep<JsonBookingType>, event: JsonEventType, user: JsonUserResponseType, update: React.Dispatch<React.SetStateAction<PartialDeep<JsonBookingType>>>, submit: (notify) => void, mode: "create" | "edit" | "rebook" | "view", deleteBooking: any, submitLoading: boolean, deleteLoading: boolean }) {
  const { user } = useRouteContext({ from: '/_user' })
  const readOnly = mode === 'view'
  const own = inputData.userId === user.userId
  const [notify, setNotify] = useState(true)

  const schema = BookingSchemaForClient(event)
  type BookingFormValues = z.infer<typeof schema>
  const formMethods = useForm({ resolver: zodResolver(schema), mode: 'onTouched', defaultValues: inputData as BookingFormValues })
  const { formState, handleSubmit } = formMethods
  const { isValid } = formState

  const [predictedNumbers, setPredictedNumbers] = useState<PredictedNumbers>({
    minPredicted: application?.minPredicted || 0,
    maxPredicted: application?.maxPredicted || 0,
  })

  const numbersValid = predictedNumbers.minPredicted <= predictedNumbers.maxPredicted && predictedNumbers.minPredicted >= 0 && predictedNumbers.maxPredicted >= 0

  const onSubmit = useCallback(
    (data: z.infer<typeof schema>) => {
      console.log('Submitting booking data:', data)
      mutation.mutate({ event, booking: data, min: predictedNumbers.minPredicted, max: predictedNumbers.maxPredicted, notify })
    },
    [event, mutation, predictedNumbers, notify],
  )

  const cancelBookingMutation = cancelBooking(event.eventId, inputData.userId)

  const cancelOnClick = () => {
    if (window.confirm('Are you sure you want to cancel your booking?')) {
      cancelBookingMutation.mutate()
    }
  }

  const BasicFields = event.bigCampMode ? BasicFieldsBig : BasicFieldsSmall //MemoBookingGroupContactFields : MemoBookingIndvidualContactFields

  // const { updateSubField } = getMemoUpdateFunctions(update)

  /*     const BasicFields = event.bigCampMode ? MemoBookingGroupContactFields : MemoBookingIndvidualContactFields
    const kpConfig = React.useMemo(() => kp[event.kpMode] || kp.basic, [event]);
    const consentConfig = React.useMemo(() => consent[event.consentMode] || consent.none, [event]);
    const attendanceConfig = React.useMemo(() => getAttendance(event), [event]);
    const validation = React.useMemo(() => new Validation(event), [event]);

    const validationResults = validation.validate(data, permission.permission)

    //@ts-ignore
    const diff = validationResults.length == 0 ? generateDiscordDiff(originalData, data) : []
 */

  const shouldDisplaySummary = useMediaQuery('(min-width: 62em)')
  const shouldDisplayStepper = useMediaQuery('(min-width: 75em)')

  const fees = useMemo(() => getFeeType(event), [event])

  const [checked, setChecked] = React.useState(false)

  let itemToDisplay = null

  if (isValid) {
    if (checked) {
      if (mode === 'edit') {
        itemToDisplay = <ChangesDisplay inputData={inputData} />
      } else {
        itemToDisplay = null
      }
    } else {
      itemToDisplay = <CheckTheBox />
    }
  } else {
    itemToDisplay = <MemoValidationErrors schema={schema} />
  }

  return (
    <ReadOnlyContext.Provider value={readOnly}>
      <FormProvider {...formMethods}>
        <form onSubmit={handleSubmit(onSubmit)}>
          <Grid gutter={0}>
            {shouldDisplayStepper && (
              <Grid.Col span={{ base: 12, lg: 3 }}>
                <BookingStepper event={event} schema={schema} checked={checked} />
              </Grid.Col>
            )}
            <Grid.Col span={{ base: 12, md: 9, lg: 6 }}>
              <Paper shadow="md" radius="md" withBorder m={8} p="md">
                {readOnly && (
                  <Alert variant="light" color="yellow" title="Deadline Passed" icon={<IconInfoCircle />} mb={16}>
                    <Text c="yellow.9">
                      As the deadline has passed you can no longer update your booking. If you need to make changes please contact the camp team at{' '}
                      <a style={{ color: 'inherit' }} href="mailto:info@venturercamp.org.uk">
                        info@venturercamp.org.uk
                      </a>{' '}
                      and they can make the changes or allow you to edit it yourself.
                    </Text>
                  </Alert>
                )}
                <BasicFields event={event} />
                <EmergencyContactSection bigCampMode={event.bigCampMode} />
                {event.bigCampMode && <ExtraContactsForm />}
                <PeopleForm event={event} userId={inputData.userId} />
                {event.bigCampMode && <CampingFormSection />}
                <OtherQuestionsForm />
                <Title size="h4" order={2} mt={16} id="step-fees">
                  Fees
                </Title>
                <fees.BookingFormDisplayElement event={event} user={user} fees={payments} />
                <PermissionForm event={event} checked={checked} setChecked={setChecked} />
                {!readOnly ? itemToDisplay : null}
                {application && <ApplicationPredictedNumbers predictedNumbers={predictedNumbers} setPredictedNumbers={setPredictedNumbers} application={application} />}
                <Flex gap={8} mt={16} align="center">
                  <Button
                    variant="gradient"
                    gradient={{ from: 'cyan', to: 'green', deg: 110 }}
                    type="submit"
                    loading={mutation.isPending}
                    disabled={readOnly || mutation.isPending || !checked || !isValid || !numbersValid}
                  >
                    {mode === 'edit' ? 'Update Booking' : 'Submit Booking'}
                  </Button>
                  {mode === 'edit' && (
                    <Button disabled={readOnly} variant="gradient" gradient={{ from: 'red', to: 'pink', deg: 110 }} loading={cancelBookingMutation.isPending} onClick={cancelOnClick}>
                      Cancel Booking
                    </Button>
                  )}
                  {!own && <Switch label="Notify Booking Owner" checked={notify} onChange={(event) => setNotify(event.currentTarget.checked)} />}
                </Flex>
              </Paper>
            </Grid.Col>
            {shouldDisplaySummary && (
              <Grid.Col span={{ base: 12, md: 3 }}>
                <BookingSummary />
              </Grid.Col>
            )}
          </Grid>
        </form>
      </FormProvider>
    </ReadOnlyContext.Provider>
  )
}

const CheckTheBox = () => {
  return (
    <Paper shadow="md" radius="md" withBorder mt={16} p="lg" c="yellow.9" bg="yellow.0" bd="1 solid yellow.3">
      <Flex gap="xs" align="center" mb={8}>
        <IconAlertTriangle size={32} stroke={1.5} color="orange" />
        <Title order={2} size="h4">
          Please check the permission box
        </Title>
      </Flex>
    </Paper>
  )
}

const ApplicationPredictedNumbers = ({
  predictedNumbers,
  setPredictedNumbers,
  application,
}: {
  predictedNumbers: PredictedNumbers
  setPredictedNumbers: React.Dispatch<React.SetStateAction<PredictedNumbers>>
  application: TApplication
}) => {
  const [people, setPeople] = useState<PartialBookingType['people']>([])
  const [localState, setLocalState] = useState({ minPredicted: application.minPredicted, maxPredicted: application.maxPredicted })

  const [deboundedData, setDebouncedData] = useDebounce(localState, 500)
  const readOnly = useContext(ReadOnlyContext)

  const handleChange = (name: string) => (value: string | number) => {
    setLocalState((prev) => ({
      ...prev,
      [name]: Number(value),
    }))
    setDebouncedData((prev) => ({
      ...prev,
      [name]: Number(value),
    }))
  }

  const updatedPredictedNumbers = useEffect(() => {
    setPredictedNumbers(deboundedData)
  }, [deboundedData, setPredictedNumbers])

  return (
    <Paper shadow="md" radius="md" withBorder mt={16} p="lg">
      <WatchDebounce value={people} set={setPeople} name="people" duration={500} />
      <Flex gap="xs" align="flex-start">
        <Box>
          <IconInfoCircle size={40} stroke={1.5} color="green" />
        </Box>
        <Box>
          <Text>
            You previously predicted {application.minPredicted} - {application.maxPredicted} people. You can update these numbers if you are now more certain about how many people you will be booking
            for, this is helpful to the camp team.
          </Text>
          <Text>
            You are currently booking <b>{people?.length}</b> {people?.length === 1 ? 'person' : 'people'}.
          </Text>
        </Box>
      </Flex>
      <Flex gap="xs" align="center" mb={8}>
        <NumberInput
          disabled={readOnly}
          style={{ width: '50%' }}
          label="Minimum Predicted"
          name="minPredicted"
          allowNegative={false}
          value={localState.minPredicted}
          onChange={handleChange('minPredicted')}
          error={localState.minPredicted > localState.maxPredicted ? 'Minimum predicted cannot be greater than maximum predicted' : undefined}
        />
        <NumberInput
          disabled={readOnly}
          style={{ width: '50%' }}
          label="Maximum Predicted"
          name="maxPredicted"
          allowNegative={false}
          value={localState.maxPredicted}
          onChange={handleChange('maxPredicted')}
          error={localState.maxPredicted < localState.minPredicted ? 'Maximum predicted cannot be less than minimum predicted' : undefined}
        />
      </Flex>
    </Paper>
  )
}
