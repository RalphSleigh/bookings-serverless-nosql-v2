import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

const root = path.resolve(import.meta.dirname, '..')
const result = await build({
  stdin: {
    contents: `
      export { EventSchema } from './src/shared/schemas/event';
      export { BookingSchema, BookingSchemaForClient } from './src/shared/schemas/booking';
      export { DBEvent, DBBooking } from './src/lambda/dynamo';
      export { getFeeTypesForEvent, getFeeType } from './src/shared/fees/fees';
      export { bookingFields } from './src/shared/bookingFields';
      export { ReadOnlyContext } from './src/front/src/components/booking-form/readOnlyContext';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true, platform: 'node', format: 'cjs', packages: 'external',
  loader: { '.module.css': 'text', '.css': 'text' }, write: false,
})
const filename = path.join(root, 'fifty-years-fees-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, BookingSchema, BookingSchemaForClient, DBEvent, DBBooking, getFeeTypesForEvent, getFeeType, bookingFields, ReadOnlyContext } = testModule.exports
const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { MantineProvider } = require('@mantine/core')
const { FormProvider, useForm } = require('react-hook-form')

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const bands = [
  { name: 'Supporter', a: 10, b: 5 },
  { name: 'Standard', a: 20, b: 7 },
  { name: 'Reduced', a: 5, b: 3 },
  { name: 'Solidarity', a: 30, b: 10 },
]
const event = {
  eventId, name: 'Fifty Years', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-05T00:00:00.000Z',
  bookingDeadline: '2027-06-01T00:00:00.000Z', emailSubjectTag: 'FY', replyTo: 'test@example.com',
  fee: { feeStructure: 'fiftyYears', bands }, attendance: { attendanceStructure: 'freechoice' },
  kp: { kpStructure: 'basic' }, consents: { consentsStructure: 'none' }, customQuestions: [],
}
const person = { personId: 'p1', eventId, userId, basic: { name: 'Person', dob: '2000-01-01' }, attendance: { bitMask: 3 }, kp: { diet: 'vegan' }, health: {} }
const booking = {
  eventId, userId, basic: { name: 'Booker', email: 'test@example.com', telephone: '123', emergencyName: 'Contact', emergencyTelephone: '123', emergencyRelationship: 'Friend', feeBand: '1' },
  people: [person], other: {},
}

test('four named bands are required and persisted in event configuration', () => {
  const parsed = EventSchema.parse(event)
  assert.deepEqual(DBEvent.create(parsed).params().Item.fee.bands, bands)
  assert.equal(EventSchema.safeParse({ ...event, fee: { ...event.fee, bands: bands.slice(0, 3) } }).success, false)
  assert.equal(EventSchema.safeParse({ ...event, fee: { ...event.fee, bands: [...bands, bands[0]] } }).success, false)
  assert.equal(EventSchema.safeParse({ ...event, fee: { ...event.fee, bands: [{ ...bands[0], name: '' }, ...bands.slice(1)] } }).success, false)
  assert.ok(getFeeTypesForEvent('freechoice').some((fee) => fee.typeName === 'fiftyYears'))
  assert.ok(!getFeeTypesForEvent('whole').some((fee) => fee.typeName === 'fiftyYears'))
})

test('booking choice is required, validated, and persisted for both booking types', () => {
  for (const bigCampMode of [false, true]) {
    const configuredEvent = { ...EventSchema.parse(event), bigCampMode }
    const basic = bigCampMode ? { ...booking.basic, type: 'individual' } : booking.basic
    const candidate = { ...booking, basic, camping: bigCampMode ? {} : undefined, other: bigCampMode ? { shuttle: 'no' } : {} }
    const parsed = BookingSchema(configuredEvent).parse(candidate)
    assert.equal(parsed.basic.feeBand, '1')
    assert.equal(DBBooking.create(parsed).params().Item.basic.feeBand, '1')
    assert.equal(BookingSchemaForClient(configuredEvent).safeParse(candidate).success, true)
    for (const feeBand of [undefined, '4', 'invalid']) {
      assert.equal(BookingSchema(configuredEvent).safeParse({ ...candidate, basic: { ...basic, feeBand } }).success, false)
      assert.equal(BookingSchemaForClient(configuredEvent).safeParse({ ...candidate, basic: { ...basic, feeBand } }).success, false)
    }
  }
})

test('each selected band prices all non-cancelled people by nights without a role', () => {
  const fee = getFeeType(event)
  const people = [person, { ...person, attendance: { bitMask: 1 } }, { ...person, cancelled: true }, { ...person, attendance: { bitMask: 0 } }]
  for (const [i, band] of bands.entries()) {
    const lines = fee.getFeeLines(event, { basic: { feeBand: String(i) }, people })
    assert.equal(lines.reduce((sum, line) => sum + line.amount, 0), 2 * band.a + 3 * band.b)
    assert.ok(lines.every((line) => line.label.includes(band.name)))
  }
  assert.deepEqual(fee.getFeeLines(event, { people }), [])
  assert.deepEqual(fee.getFeeLines(event, { basic: { feeBand: '4' }, people }), [])
  assert.equal(bookingFields(event).find((field) => field.name === 'Fee Band').accessor(booking), 'Standard')
})

test('booking, event and email displays include the selected band and calculated balance', () => {
  const fee = getFeeType(event)
  const fees = [{ feeId: '1', type: 'payment', note: 'Deposit', amount: 10 }]
  function Form({ readOnly = false }) {
    const methods = useForm({ defaultValues: booking })
    return React.createElement(MantineProvider, null, React.createElement(ReadOnlyContext.Provider, { value: readOnly }, React.createElement(FormProvider, methods,
      React.createElement(fee.BookingFormDisplayElement, { event, user: { userId }, fees }))))
  }
  const formHtml = renderToStaticMarkup(React.createElement(Form))
  assert.match(formHtml, /Fee band for this booking/)
  assert.doesNotMatch(formHtml, /<select/)
  const radios = formHtml.match(/<input[^>]*type="radio"[^>]*>/g)
  assert.equal(radios.length, 4)
  assert.equal(radios.filter((radio) => /checked=""/.test(radio)).length, 1)
  assert.match(radios.find((radio) => /checked=""/.test(radio)), /value="1"/)
  for (const band of bands) assert.match(formHtml, new RegExp(band.name))
  const readOnlyHtml = renderToStaticMarkup(React.createElement(Form, { readOnly: true }))
  assert.ok(readOnlyHtml.match(/<input[^>]*type="radio"[^>]*>/g).every((radio) => /disabled=""/.test(radio)))
  assert.match(formHtml, /Standard: 1 person for 2 nights/)
  assert.match(formHtml, /Outstanding balance/)
  const eventHtml = renderToStaticMarkup(React.createElement(MantineProvider, null, React.createElement(fee.EventListDisplayElement, { event, booking, user: { userId }, fees })))
  const emailHtml = renderToStaticMarkup(React.createElement(fee.EmailElement, { event, booking, fees }))
  for (const html of [eventHtml, emailHtml]) {
    assert.match(html, /Standard: 1 person for 2 nights/)
    assert.match(html, /24\.00/)
  }
})