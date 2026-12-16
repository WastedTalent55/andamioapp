const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require.resolve('../src/config/db');
let connection;
require.cache[path] = {id: path, filename: path, loaded: true, exports: {getConnection: async () => connection}};
const projects = require('../src/services/projectService');
const quotes = require('../src/services/quoteService');
const controller = require('../src/controllers/projectController');
const quoteController = require('../src/controllers/quoteController');
const form = {project_name: 'Ficticio'};
const original = {id: 20, quote_id: 1};
function setup({status = 'enviada', current = 1, family = [original], fail, missing = false} = {}) {
  const events = [];
  const quote = {id: 3, root_quote_id: 1, customer_id: 12, is_current: current, status};
  connection = {
    beginTransaction() {events.push('begin');}, commit() {events.push('commit');},
    rollback() {events.push('rollback');}, release() {events.push('release');},
    async query(sql, args) {
      if (sql.includes('FOR UPDATE')) {
        if (sql.includes('FROM tenants')) return [[{id: 8}]];
        if (sql.includes('FROM projects')) {
          assert.match(sql, /LIMIT 2/);
          assert.deepEqual(args, [8, 8, 1, 1]);
          return [family];
        }
        if (sql.includes('SELECT *')) {
          assert.deepEqual(args, [3, 8]);
          events.push('lock');
          return [missing ? [] : [quote]];
        }
        assert.deepEqual(args, [1, 8]);
        return [[{id: 1}]];
      }
      let action;
      if (sql.includes('INSERT INTO projects')) {
        assert.deepEqual(args.slice(0, 4), [8, 3, 12, 'Ficticio']);
        action = 'create';
      } else if (sql.includes('UPDATE projects')) {
        assert.match(sql, /SET quote_id = \?\s+WHERE/);
        assert.deepEqual(args, [3, 20, 8]);
        action = 'link';
      } else {
        assert.match(sql, /is_current = 1\s+AND status <> 'aceptada'/);
        assert.deepEqual(args.slice(1), [3, 8]);
        action = args[0];
      }
      events.push(action);
      return [fail === action ? {affectedRows: 0} : {affectedRows: 1, insertId: 21}];
    }
  };
  return events;
}
test('initial check does not accept or write until submission', async () => {
  const events = setup({family: []});
  assert.deepEqual(await projects.acceptQuote(8, 3), {requiresProjectData: true});
  assert.deepEqual(events, ['begin','lock','commit','release']);
  await assert.rejects(projects.createProjectFromQuote(8, 3, {}), {code:'INVALID_PROJECT'});
  assert.equal((await projects.createProjectFromQuote(8, 3, form)).outcome, 'created');
  assert.deepEqual(events.slice(-4), ['create','aceptada','commit','release']);
});
for (const method of ['acceptQuote','createProjectFromQuote']) {
  test(method + ' relinks only the existing project and accepts only the revision', async () => {
    const events = setup();
    const result = await projects[method](8, 3, form);
    assert.equal(result.projectId, 20);
    assert.equal(result.outcome, 'updated');
    assert.deepEqual(events, ['begin','lock','link','aceptada','commit','release']);
  });
  test(method + ' skips both writes on repeated acceptance', async () => {
    const events = setup({status:'aceptada', family:[{id:20,quote_id:3}]});
    assert.equal((await projects[method](8, 3, form)).outcome, 'unchanged');
    assert.deepEqual(events, ['begin','lock','commit','release']);
  });
}
for (const fail of ['create','link','aceptada']) {
  test('rollback on failed ' + fail, async () => {
    const events = setup({fail, family: fail === 'create' ? [] : [original]});
    await assert.rejects(projects.createProjectFromQuote(8, 3, form));
    assert.deepEqual(events.slice(-3), [fail,'rollback','release']);
  });
}
async function http(handler, status) {
  const res = {statusCode:200, status(value){ this.statusCode=value; return this; }, json(data){this.body=data;}};
  await handler({user:{tenantId:8}, params:{id:3,quoteId:3}, body:{status}}, res);
  return res;
}
for (const [options,code] of [[{current:0},409],[{missing:true},404],[{status:'rechazada'},409],[{family:[original,original]},409]]) {
  test('acceptance blocks ' + JSON.stringify(options), async () => {
    const events = setup(options);
    assert.equal((await http(controller.acceptQuote)).statusCode, code);
    assert.deepEqual(events,['begin','lock','rollback','release']);
  });
}
for (const [options,status] of [[{},'aceptada'],[{current:0},'enviada'],[{status:'aceptada'},'rechazada'],[{status:'aceptada'},'borrador']]) {
  test('PATCH conflict ' + status + JSON.stringify(options), async () => {
    const events = setup(options);
    assert.equal((await http(quoteController.updateQuoteStatus,status)).statusCode,409);
    assert.deepEqual(events,['begin','lock','rollback','release']);
  });
}
test('ordinary changes still work and same state is a no-op', async () => {
  const events = setup();
  assert.equal(await quotes.updateQuoteStatus(3,8,'enviada'),true);
  assert.equal(await quotes.updateQuoteStatus(3,8,'rechazada'),true);
  assert.deepEqual(events,['begin','lock','commit','release','begin','lock','rechazada','commit','release']);
});
