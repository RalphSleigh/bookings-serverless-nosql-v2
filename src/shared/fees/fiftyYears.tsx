import { Button, Grid, Group, Paper, Radio, Table, Text, TextInput, Title } from '@mantine/core'
import React, { useContext, useState } from 'react'
import { useController, useFormContext, useWatch } from 'react-hook-form'

import { ReadOnlyContext } from '../../front/src/components/booking-form/readOnlyContext'
import classes from '../../front/src/css/typeChooser.module.css'
import { WatchDebounce } from '../../front/src/utils'
import type { TBookingResponse } from '../../lambda/endpoints/event/manage/getEventBookings'
import { AttendanceStructureValues, getAttendanceType } from '../attendance/attendance'
import { bitCount32, FreeChoiceAttendance } from '../attendance/freechoice'
import { PartialBookingType, TBooking, TBookingForType } from '../schemas/booking'
import { TEvent, TEventFiftyYearsFees, TEventFreeChoiceAttendance, TEventOptionsAttendance } from '../schemas/event'
import { TFee } from '../schemas/fees'
import { currency } from '../util'
import { BookingFormDisplayElement, FeeStructure, GetFeeLineFunction } from './feeStructure'

type FiftyYearsEvent = TEvent<any, any, TEventFreeChoiceAttendance, TEventFiftyYearsFees>

export class FiftyYearsFees implements FeeStructure<TEventFiftyYearsFees> {
  typeName = 'fiftyYears' as const
  name = 'FiftyYears Fees'
  supportedAttendance: AttendanceStructureValues[] = ['freechoice']

  ConfigurationElement: FeeStructure<TEventFiftyYearsFees>['ConfigurationElement'] = () => {
    const { register } = useFormContext<{ fee: TEventFiftyYearsFees }>()
    return (
      <>
        <Title order={2} size="h5">
          FiftyYears fee bands
        </Title>
        <Text size="sm">For each person, the fee is A plus B for each night attended.</Text>
        {[0, 1, 2, 3].map((i) => (
          <Grid key={i} mt="xs">
            <Grid.Col span={12}>
              <TextInput required label={`Band ${i + 1} name`} {...register(`fee.bands.${i}.name`)} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput required type="number" step="any" leftSection="£" label="A" {...register(`fee.bands.${i}.a`, { valueAsNumber: true })} />
            </Grid.Col>
            <Grid.Col span={6}>
              <TextInput required type="number" step="any" leftSection="£" label="B per night" {...register(`fee.bands.${i}.b`, { valueAsNumber: true })} />
            </Grid.Col>
          </Grid>
        ))}
      </>
    )
  }

  getFeeLinesForBand: (
    event: TEvent<any, any, TEventFreeChoiceAttendance, TEventFiftyYearsFees>,
    booking: TBooking<FiftyYearsEvent>,
    inputBand?: string,
  ) => ReturnType<GetFeeLineFunction<TEventFiftyYearsFees>> = (event, booking, inputBand) => {
    const attendance = getAttendanceType(event) as FreeChoiceAttendance
    const selectedBand = inputBand ? inputBand : booking.basic?.feeBand

    if (!selectedBand || !['0', '1', '2', '3'].includes(selectedBand)) return []
    const band = event.fee.bands[Number(selectedBand)]
    if (!band) return []
    const nights = attendance.getNightsFromEvent(event)
    const counts = nights.map(() => 0)
    booking.people?.forEach((person) => {
      if (!person || person.cancelled || !person.attendance || !('bitMask' in person.attendance)) return
      const count = bitCount32(person.attendance.bitMask || 0)
      if (count > 0 && count <= counts.length) counts[count - 1]++
    })
    return counts.flatMap((count, i) => {
      if (!count) return []
      const price = band.a + band.b * (i + 1)
      return [
        { label: `${band.name}: ${count} ${count === 1 ? 'person' : 'people'} for ${i + 1} ${i === 0 ? 'night' : 'nights'} at ${currency(price)}${count > 1 ? ' each' : ''}`, amount: count * price },
      ]
    })
  }

