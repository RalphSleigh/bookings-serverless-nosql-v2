import { useSuspenseQuery } from '@tanstack/react-query'
import { getRouteApi, useRouteContext } from '@tanstack/react-router'
import { MantineReactTable, MRT_ColumnDef, MRT_Row, MRT_ShowHideColumnsButton, MRT_ToggleDensePaddingButton, MRT_ToggleFullScreenButton, useMantineReactTable } from 'mantine-react-table'
import { useMemo, useState } from 'react'

import { getEventBookingsQueryOptions } from '../../queries/getEventBookings'

import 'mantine-react-table/styles.css'

import { ActionIcon, Box, Container, Flex, Modal, Text, Title } from '@mantine/core'
import { IconDownload } from '@tabler/icons-react'
import dayjs from 'dayjs'
import { download, generateCsv, mkConfig } from 'export-to-csv'
import useLocalStorageState from 'use-local-storage-state'

import { TBookingResponse, TPersonResponse } from '../../../../lambda/endpoints/event/manage/getEventBookings'
import { getAttendanceType } from '../../../../shared/attendance/attendance'
import { getKPType } from '../../../../shared/kp/kp'
import { personFields } from '../../../../shared/personFields'
import { TBooking } from '../../../../shared/schemas/booking'
import { TEvent } from '../../../../shared/schemas/event'
import { ageGroupFromPerson, ageGroups, campersInAgeGroup } from '../../../../shared/woodcraft'
import styles from '../../css/dataTable.module.css'
import { useEvent } from '../../utils'

export const ManageCampers = () => {
  const route = getRouteApi('/_user/event/$eventId/manage')
  const { user } = useRouteContext({ from: '/_user' })
  const { eventId } = route.useParams()
  const bookingsQuery = useSuspenseQuery(getEventBookingsQueryOptions(eventId))
  const event = useEvent()

  const campers = useMemo(
    () =>
      bookingsQuery.data.bookings.reduce<{ p: TPersonResponse<TEvent>; b: TBooking<TEvent> }[]>((acc, booking) => {
        return [...acc, ...booking.people.map((p) => ({ p, b: booking as TBooking<TEvent> }))]
      }, []),
    [bookingsQuery.data],
  )

  const fields = useMemo(() => personFields(event, bookingsQuery.data.villages).filter((f) => f.enabled(event) && f.available(user.roles)), [])
  const visibilityDefault = fields.reduce(
    (acc, f) => {
      acc[f.name] = !f.hideByDefault
      return acc
    },
    {} as Record<string, boolean>,
  )

  const [columnVisibility, setColumnVisibility] = useLocalStorageState(`event-${eventId}-campers-column-visibility-default`, { defaultValue: visibilityDefault })
  const [columnSize, setColumnSize] = useLocalStorageState<{ [key: string]: number }>(`event-${eventId}-campers-column-size`, { defaultValue: {} })
  const [sorting, setSorting] = useLocalStorageState<Array<{ id: string; desc: boolean }>>(`event-${eventId}-campers-sorting`, { defaultValue: [] })

  const columns = useMemo<MRT_ColumnDef<{ p: TPersonResponse<TEvent>; b: TBooking<TEvent> }>[]>(() => fields.map((f) => f.personTableDef()), [])

  const [selected, setSelected] = useState<string | undefined>(undefined)

  const handleExportRows = (rows: MRT_Row<{ p: TPersonResponse<TEvent>; b: TBooking<TEvent> }>[]) => {
    const rowData = rows.map((row) => row.original)
    const fields = personFields(event, bookingsQuery.data.villages).filter((f) => f.enabled(event) && f.enabledForDrive(event))
    const columnNames = fields.map((f) => f.titleForDrive())
    let data = rowData.map((row) => {
      return fields.reduce(
        (acc, f) => {
          acc[f.name] = f.valueForDrive(row)
          return acc
        },
        {} as Record<string, string>,
      )
    })

    const csvConfig = mkConfig({
      fieldSeparator: ',',
      decimalSeparator: '.',
      useKeysAsHeaders: true,
      filename: `campers-${event.name}-${dayjs().format('YYYY-MM-DD')}`,
    })

    const csv = generateCsv(csvConfig)(data)
    download(csvConfig)(csv)
  }

  const totals = ageGroups
    .map((ag) => {
      const campersInGroup = campersInAgeGroup(event)(ag)
      const count = campers.filter(campersInGroup).length
      if (count === 0) {
        return null
      }
      const agInstance = ag.construct(0)
      return `${agInstance.plural}: ${count}`
    })
    .filter((s) => s !== null)
    .join(', ')

  const table = useMantineReactTable({
    columns,
    data: campers, //must be memoized or stable (useState, useMemo, defined outside of this component, etc.)
    mantineTableProps: {
      className: styles.table,
    },
    state: { columnVisibility: columnVisibility, columnSizing: columnSize, sorting: sorting },
    onColumnVisibilityChange: setColumnVisibility,
    onSortingChange: setSorting,
    mantineTableBodyRowProps: ({ row }) => ({
      onClick: (event) => {
        setSelected(row.original.p.personId)
      },
    }),
    renderToolbarInternalActions: ({ table }) => (
      <Flex gap="xs" align="center">
        {/* add custom button to print table  */}
        <ActionIcon variant="subtle" color="gray" onClick={() => handleExportRows(table.getPrePaginationRowModel().rows)}>
          <IconDownload />
        </ActionIcon>
        {/* along-side built-in buttons in whatever order you want them */}
        <MRT_ShowHideColumnsButton table={table} />
        <MRT_ToggleDensePaddingButton table={table} />
        <MRT_ToggleFullScreenButton table={table} />
      </Flex>
    ),
    enableColumnResizing: true,
    onColumnSizingChange: setColumnSize,
    layoutMode: 'grid',
    initialState: { density: 'xs', pagination: { pageSize: 100, pageIndex: 0 } },
  })

  const selectedPerson = campers.find((c) => c.p.personId === selected)

  return (
    <>
      <Modal opened={selectedPerson !== undefined} onClose={() => setSelected(undefined)} size="auto" withCloseButton={false}>
        <Modal.CloseButton style={{ float: 'right' }} />
        {selectedPerson !== undefined && <PersonDetails event={event} person={selectedPerson.p} booking={selectedPerson.b} />}
      </Modal>
      <Container strategy="grid" fluid mt={8}>
        <Box data-breakout>
          <Text mt={4} mb={4}>
            <b>Total: {campers.length}</b>, {totals}
          </Text>
          <MantineReactTable table={table} />
        </Box>
      </Container>
    </>
  )
}

