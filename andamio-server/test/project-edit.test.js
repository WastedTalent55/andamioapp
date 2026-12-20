const test = require('node:test');
const assert = require('node:assert/strict');
const path = require.resolve('../src/config/db');
let connection;
require.cache[path] = {id: path, filename: path, loaded: true, exports: {getConnection: async () => connection}};
const projects = require('../src/services/projectService');
const controller = require('../src/controllers/projectController');

test('rejects invalid identifiers and bodies before obtaining a connection', async () => {
  const invalid = {code: 'INVALID_PROJECT'};
  for (const id of [0, -1, '2x', '1.5', '1e2', '9007199254740992']) {
    await assert.rejects(projects.updateProject(id, 101, {notes: null}), invalid);
  }
  for (const data of [null, [], {}, 'abc', {project_name: ' '}, {project_name: null}, {project_name: 42},
    {project_name: 'a'.repeat(256)}, {notes: 'á'.repeat(32768)}, {notes: 2}, {status: 'otro'}, {status: null},
    ...['quote_id', 'customer_id', 'tenant_id', 'address_id', 'full_address', 'total_amount', 'items',
      'materials', 'down_payment_percent', 'created_at', 'id'].map(key => ({notes: 'A', [key]: 1})),
    ...['2025-02-29', '1900-02-29', '2026-04-31', '2026-00-01', '2026-1-1', '2026-12-01T00:00:00Z',
      false, 42].map(start_date => ({start_date}))]) {
    await assert.rejects(projects.updateProject(7, 101, data), invalid);
  }
});

test('locks tenant row, binds only changed fields and accepts unchanged rows', async () => {
  const calls = [];
  connection = {
    beginTransaction() {}, commit() {}, release() {}, rollback() {},
    async query(query, args) {
      if (query.sql) {
        assert.match(query.sql, /id = \? AND tenant_id = \? FOR UPDATE/);
        assert.deepEqual(query.dateStrings, ['DATE']);
        assert.deepEqual(args, [7, 101]);
        return [[{start_date: null, estimated_end_date: null}]];
      }
      assert.match(query, /WHERE id = \? AND tenant_id = \?/);
      calls.push(args);
      return [{affectedRows: 0, changedRows: 0}];
    }
  };
  for (const [key, value] of Object.entries({project_name: 'A', start_date: '2000-02-29',
    estimated_end_date: null, notes: null, status: 'pausado'})) {
    assert.equal(await projects.updateProject(7, 101, {[key]: value}), true);
    assert.deepEqual(calls.pop(), [key, value, 7, 101]);
  }
});

test('returns safe HTTP errors and rolls back failed writes', async () => {
  let rolledBack = false;
  connection = {
    beginTransaction() {}, commit() {}, release() {}, rollback() {rolledBack = true;},
    async query(sql, args) {
      if (sql.sql) return [args[1] === 101 ? [{start_date: null, estimated_end_date: null}] : []];
      throw new Error('internal');
    }
  };
  for (const [tenantId, body, expected] of [[101, {status: 'x'}, 400], [202, {notes: null}, 404], [101, {notes: 'x'}, 500]]) {
    const res = {status(code) {this.code = code; return this;}, json(value) {this.body = value;}};
    await controller.updateProject({params: {id: '7'}, user: {tenantId}, body}, res);
    assert.equal(res.code, expected);
    assert.ok(!JSON.stringify(res.body).includes('internal'));
  }
  assert.ok(rolledBack);
});
