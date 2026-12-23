import assert from 'node:assert/strict'
import { createRequire, Module } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
import { build } from 'esbuild'

const root = path.resolve(import.meta.dirname, '..')
const mocks = {
  '../../../dynamo': `
    export const DB = {};
    export const DBUser = { find: () => ({ go: async () => ({ data: [globalThis.roleMfaTest.user] }) }) };
    export const DBRole = { create: role => ({ go: async () => { globalThis.roleMfaTest.created.push(role) } }) };
  `,
  '../../../asyncTasks/asyncTaskQueuer': `export const enqueueAsyncTask = async task => { globalThis.roleMfaTest.tasks.push(task) }`,
  '../../../googleAuthClientHack': `export const getAuthClientForScope = async () => { globalThis.roleMfaTest.authCalls++; return {} }`,
  '../../../utils': `export const HandlerWrapperLoggedIn = (_permission, handler) => handler`,
  '@googleapis/admin': `export const admin = () => ({ users: { get: async () => {
    globalThis.roleMfaTest.directoryCalls++;
    if (globalThis.roleMfaTest.directoryError) throw new Error('Directory error');
    return { data: globalThis.roleMfaTest.directoryUser };
  } } })`,
}
const result = await build({
  stdin: {
    contents: `
      export { EventSchema, EventSchemaWhenCreating } from './src/shared/schemas/event';
      export { DBEvent } from './src/lambda/dynamo';
      export { createRole } from './src/lambda/endpoints/event/manage/createRole';
    `,
    resolveDir: root,
    loader: 'ts',
  },
  plugins: [{
    name: 'role-handler-mocks',
    setup(build) {
      build.onResolve({ filter: /.*/ }, args => {
        if (args.importer.endsWith('createRole.ts') && Object.hasOwn(mocks, args.path)) return { path: args.path, namespace: 'role-test-mock' }
      })
      build.onLoad({ filter: /.*/, namespace: 'role-test-mock' }, args => ({ contents: mocks[args.path], loader: 'js' }))
    },
  }],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  packages: 'external',
  loader: { '.module.css': 'text', '.css': 'text' },
  write: false,
})
const filename = path.join(root, 'event-role-mfa-test-bundle.cjs')
const testModule = new Module(filename)
testModule.filename = filename
testModule.paths = Module._nodeModulePaths(root)
testModule.require = createRequire(filename)
testModule._compile(result.outputFiles[0].text, filename)
const { EventSchema, EventSchemaWhenCreating, DBEvent, createRole } = testModule.exports

const eventId = '01900000-0000-7000-8000-000000000001'
const userId = '01900000-0000-7000-8000-000000000002'
const event = {
  eventId, name: 'Camp', startDate: '2027-07-01T00:00:00.000Z', endDate: '2027-07-08T00:00:00.000Z',
  bookingDeadline: '2027-06-01T00:00:00.000Z', fee: { feeStructure: 'free' }, kp: { kpStructure: 'basic' },
  consents: { consentsStructure: 'none' }, attendance: { attendanceStructure: 'whole' }, emailSubjectTag: 'Camp', replyTo: 'camp@example.com',
  bigCampMode: false, organisations: false, applicationsRequired: false, allParticipantEmails: false, howDidYouHear: false, customQuestions: [],
}

async function assignRole(eventOptions, role = 'manager', overrides = {}) {
  const state = globalThis.roleMfaTest = {
    user: { userId, name: 'Manager', isWoodcraft: true, sub: 'google-oauth2|123' },
    directoryUser: { orgUnitPath: '/allowed', isEnrolledIn2Sv: true },
    created: [], tasks: [], authCalls: 0, directoryCalls: 0,
    ...overrides,
  }
  const res = {
    locals: { user: { name: 'Admin' }, event: EventSchema.parse({ ...event, ...eventOptions }), config: { BIG_ROLE_OU_ALLOWLIST: ['/allowed'] }, logger: { logToPath() {} } },
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this },
  }
  await createRole({ body: { role: { eventId, userId, role } } }, res)
  return { state, res }
}