//initialState={{ columnVisibility: { address: false } }}

const PersonDetails = ({ event, person, booking }: { event: TEvent; person: TPersonResponse<TEvent>; booking: TBookingResponse }) => {
  const age = dayjs(event.endDate).diff(dayjs(person.basic.dob), 'year')
  const group = ageGroupFromPerson(event)(person)
  const kp = getKPType(event)
  const attendance = getAttendanceType(event)
  return (
    <>
      <Title order={3}>{person.basic.name}</Title>
      <Text>
        {new Date(person.basic.dob).toLocaleDateString()} - {age < 21 ? `${group.singular} (${age})` : `${group.singular}`}
      </Text>
      {person.basic.email && (
        <Text>
          <a href={`mailto:${person.basic.email}`}>{person.basic.email}</a>
        </Text>
      )}
      <Text>
        <b>Booked by:</b> {booking.basic.name}
        {'district' in booking.basic ? ` - ${booking.basic.district}` : ''}
      </Text>
      {'kp' in person && <kp.PersonCardSection person={person} />}
      <attendance.PersonCardElement event={event} person={person} />
      {'health' in person && 'accessibility' in person.health && <Text>{person.health.accessibility}</Text>}
      {'health' in person && 'medical' in person.health && <Text>{person.health.medical}</Text>}
      {'health' in person && event.healthStructure === 'medicalFiftyYears' && (
        <>
          <Text fw={700} mt="sm">50 Years Camp Medical Information</Text>
          {'accessibility' in person.health && person.health.accessibility && <Text><b>Accessibility requirements:</b> {person.health.accessibility}</Text>}
          {(('contactMe' in person.health ? person.health.contactMe : undefined) ?? ('accessibilityContactMe' in person.health && person.health.accessibilityContactMe === 'Yes')) && <Text><b>Accessibility team contact:</b> Yes</Text>}
          {'medicalConditions' in person.health && person.health.medicalConditions && <Text><b>Medical Conditions:</b> {person.health.medicalConditions}</Text>}
          {'medications' in person.health && person.health.medications && <Text><b>Medications Taken:</b> {person.health.medications}</Text>}
          {'gpSurgeryName' in person.health && person.health.gpSurgeryName && <Text><b>GP Surgery Name:</b> {person.health.gpSurgeryName}</Text>}
          {'gpAddress' in person.health && person.health.gpAddress && <Text><b>GP Address:</b> {person.health.gpAddress}</Text>}
          {'gpPhoneNumber' in person.health && person.health.gpPhoneNumber && <Text><b>GP Phone Number:</b> {person.health.gpPhoneNumber}</Text>}
        </>
      )}
    </>
  )
}
