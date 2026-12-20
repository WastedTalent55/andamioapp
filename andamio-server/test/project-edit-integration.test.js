const test = require('node:test');
const assert = require('node:assert/strict');

test('AND-006 partial edits and concurrent project changes in isolated MySQL',
  {skip: !process.env.ANDAMIO_TEST_CONFIG}, async t => {
    const pool = await require('./isolated-db.cjs')();
    t.after(() => pool.end());
    const db = require.resolve('../src/config/db');
    require.cache[db] = {id: db, filename: db, loaded: true, exports: pool};
    const quotes = require('../src/services/quoteService');
    const projects = require('../src/services/projectService');
    const body = {customer_id: 101, evaluation_id: null, delivery_time: 2, total_amount: 125, items: []};
    const quote = await quotes.createQuote(101, body);
    const initial = {project_name: 'Visita', start_date: '2028-03-01', estimated_end_date: '2028-02-29', notes: 'A'};
    const {projectId: id} = await projects.createProjectFromQuote(101, quote, initial);
    const read = () => projects.getProjectById(id, 101);
    const update = data => projects.updateProject(id, 101, data);
    const before = await read();
    assert.equal(await projects.updateProject(id, 202, {notes: 'Otro'}), false);
    assert.equal(await projects.updateProject(2147483647, 101, {notes: 'Otro'}), false);
    assert.equal((await read()).notes, 'A');
    for (const status of ['activo', 'pausado', 'finalizado', 'cancelado']) {
      await update({status});
      await update({project_name: 'Obra ' + status});
      await update({notes: status});
      const row = await read();
      assert.equal(row.status, status);
      assert.equal(row.project_name, 'Obra ' + status);
      assert.equal(row.notes, status);
      assert.equal(row.start_date, initial.start_date);
      assert.equal(row.estimated_end_date, initial.estimated_end_date);
      assert.equal(row.quote_id, quote);
      assert.equal(await update({notes: status}), true);
    }
    await assert.rejects(update({start_date: '2028-03-02'}), {code: 'INVALID_PROJECT'});
    await update({start_date: '2028-02-29'});
    await update({estimated_end_date: '2028-03-31'});
    await update({start_date: null, estimated_end_date: null, notes: null});
    const cleared = await read();
    for (const key of ['start_date', 'estimated_end_date', 'notes']) assert.equal(cleared[key], null);
    const dates = await Promise.allSettled([update({start_date: '2028-05-01'}), update({estimated_end_date: '2028-04-30'})]);
    assert.equal(dates.filter(r => r.status === 'fulfilled').length, 1);
    assert.equal(dates.find(r => r.status === 'rejected').reason.code, 'INVALID_PROJECT');
    const {quoteId} = await quotes.updateQuote(quote, 101, {...body, total_amount: 220});
    const edit = {project_name: 'Obra', notes: 'B', start_date: '2028-02-29', estimated_end_date: '2028-03-01'};
    await Promise.all([update(edit), update({status: 'pausado'}), projects.acceptQuote(101, quoteId)]);
    const after = await read();
    for (const [key, value] of Object.entries(edit)) assert.equal(after[key], value);
    assert.equal(after.status, 'pausado');
    assert.equal(after.quote_id, quoteId);
    assert.equal(Number(after.total_amount), 220);
    assert.equal(after.customer_id, before.customer_id);
    assert.deepEqual(after.created_at, before.created_at);
    await update({notes: 'C'});
    assert.equal((await read()).quote_id, quoteId);
  });