test('events without the option default to disabled regardless of big camp mode', () => {
  for (const bigCampMode of [false, true]) {
    const existing = EventSchema.parse({ ...event, bigCampMode })
    assert.equal(existing.requireWoodcraftMfaForRoles, false)
    const created = EventSchemaWhenCreating.parse({ ...event, bigCampMode })
    assert.equal(created.requireWoodcraftMfaForRoles, false)
    assert.equal(DBEvent.create({ ...event, bigCampMode }).params().Item.requireWoodcraftMfaForRoles, false)
    for (const enabled of [false, true]) {
      const configured = EventSchema.parse({ ...event, bigCampMode, requireWoodcraftMfaForRoles: enabled })
      assert.equal(configured.requireWoodcraftMfaForRoles, enabled)
      assert.equal(DBEvent.create(configured).params().Item.requireWoodcraftMfaForRoles, enabled)
      assert.equal(DBEvent.put(configured).params().Item.requireWoodcraftMfaForRoles, enabled)
    }
  }
  assert.equal(EventSchema.safeParse({ ...event, requireWoodcraftMfaForRoles: 'true' }).success, false)
})

test('explicit option controls checks independently of big camp mode', async () => {
  for (const bigCampMode of [false, true]) {
    for (const enabled of [false, true]) {
      const { state, res } = await assignRole({ bigCampMode, requireWoodcraftMfaForRoles: enabled })
      assert.equal(state.directoryCalls, Number(enabled))
      assert.equal(state.created.length, 1)
      assert.equal(state.tasks.length, 2)
      assert.equal(res.body.role.role, 'manager')
    }
  }
})

test('events without the option do not enforce the check, and amend roles remain exempt', async () => {
  for (const bigCampMode of [false, true]) {
    const { state } = await assignRole({ bigCampMode })
    assert.equal(state.directoryCalls, 0)
  }
  const { state } = await assignRole({ requireWoodcraftMfaForRoles: true }, 'amend', { user: { userId, name: 'User', isWoodcraft: false } })
  assert.equal(state.authCalls, 0)
  assert.equal(state.created.length, 1)
})

test('all non-amend event roles require the account checks when enabled', async () => {
  for (const role of ['owner', 'manager', 'viewer', 'comms', 'finance']) {
    const { state, res } = await assignRole({ requireWoodcraftMfaForRoles: true }, role, { user: { userId, name: 'User', isWoodcraft: false } })
    assert.equal(res.statusCode, 400)
    assert.equal(state.created.length, 0)
  }
  const { state } = await assignRole({ bigCampMode: true, requireWoodcraftMfaForRoles: false }, 'owner', { user: { userId, name: 'User', isWoodcraft: false } })
  assert.equal(state.authCalls, 0)
  assert.equal(state.created.length, 1)
})

test('enabled checks reject non-Woodcraft, directory, OU, and MFA failures', async () => {
  const cases = [
    { overrides: { user: { userId, name: 'User', isWoodcraft: false } }, message: /not a Woodcraft/ },
    { overrides: { directoryError: true }, message: /not a Woodcraft/ },
    { overrides: { directoryUser: { orgUnitPath: '/other', isEnrolledIn2Sv: true } }, message: /allowed OU/ },
    { overrides: { directoryUser: { orgUnitPath: '/allowed', isEnrolledIn2Sv: false } }, message: /2FA enabled/ },
  ]
  for (const { overrides, message } of cases) {
    const { state, res } = await assignRole({ requireWoodcraftMfaForRoles: true }, 'manager', overrides)
    assert.equal(res.statusCode, 400)
    assert.match(res.body.message, message)
    assert.equal(state.created.length, 0)
    assert.equal(state.tasks.length, 0)
  }
})