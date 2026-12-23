import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

const root = path.resolve(import.meta.dirname, '..')
const result = await build({
  stdin: {
    contents: `
      export { PersonSchema } from './src/shared/schemas/person';
      export { DBPerson } from './src/lambda/dynamo';
      export { personFields } from './src/shared/personFields';
      export { MedicalFiftyYearsHealth } from './src/shared/health/medicalFiftyYears';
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
const filename = path.join(root, 'fifty-years-health-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { PersonSchema, DBPerson, personFields, MedicalFiftyYearsHealth } = testModule.exports
const require = createRequire(import.meta.url)
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { Grid, MantineProvider } = require('@mantine/core')
const { FormProvider, useForm } = require('react-hook-form')

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const event = {
  eventId, startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
  fee: { feeStructure: 'free' }, kp: { kpStructure: 'basic' }, consents: { consentsStructure: 'none' },
  attendance: { attendanceStructure: 'whole' }, healthStructure: 'medicalFiftyYears', bigCampMode: false,
}
const person = {
  personId: 'person-1', eventId, userId, basic: { name: 'Camper', dob: '2000-01-01' },
  attendance: {}, kp: { diet: 'vegan' }, health: {},
}

const parseHealth = (health) => PersonSchema(event).parse({ ...person, health }).health

test('unchecked and checked preferences are optional booleans and persist', () => {
  assert.equal(parseHealth({}).contactMe, false)
  for (const contactMe of [false, true]) {
    const parsed = PersonSchema(event).parse({ ...person, health: { contactMe, gpSurgeryName: 'Surgery' } })
    const item = DBPerson.create(parsed).params().Item
    assert.equal(item.health.contactMe, contactMe)
    assert.equal(item.health.gpSurgeryName, 'Surgery')
  }
})

test('legacy Yes/No answers are preserved, but explicit checkbox changes take precedence', () => {
  assert.equal(parseHealth({ accessibilityContactMe: 'Yes' }).contactMe, true)
  assert.equal(parseHealth({ accessibilityContactMe: 'No' }).contactMe, false)
  assert.equal(parseHealth({ accessibilityContactMe: 'Yes', contactMe: false }).contactMe, false)
  assert.equal(parseHealth({ accessibilityContactMe: 'No', contactMe: true }).contactMe, true)
  const field = personFields(event).find((field) => field.name === 'Accessibility Contact Me')
  assert.equal(field.accessor({ p: { ...person, health: { accessibilityContactMe: 'Yes' } }, b: {} }), '✅')
  assert.equal(field.accessor({ p: { ...person, health: { accessibilityContactMe: 'Yes', contactMe: false } }, b: {} }), '')
})

test('the health form renders a checkbox and initializes legacy yes answers', () => {
  const Section = new MedicalFiftyYearsHealth().PersonFormSection
  function Form({ health }) {
    const methods = useForm({ defaultValues: { people: [{ health }] } })
    return React.createElement(MantineProvider, null,
      React.createElement(FormProvider, methods, React.createElement(Grid, null, React.createElement(Section, { index: 0 }))))
  }
  for (const [health, checked] of [[{}, false], [{ accessibilityContactMe: 'Yes' }, true], [{ accessibilityContactMe: 'Yes', contactMe: false }, false]]) {
    const html = renderToStaticMarkup(React.createElement(Form, { health }))
    const checkbox = html.match(/<input[^>]*type="checkbox"[^>]*>/)?.[0]
    assert.ok(checkbox)
    assert.equal(/\bchecked=""/.test(checkbox), checked)
    assert.doesNotMatch(html, /type="radio"/)
  }
})
