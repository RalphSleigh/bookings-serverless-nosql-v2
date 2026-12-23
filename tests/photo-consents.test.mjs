import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

const require = createRequire(import.meta.url)
const { MantineProvider } = require('@mantine/core')
const { FormProvider, useForm } = require('react-hook-form')

const root = path.resolve(import.meta.dirname, '..')
const result = await build({
  stdin: {
    contents: `
      export { EventSchema } from './src/shared/schemas/event';
      export { PersonSchema, PersonSchemaForClient, PersonSchemaForType } from './src/shared/schemas/person';
      export { ConsentsOptions, getConsentsType } from './src/shared/consents/consents';
      export { personFields } from './src/shared/personFields';
      export { DBPerson, DBEvent } from './src/lambda/dynamo';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  loader: { '.module.css': 'text', '.css': 'text' },
  write: false,
})
const filename = path.join(root, 'photo-consents-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, PersonSchema, PersonSchemaForClient, PersonSchemaForType, ConsentsOptions, getConsentsType, personFields, DBPerson, DBEvent } = testModule.exports

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const event = {
  eventId, name: 'Camp', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
  bookingDeadline: '2027-06-01T00:00:00.000Z', fee: { feeStructure: 'free' }, kp: { kpStructure: 'basic' },
  consents: { consentsStructure: 'photo' }, attendance: { attendanceStructure: 'whole' }, emailSubjectTag: 'Camp', replyTo: 'camp@example.com',
  bigCampMode: false, organisations: false, applicationsRequired: false, allParticipantEmails: false, howDidYouHear: false, customQuestions: [],
}
const person = {
  personId: 'person-1', eventId, userId, basic: { name: 'Camper', dob: '2012-01-01T00:00:00.000Z' }, attendance: {}, health: {}, kp: { diet: 'vegan' },
}

test('photo consent is selectable and can be stored on an event', () => {
  assert.ok(ConsentsOptions.includes('photo'))
  assert.equal(EventSchema.parse(event).consents.consentsStructure, 'photo')
  assert.equal(getConsentsType(event).typeName, 'photo')
  assert.equal(DBEvent.create(event).params().Item.consents.consentsStructure, 'photo')
})

test('photo responses are required, validated, and stored without other consents', () => {
  for (const schema of [PersonSchema(event), PersonSchemaForClient(event)]) {
    for (const photo of ['Yes', 'No']) {
      assert.deepEqual(schema.parse({ ...person, consents: { photo } }).consents, { photo })
    }
    assert.equal(schema.safeParse(person).success, false)
    assert.equal(schema.safeParse({ ...person, consents: { photo: 'Maybe' } }).success, false)
  }
  const parsed = PersonSchema(event).parse({ ...person, consents: { photo: 'No' } })
  assert.deepEqual(PersonSchemaForType.parse(parsed).consents, { photo: 'No' })
  assert.deepEqual(DBPerson.create(parsed).params().Item.consents, { photo: 'No' })
})

test('existing vcamp and no-consent validation remains unchanged', () => {
  const vcamp = { ...event, consents: { consentsStructure: 'vcamp' } }
  const none = { ...event, consents: { consentsStructure: 'none' } }
  assert.equal(PersonSchema(none).safeParse(person).success, true)
  assert.equal(PersonSchema(vcamp).safeParse({ ...person, consents: { photo: 'Yes' } }).success, false)
  assert.equal(PersonSchema(vcamp).safeParse({ ...person, consents: { photo: 'Yes', activities: 'No' } }).success, false)
  const consents = { photo: 'Yes', activities: 'No', rse: 'Yes' }
  const parsed = PersonSchema(vcamp).parse({ ...person, consents })
  assert.deepEqual(PersonSchemaForType.parse(parsed).consents, consents)
})

test('photo-only form and management fields exclude other consent questions', () => {
  const FormSection = getConsentsType(event).FormSection
  function Form() {
    const form = useForm({ defaultValues: { people: [{ consents: {} }] } })
    return React.createElement(FormProvider, form, React.createElement(FormSection, { index: 0 }))
  }
  const html = renderToStaticMarkup(React.createElement(MantineProvider, null, React.createElement(Form)))
  assert.match(html, /Image Consent:/)
  assert.doesNotMatch(html, /Adventurous Activities Consent:|Relations &amp; Sex Education Consent:/)
  const fields = personFields(event)
  const photo = fields.find((field) => field.name === 'Photo Consent')
  assert.equal(photo.enabled(event), true)
  assert.equal(photo.accessor({ p: { ...person, consents: { photo: 'No' } } }), '❌')
  assert.equal(fields.find((field) => field.name === 'Activity Consent').enabled(event), false)
  assert.equal(fields.find((field) => field.name === 'RSE Consent').enabled(event), false)
})