  getFeeLines: GetFeeLineFunction<TEventFiftyYearsFees> = (event, booking) => {
    const attendance = getAttendanceType(event) as FreeChoiceAttendance

    const selection = booking.basic?.feeBand
    if (!selection || !['0', '1', '2', '3'].includes(selection)) return []
    const band = event.fee.bands[Number(selection)]
    if (!band) return []
    const nights = attendance.getNightsFromEvent(event)
    const counts = nights.map(() => 0)
    booking.people?.forEach((person) => {
      if (!person || person.cancelled || !person.attendance || !('bitMask' in person.attendance)) return
      const count = bitCount32(person.attendance.bitMask || 0)
      if (count > 0 && count <= counts.length) counts[count - 1]++
    })
    return counts.flatMap((count, i) => {
      if (!count) return []
      const price = band.a + band.b * (i + 1)
      return [
        { label: `${band.name}: ${count} ${count === 1 ? 'person' : 'people'} for ${i + 1} ${i === 0 ? 'night' : 'nights'} at ${currency(price)}${count > 1 ? ' each' : ''}`, amount: count * price },
      ]
    })
  }

  FeeTable: React.FC<{ event: TEvent<any, any, any, TEventFiftyYearsFees>; booking: PartialBookingType; fees: TFee[] }> = ({ event, booking, fees }) => {
    const lines = this.getFeeLines(event, booking)
    const adjustments = fees.filter((fee) => fee.type === 'adjustment')
    const payments = fees.filter((fee) => fee.type === 'payment')
    const total = lines.reduce((sum, line) => sum + line.amount, 0) + adjustments.reduce((sum, fee) => sum + fee.amount, 0)
    const paid = payments.reduce((sum, fee) => sum + fee.amount, 0)
    return (
      <>
        <Table>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Item</Table.Th>
              <Table.Th>Fee</Table.Th>
              <Table.Th>Paid</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {lines.map((line, i) => (
              <Table.Tr key={`line-${i}`}>
                <Table.Td>{line.label}</Table.Td>
                <Table.Td>{currency(line.amount)}</Table.Td>
                <Table.Td />
              </Table.Tr>
            ))}
            {adjustments.map((fee) => (
              <Table.Tr key={fee.feeId}>
                <Table.Td>{fee.note}</Table.Td>
                <Table.Td>{currency(fee.amount)}</Table.Td>
                <Table.Td />
              </Table.Tr>
            ))}
            {payments.map((fee) => (
              <Table.Tr key={fee.feeId}>
                <Table.Td>{fee.note}</Table.Td>
                <Table.Td />
                <Table.Td>{currency(fee.amount)}</Table.Td>
              </Table.Tr>
            ))}
            <Table.Tr>
              <Table.Td>
                <b>Total</b>
              </Table.Td>
              <Table.Td>
                <b>{currency(total)}</b>
              </Table.Td>
              <Table.Td>
                <b>{currency(paid)}</b>
              </Table.Td>
            </Table.Tr>
          </Table.Tbody>
        </Table>
        <Text fw={700}>{total > paid ? `Outstanding balance: ${currency(total - paid)}` : `Thanks you are all paid up!`}</Text>
      </>
    )
  }

  BookingFormDisplayElement: BookingFormDisplayElement<TEventFiftyYearsFees> = ({ event, fees }) => {
    const [people, setPeople] = useState<PartialBookingType['people']>([])
    return (
      <>
        <WatchDebounce value={people} set={setPeople} name="people" duration={500} />
        <this.BookingFormDisplayElementContents event={event} people={people} fees={fees} />
      </>
    )
  }

