import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

const root = path.resolve(import.meta.dirname, '..')
const result = await build({
	stdin: { contents: `
		export { EventSchema, EventSchemaWhenCreating } from './src/shared/schemas/event';
		export { BookingSchema, BookingSchemaForClient } from './src/shared/schemas/booking';
		export { DBEvent, DBBooking } from './src/lambda/dynamo';
		export { BasicFieldsSmall, BasicFieldsBig } from './src/front/src/components/booking-form/basicFields';
		export { ReadOnlyContext } from './src/front/src/components/booking-form/readOnlyContext';
	`, resolveDir: root, loader: 'ts' },
	bundle: true, platform: 'node', format: 'cjs', packages: 'external',
	loader: { '.module.css': 'text', '.css': 'text' }, write: false,
})
const filename = path.join(root, 'district-input-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, EventSchemaWhenCreating, BookingSchema, BookingSchemaForClient, DBEvent, DBBooking, BasicFieldsSmall, BasicFieldsBig, ReadOnlyContext } = testModule.exports
const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { MantineProvider } = require('@mantine/core')
const { FormProvider, useForm } = require('react-hook-form')

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const event = {
	eventId, name: 'Camp', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
	bookingDeadline: '2027-06-01T00:00:00.000Z', fee: { feeStructure: 'free' }, kp: { kpStructure: 'basic' },
	consents: { consentsStructure: 'none' }, attendance: { attendanceStructure: 'whole' }, emailSubjectTag: 'Camp',
	replyTo: 'camp@example.com', bigCampMode: false, organisations: false, applicationsRequired: false,
	allParticipantEmails: false, howDidYouHear: false, customQuestions: [],
}
const person = { personId: 'p1', eventId, userId, basic: { name: 'Person', dob: '2000-01-01' }, attendance: {}, kp: { diet: 'vegan' }, health: {}, consents: undefined }
const basic = { name: 'Booker', email: 'booker@example.com', telephone: '123', emergencyName: 'Contact', emergencyTelephone: '123', emergencyRelationship: 'Friend' }

test('new and existing events default to false, while explicit settings persist', () => {
	for (const bigCampMode of [false, true]) {
		assert.equal(EventSchema.parse({ ...event, bigCampMode }).showDistrictInput, false)
		assert.equal(EventSchemaWhenCreating.parse({ ...event, bigCampMode }).showDistrictInput, false)
		assert.equal(DBEvent.create({ ...event, bigCampMode }).params().Item.showDistrictInput, false)
		for (const showDistrictInput of [false, true]) {
			const configured = EventSchema.parse({ ...event, bigCampMode, showDistrictInput })
			assert.equal(DBEvent.create(configured).params().Item.showDistrictInput, showDistrictInput)
			assert.equal(DBEvent.put(configured).params().Item.showDistrictInput, showDistrictInput)
		}
	}
	assert.equal(EventSchema.safeParse({ ...event, showDistrictInput: 'true' }).success, false)
})

test('booking district validation and persistence follow the setting without losing existing values', () => {
	for (const bigCampMode of [false, true]) for (const organisations of [false, true]) for (const showDistrictInput of [false, true]) {
		const configured = EventSchema.parse({ ...event, bigCampMode, organisations, showDistrictInput })
		for (const type of ['individual', 'group']) {
			const booking = {
				eventId, userId, basic: { ...basic, ...(bigCampMode ? { type, ...(organisations ? { organisation: 'Woodcraft Folk' } : {}) } : {}) },
				people: [person], camping: bigCampMode ? {} : undefined, other: bigCampMode ? { shuttle: 'no' } : {},
			}
			const districtRequired = bigCampMode && type === 'group' && showDistrictInput
			for (const schema of [BookingSchema(configured), BookingSchemaForClient(configured)]) {
				const result = schema.safeParse(booking)
				assert.equal(result.success, !districtRequired, JSON.stringify(result.error?.issues))
				assert.equal(schema.safeParse({ ...booking, basic: { ...booking.basic, district: '' } }).success, !districtRequired)
				assert.equal(schema.parse({ ...booking, basic: { ...booking.basic, district: 'North' } }).basic.district, 'North')
			}
			const parsed = BookingSchema(configured).parse({ ...booking, basic: { ...booking.basic, district: 'North' } })
			assert.equal(DBBooking.put(parsed).params().Item.basic.district, 'North')
		}
	}
})

test('booking forms show the input only when enabled and disable it in read-only mode', () => {
	function Form({ bigCampMode, showDistrictInput, type, readOnly }) {
		const methods = useForm({ defaultValues: { basic: { ...basic, type } } })
		const Component = bigCampMode ? BasicFieldsBig : BasicFieldsSmall
		return React.createElement(MantineProvider, null, React.createElement(ReadOnlyContext.Provider, { value: readOnly },
			React.createElement(FormProvider, methods, React.createElement(Component, { event: { ...event, bigCampMode, showDistrictInput } }))))
	}
	for (const bigCampMode of [false, true]) for (const showDistrictInput of [false, true]) for (const type of ['individual', 'group']) for (const readOnly of [false, true]) {
		const html = renderToStaticMarkup(React.createElement(Form, { bigCampMode, showDistrictInput, type, readOnly }))
		const input = html.match(/<input[^>]*id="district"[^>]*>/)?.[0]
		assert.equal(Boolean(input), showDistrictInput)
		if (input) {
			assert.equal(/disabled=""/.test(input), readOnly)
			assert.equal(/required=""/.test(input), bigCampMode && type === 'group')
		}
	}
})
