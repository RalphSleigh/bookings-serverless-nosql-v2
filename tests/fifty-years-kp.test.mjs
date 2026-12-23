import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

// Bundle the TypeScript entry points in memory so these tests need no extra runner.
const root = path.resolve(import.meta.dirname, '..')
const result = await build({
  stdin: {
    contents: `
      export { EventSchema } from './src/shared/schemas/event';
      export { PersonSchema } from './src/shared/schemas/person';
      export { getKPType } from './src/shared/kp/kp';
      export { fiftyYearsAllergens } from './src/shared/kp/fiftyYearsAllergens';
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
const filename = path.join(root, 'fifty-years-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, PersonSchema, getKPType, fiftyYearsAllergens, DBPerson, DBEvent } = testModule.exports

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const event = {
  eventId, name: 'Fifty Years', description: '', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
  bookingDeadline: '2027-06-01T00:00:00.000Z', fee: { feeStructure: 'free' }, kp: { kpStructure: 'fiftyYears' },
  consents: { consentsStructure: 'none' }, attendance: { attendanceStructure: 'whole' }, emailSubjectTag: 'Camp', replyTo: 'camp@example.com',
  bigCampMode: false, organisations: false, applicationsRequired: false, allParticipantEmails: false, howDidYouHear: false, customQuestions: [],
  emailTemplates: 'default', dobInput: 'date',
}
const person = {
  personId: 'person-1', eventId, userId, cancelled: false, basic: { name: 'Camper', dob: '2000-01-01' }, attendance: {}, health: {},
  kp: { diet: 'vegetarian', seriousAllergies: ['Peanuts', 'Quorn'], seriousAllergiesOther: 'Kiwi', allergies: ['Milk'], allergiesOther: 'Banana', preferences: 'Likes apples', contactMe: true },
}

test('Fifty Years is selectable and accepted by event and database schemas', () => {
  assert.equal(EventSchema.parse(event).kp.kpStructure, 'fiftyYears')
  assert.equal(getKPType(event).typeName, 'fiftyYears')
  assert.equal(DBEvent.create(event).params().Item.kp.kpStructure, 'fiftyYears')
})

test('allergy responses survive validation and database create and update', () => {
  const parsed = PersonSchema(event).parse(person)
  assert.deepEqual(parsed.kp, person.kp)
  const item = DBPerson.create(parsed).params().Item
  assert.deepEqual(item.kp, person.kp)
  const update = DBPerson.patch(parsed).set({ kp: parsed.kp }).params()
  assert.ok(JSON.stringify(update.ExpressionAttributeValues).includes('Kiwi'))
  assert.ok(JSON.stringify(update.ExpressionAttributeValues).includes('Banana'))
})

test('all options are accepted in both categories, with independent defaults', () => {
  const allergens = Object.values(fiftyYearsAllergens)
  assert.equal(fiftyYearsAllergens.peanuts, 'Peanuts')
  const parsed = PersonSchema(event).parse({ ...person, kp: { diet: 'vegan', seriousAllergies: allergens, allergies: allergens } })
  assert.deepEqual(parsed.kp.seriousAllergies, allergens)
  assert.deepEqual(parsed.kp.allergies, allergens)
  const defaults = PersonSchema(event).parse({ ...person, kp: { diet: 'vegan' } }).kp
  assert.deepEqual(defaults.seriousAllergies, [])
  assert.deepEqual(defaults.allergies, [])
  assert.equal(defaults.contactMe, false)
  assert.equal(PersonSchema(event).safeParse({ ...person, kp: { diet: 'vegan', allergies: ['Not an option'] } }).success, false)
})

test('management export fields include both allergy categories and contact preference', () => {
  const fields = getKPType(event).PersonFields(event)
  const values = Object.fromEntries(fields.map((field) => [field.name, field.accessor({ p: person, b: {} })]))
  assert.match(values['Serious/airborne allergies'], /Peanuts.*Quorn.*Other: Kiwi/)
  assert.match(values['Allergies/intolerances'], /Milk.*Other: Banana/)
  assert.equal(values['Diet Preferences'], 'Likes apples')
  assert.equal(values['Diet Contact Me'], true)
})

test('existing KP schemas continue to validate their own data', () => {
  const basic = { ...event, kp: { kpStructure: 'basic' } }
  const large = { ...event, kp: { kpStructure: 'large' } }
  assert.deepEqual(PersonSchema(basic).parse({ ...person, kp: { diet: 'omnivore', details: 'details' } }).kp, { diet: 'omnivore', details: 'details' })
  const largeKP = PersonSchema(large).parse({ ...person, kp: { diet: 'vegan', nut: true } }).kp
  assert.equal(largeKP.nut, true)
  assert.equal(largeKP.contactMe, false)
})