  BookingFormDisplayElementContents: React.FC<{ people: PartialBookingType['people']; event: TEvent<any, any, TEventFreeChoiceAttendance, TEventFiftyYearsFees>; fees: TFee[] }> = ({
    people,
    event,
    fees,
  }) => {
    const readOnly = useContext(ReadOnlyContext)
    const { field, fieldState } = useController<TBookingForType, 'basic.feeBand'>({ name: 'basic.feeBand' })
    const feeBand = field.value

    const paperProps = (field: string) => (value: string | undefined) => {
      const props = { withBorder: true, p: 'md', style: { height: '100%', cursor: 'pointer' } }
      if (field === value) {
        return { className: classes.chooserSelected, ...props }
      } else {
        return { className: classes.chooserUnselected, ...props }
      }
    }

    return (
      <>
        <Radio.Group
          name={field.name}
          value={feeBand ?? ''}
          onChange={field.onChange}
          onBlur={field.onBlur}
          label="Fee band for this booking"
          description="The selected band applies to everyone in this booking."
          error={fieldState.error?.message}
          required
        >
          <Grid mt="xs">
            {event.fee.bands.map((band, i) => (
              <Grid.Col key={i} span={{ base: 12, sm: 6, md: 3 }}>
                <Paper component="label" {...paperProps(String(i))(feeBand)}>
                  <Radio value={String(i)} ref={i === 0 ? field.ref : undefined} disabled={readOnly} style={{ float: 'right' }} />
                  <Text size="lg" mt={0}>
                    {band.name}
                  </Text>
                  <Text>
                    {currency(
                      this.getFeeLinesForBand(event, { basic: { feeBand }, people } as TBooking<TEvent<any, any, TEventFreeChoiceAttendance, TEventFiftyYearsFees>>, `${i}`).reduce(
                        (sum, line) => sum + line.amount,
                        0,
                      ),
                    )}
                  </Text>
                </Paper>
              </Grid.Col>
            ))}
          </Grid>
        </Radio.Group>
        <this.FeeTable event={event} booking={{ basic: { feeBand }, people }} fees={fees} />
      </>
    )
  }

  EventListDisplayElement: FeeStructure<TEventFiftyYearsFees>['EventListDisplayElement'] = ({ event, booking, fees }) => (
    <>
      <this.FeeTable event={event} booking={booking} fees={fees} />
      <this.StripeElement event={event} booking={booking as TBooking<TEvent<any, any, any, TEventFiftyYearsFees>>} fees={fees} />
    </>
  )

  EmailElement: FeeStructure<TEventFiftyYearsFees>['EmailElement'] = ({ event, booking, fees }) => {
    const lines = this.getFeeLines(event, booking)
    const adjustments = fees.filter((fee) => fee.type === 'adjustment')
    const payments = fees.filter((fee) => fee.type === 'payment')
    const total = lines.reduce((sum, line) => sum + line.amount, 0) + adjustments.reduce((sum, fee) => sum + fee.amount, 0)
    const paid = payments.reduce((sum, fee) => sum + fee.amount, 0)
    return (
      <>
        <table>
          <tbody>
            {lines.map((line, i) => (
              <tr key={`line-${i}`}>
                <td>{line.label}</td>
                <td>{currency(line.amount)}</td>
              </tr>
            ))}
            {adjustments.map((fee) => (
              <tr key={fee.feeId}>
                <td>{fee.note}</td>
                <td>{currency(fee.amount)}</td>
              </tr>
            ))}
            <tr>
              <td>
                <b>Total</b>
              </td>
              <td>
                <b>{currency(total)}</b>
              </td>
            </tr>
            {payments.map((fee) => (
              <tr key={fee.feeId}>
                <td>{fee.note}</td>
                <td>{currency(fee.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          <b>Balance: {currency(total - paid)}</b>
        </p>
      </>
    )
  }

  getPaymentReference(booking: TBookingResponse): string {
    return `50Y-${booking.userId.split('-')[4].slice(0, 6).toUpperCase()}`
  }

  StripeElement: React.FC<{ event: TEvent<any, any, any, TEventFiftyYearsFees>; booking: TBooking<TEvent<any, any, any, TEventFiftyYearsFees>>; fees: TFee[] }> = ({ event, booking, fees }) => {
    if (booking.people.length > 3) return null
    const outstanding =
      this.getFeeLines(event, booking).reduce((sum, line) => sum + line.amount, 0) +
      fees.filter((f) => f.type === 'adjustment').reduce((sum, f) => sum + f.amount, 0) -
      fees.filter((f) => f.type === 'payment').reduce((sum, f) => sum + f.amount, 0)

    if (outstanding <= 0) return null

    return (
      <Group>
        <Text style={{ flex: 1 }}></Text>
        <Button variant="gradient" gradient={{ from: 'cyan', to: 'green', deg: 110 }} onClick={() => (window.location.href = `/api/event/${event.eventId}/booking/redirectToStripe`)}>
          Pay by card
        </Button>
      </Group>
    )
  }
}
