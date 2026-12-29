import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

// Date-only inputs are interpreted in the process timezone by dayjs.
process.env.TZ = 'UTC'

// Match the other schema tests: bundle the TypeScript modules in memory.
const root = path.resolve(import.meta.dirname, '..')
const result = await build({
  stdin: {
    contents: `
      export { EventSchema } from './src/shared/schemas/event';
      export { PersonSchema, PersonSchemaForClient } from './src/shared/schemas/person';
      export { fiftyYearsAllergenKeys } from './src/shared/kp/fiftyYearsAllergens';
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
const filename = path.join(root, 'person-schema-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, PersonSchema, PersonSchemaForClient, fiftyYearsAllergenKeys } = testModule.exports

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const baseEvent = {
  eventId, name: 'Test camp', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
  bookingDeadline: '2027-06-01T00:00:00.000Z', fee: { feeStructure: 'free' }, kp: { kpStructure: 'basic' },
  consents: { consentsStructure: 'none' }, attendance: { attendanceStructure: 'whole' }, healthStructure: 'medical',
  emailSubjectTag: 'Camp', replyTo: 'camp@example.com', allParticipantEmails: false, customQuestions: [],
}
const basePerson = {
  personId: 'person-1', eventId, userId, basic: { name: 'Camper', dob: '2000-01-01' },
  attendance: {}, kp: { diet: 'vegan' }, health: {}, consents: undefined,
}
const makeEvent = (overrides = {}) => EventSchema.parse({ ...baseEvent, ...overrides })
const schemas = (event) => [PersonSchema(event), PersonSchemaForClient(event)]

function assertInvalid(schema, person, issuePath) {
  const parsed = schema.safeParse(person)
  assert.equal(parsed.success, false, `Expected invalid data at ${issuePath.join('.')}`)
  assert.ok(parsed.error.issues.some((issue) => assertPathEquals(issue.path, issuePath)), JSON.stringify(parsed.error.issues))
}

function assertPathEquals(actual, expected) {
  return actual.length === expected.length && actual.every((part, index) => part === expected[index])
}

test('server requires personId; client omits it and both apply common defaults', () => {
  const event = makeEvent()
  const { personId, ...withoutId } = basePerson
  assertInvalid(PersonSchema(event), withoutId, ['personId'])
  assert.equal(PersonSchema(event).parse(basePerson).personId, personId)
  for (const input of [basePerson, withoutId]) {
    const parsed = PersonSchemaForClient(event).parse(input)
    assert.equal('personId' in parsed, false)
    assert.equal(parsed.cancelled, false)
  }
  assert.equal(PersonSchema(event).parse(basePerson).cancelled, false)
  assert.equal(PersonSchema(event).parse({ ...basePerson, cancelled: true }).cancelled, true)
})

test('identifiers, basic details and optional top-level fields are validated', () => {
  for (const schema of schemas(makeEvent())) {
    for (const [person, issuePath] of [
      [{ ...basePerson, userId: 'invalid' }, ['userId']],
      [{ ...basePerson, eventId: 'invalid' }, ['eventId']],
      [{ ...basePerson, basic: { ...basePerson.basic, name: '' } }, ['basic', 'name']],
      [{ ...basePerson, basic: { ...basePerson.basic, dob: 'not-a-date' } }, ['basic', 'dob']],
      [{ ...basePerson, cancelled: 'false' }, ['cancelled']],
      [{ ...basePerson, firstAid: 'yes' }, ['firstAid']],
      [{ ...basePerson, createdAt: 'yesterday' }, ['createdAt']],
      [{ ...basePerson, updatedAt: 'today' }, ['updatedAt']],
    ]) assertInvalid(schema, person, issuePath)
    const parsed = schema.parse({ ...basePerson, firstAid: true, createdAt: 123, updatedAt: 456 })
    assert.equal(parsed.firstAid, true)
    assert.equal(parsed.createdAt, 123)
    assert.equal(parsed.updatedAt, 456)
  }
})

test('date of birth accepts ISO dates and datetimes within event-relative bounds', () => {
  for (const schema of schemas(makeEvent())) {
    for (const dob of ['2027-07-01', '1907-07-01', '2000-01-01T00:00:00.000Z']) {
      assert.equal(schema.parse({ ...basePerson, basic: { ...basePerson.basic, dob } }).basic.dob, dob)
    }
    for (const dob of ['2027-07-02', '1907-06-30', '2000-02-30', '01/01/2000']) {
      assertInvalid(schema, { ...basePerson, basic: { ...basePerson.basic, dob } }, ['basic', 'dob'])
    }
  }
})

test('participant email and vcamp role are required only when configured', () => {
  const emailEvent = makeEvent({ allParticipantEmails: true })
  const roleEvent = makeEvent({ fee: { feeStructure: 'vcamp', participant: { a: 1, b: 2 }, volunteer: { a: 3, b: 4 } } })
  for (const schema of schemas(emailEvent)) {
    for (const email of [undefined, '', 'not-an-email']) assertInvalid(schema, { ...basePerson, basic: { ...basePerson.basic, email } }, ['basic', 'email'])
    assert.equal(schema.parse({ ...basePerson, basic: { ...basePerson.basic, email: 'camper@example.com' } }).basic.email, 'camper@example.com')
  }
  for (const schema of schemas(roleEvent)) {
    for (const role of [undefined, 'organiser']) assertInvalid(schema, { ...basePerson, basic: { ...basePerson.basic, role } }, ['basic', 'role'])
    for (const role of ['participant', 'volunteer']) assert.equal(schema.parse({ ...basePerson, basic: { ...basePerson.basic, role } }).basic.role, role)
  }
  for (const schema of schemas(makeEvent())) assert.equal(schema.safeParse(basePerson).success, true)
})

test('KP structures validate diet, defaults, and their own fields', () => {
  for (const kpStructure of ['basic', 'large', 'fiftyYears']) {
    for (const schema of schemas(makeEvent({ kp: { kpStructure } }))) {
      for (const diet of ['omnivore', 'pescatarian', 'vegetarian', 'vegan']) assert.equal(schema.parse({ ...basePerson, kp: { diet } }).kp.diet, diet)
      for (const diet of [undefined, 'other']) assertInvalid(schema, { ...basePerson, kp: { diet } }, ['kp', 'diet'])
      if (kpStructure === 'basic') {
        assert.deepEqual(schema.parse({ ...basePerson, kp: { diet: 'vegan', details: 'Details', nut: true } }).kp, { diet: 'vegan', details: 'Details' })
        assertInvalid(schema, { ...basePerson, kp: { diet: 'vegan', details: 1 } }, ['kp', 'details'])
      }
      if (kpStructure === 'large') {
        const keys = ['nut', 'gluten', 'soya', 'dairy', 'egg', 'pork', 'chickpea', 'diabetic', 'contactMe']
        const defaults = schema.parse(basePerson).kp
        for (const key of keys) {
          assert.equal(defaults[key], false, key)
          assert.equal(schema.parse({ ...basePerson, kp: { diet: 'vegan', [key]: true } }).kp[key], true)
          assertInvalid(schema, { ...basePerson, kp: { diet: 'vegan', [key]: 'yes' } }, ['kp', key])
        }
        assert.equal(schema.parse({ ...basePerson, kp: { diet: 'vegan', preferences: 'Fruit' } }).kp.preferences, 'Fruit')
      }
      if (kpStructure === 'fiftyYears') {
        const defaults = schema.parse(basePerson).kp
        assert.equal(defaults.contactMe, false)
        for (const key of fiftyYearsAllergenKeys) {
          assert.equal(defaults.seriousAllergies[key], false, key)
          assert.equal(defaults.allergies[key], false, key)
          for (const category of ['seriousAllergies', 'allergies']) {
            const kp = { diet: 'vegan', [category]: { [key]: true } }
            const parsed = schema.parse({ ...basePerson, kp }).kp
            assert.equal(parsed[category][key], true)
            const otherCategory = category === 'allergies' ? 'seriousAllergies' : 'allergies'
            assert.equal(parsed[otherCategory][key], false)
            assertInvalid(schema, { ...basePerson, kp: { diet: 'vegan', [category]: { [key]: 'yes' } } }, ['kp', category, key])
          }
        }
        for (const category of ['seriousAllergies', 'allergies']) assertInvalid(schema, { ...basePerson, kp: { diet: 'vegan', [category]: [] } }, ['kp', category])
        const kp = { diet: 'vegan', seriousAllergiesOther: 'Kiwi', allergiesOther: 'Banana', preferences: 'Fruit', contactMe: true }
        const parsed = schema.parse({ ...basePerson, kp }).kp
        for (const key of ['seriousAllergiesOther', 'allergiesOther', 'preferences', 'contactMe']) assert.equal(parsed[key], kp[key])
      }
    }
  }
})

test('attendance structures validate selected nights and configured options', () => {
  for (const schema of schemas(makeEvent())) {
    assert.deepEqual(schema.parse({ ...basePerson, attendance: { ignored: true } }).attendance, {})
    assertInvalid(schema, { ...basePerson, attendance: undefined }, ['attendance'])
  }
  for (const schema of schemas(makeEvent({ attendance: { attendanceStructure: 'freechoice' } }))) {
    for (const bitMask of [1, 7]) assert.equal(schema.parse({ ...basePerson, attendance: { bitMask } }).attendance.bitMask, bitMask)
    for (const bitMask of [undefined, 0, -1, '1']) assertInvalid(schema, { ...basePerson, attendance: { bitMask } }, ['attendance', 'bitMask'])
  }
  const event = makeEvent({ attendance: { attendanceStructure: 'options', attendanceOptions: [{ option: 'Weekend' }, { option: 'Full week' }] } })
  for (const schema of schemas(event)) {
    for (const option of ['Weekend', 'Full week']) assert.equal(schema.parse({ ...basePerson, attendance: { option } }).attendance.option, option)
    for (const option of [undefined, '', 'weekend', 'Other']) assertInvalid(schema, { ...basePerson, attendance: { option } }, ['attendance', 'option'])
  }
})

test('health structures validate optional fields and required GP details', () => {
  for (const schema of schemas(makeEvent({ healthStructure: 'medical' }))) {
    assert.deepEqual(schema.parse({ ...basePerson, health: { medical: 'Asthma', accessibility: 'ignored' } }).health, { medical: 'Asthma' })
    assertInvalid(schema, { ...basePerson, health: { medical: true } }, ['health', 'medical'])
  }
  for (const schema of schemas(makeEvent({ healthStructure: 'medicalAccessibility' }))) {
    assert.deepEqual(schema.parse(basePerson).health, { contactMe: false })
    const health = { medical: 'Asthma', accessibility: 'Step-free access', contactMe: true }
    assert.deepEqual(schema.parse({ ...basePerson, health }).health, health)
    assertInvalid(schema, { ...basePerson, health: { contactMe: 'yes' } }, ['health', 'contactMe'])
    assertInvalid(schema, { ...basePerson, health: { accessibility: 1 } }, ['health', 'accessibility'])
  }
  const health = { gpSurgeryName: 'Surgery', gpAddress: 'Address', gpPhoneNumber: '12345' }
  for (const schema of schemas(makeEvent({ healthStructure: 'medicalFiftyYears' }))) {
    assert.deepEqual(schema.parse({ ...basePerson, health }).health, { ...health, contactMe: false })
    for (const key of Object.keys(health)) {
      for (const value of [undefined, '', 123]) assertInvalid(schema, { ...basePerson, health: { ...health, [key]: value } }, ['health', key])
    }
    const complete = { ...health, accessibility: 'Ramp', contactMe: true, medicalConditions: 'Asthma', medications: 'Inhaler' }
    assert.deepEqual(schema.parse({ ...basePerson, health: complete }).health, complete)
    for (const key of ['accessibility', 'medicalConditions', 'medications']) assertInvalid(schema, { ...basePerson, health: { ...health, [key]: true } }, ['health', key])
    assertInvalid(schema, { ...basePerson, health: { ...health, contactMe: 'yes' } }, ['health', 'contactMe'])
  }
})

test('none, photo and vcamp consents validate their own answers', () => {
  for (const schema of schemas(makeEvent())) {
    assert.equal(schema.parse(basePerson).consents, undefined)
    assertInvalid(schema, { ...basePerson, consents: {} }, ['consents'])
  }
  for (const schema of schemas(makeEvent({ consents: { consentsStructure: 'photo' } }))) {
    for (const photo of ['Yes', 'No']) assert.deepEqual(schema.parse({ ...basePerson, consents: { photo, activities: 'Yes' } }).consents, { photo })
    for (const photo of [undefined, 'Maybe', true]) assertInvalid(schema, { ...basePerson, consents: { photo } }, ['consents', 'photo'])
    assertInvalid(schema, basePerson, ['consents'])
  }
  for (const schema of schemas(makeEvent({ consents: { consentsStructure: 'vcamp' } }))) {
    for (const answer of ['Yes', 'No']) {
      const consents = { photo: answer, activities: answer, rse: answer }
      assert.deepEqual(schema.parse({ ...basePerson, consents }).consents, consents)
    }
    for (const key of ['photo', 'activities', 'rse']) {
      assertInvalid(schema, { ...basePerson, consents: { photo: 'Yes', activities: 'Yes', [key]: 'Maybe' } }, ['consents', key])
    }
    for (const key of ['photo', 'activities']) {
      assertInvalid(schema, { ...basePerson, consents: { photo: 'Yes', activities: 'Yes', [key]: undefined } }, ['consents', key])
    }
  }
})

test('no-consent events accept a missing consents property', { todo: 'Current schema requires the property to be explicitly undefined' }, () => {
  const { consents, ...person } = basePerson
  for (const schema of schemas(makeEvent())) assert.equal(schema.safeParse(person).success, true)
})

test('vcamp RSE consent is required for teenagers but not younger children or adults', () => {
  const event = makeEvent({ consents: { consentsStructure: 'vcamp' } })
  const consents = { photo: 'Yes', activities: 'No' }
  for (const schema of schemas(event)) {
    for (const dob of ['2015-06-30', '2009-07-02']) {
      const person = { ...basePerson, basic: { ...basePerson.basic, dob }, consents }
      assertInvalid(schema, person, ['consents', 'rse'])
      for (const rse of ['Yes', 'No']) assert.equal(schema.parse({ ...person, consents: { ...consents, rse } }).consents.rse, rse)
    }
    for (const dob of ['2015-07-02', '2009-07-01', '2000-01-01']) {
      assert.equal(schema.safeParse({ ...basePerson, basic: { ...basePerson.basic, dob }, consents }).success, true)
    }
  }
})

test('vcamp RSE consent is required on the twelfth birthday', { todo: 'Current refinement excludes the exact twelfth birthday' }, () => {
  const event = makeEvent({ consents: { consentsStructure: 'vcamp' } })
  const person = { ...basePerson, basic: { ...basePerson.basic, dob: '2015-07-01' }, consents: { photo: 'Yes', activities: 'No' } }
  for (const schema of schemas(event)) assertInvalid(schema, person, ['consents', 'rse'])
})

test('event options compose across both schemas', () => {
  const kps = [{ kpStructure: 'basic' }, { kpStructure: 'large' }, { kpStructure: 'fiftyYears' }]
  const attendances = [
    [{ attendanceStructure: 'whole' }, {}],
    [{ attendanceStructure: 'freechoice' }, { bitMask: 1 }],
    [{ attendanceStructure: 'options', attendanceOptions: [{ option: 'Weekend' }] }, { option: 'Weekend' }],
  ]
  const consentOptions = [[{ consentsStructure: 'none' }, undefined], [{ consentsStructure: 'photo' }, { photo: 'Yes' }], [{ consentsStructure: 'vcamp' }, { photo: 'Yes', activities: 'No' }]]
  const healthOptions = [['medical', {}], ['medicalAccessibility', {}], ['medicalFiftyYears', { gpSurgeryName: 'Surgery', gpAddress: 'Address', gpPhoneNumber: '12345' }]]
  const fees = [{ feeStructure: 'free' }, { feeStructure: 'vcamp', participant: { a: 1, b: 2 }, volunteer: { a: 3, b: 4 } }]
  for (const kp of kps) for (const [attendance, personAttendance] of attendances) for (const [consents, personConsents] of consentOptions) {
    for (const [healthStructure, health] of healthOptions) for (const fee of fees) for (const allParticipantEmails of [false, true]) {
      const event = makeEvent({ kp, attendance, consents, healthStructure, fee, allParticipantEmails })
      const basic = { ...basePerson.basic, ...(allParticipantEmails && { email: 'camper@example.com' }), ...(fee.feeStructure === 'vcamp' && { role: 'participant' }) }
      const person = { ...basePerson, basic, attendance: personAttendance, consents: personConsents, health }
      for (const schema of schemas(event)) {
        const parsed = schema.safeParse(person)
        assert.equal(parsed.success, true, JSON.stringify({ kp, attendance, consents, healthStructure, fee, allParticipantEmails, issues: parsed.error?.issues }))
      }
    }
  }
})