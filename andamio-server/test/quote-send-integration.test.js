const {test} = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');

test('Confirmed sends through the quote and board API', {skip: !process.env.ANDAMIO_TEST_CONFIG}, async t => {
  const pool = await require('./isolated-db.cjs')();
  t.after(() => pool.end());
  const db = require.resolve('../src/config/db');
  require.cache[db] = {id: db, filename: db, loaded: true, exports: pool};
  const quotes = require('../src/services/quoteService');
  const projects = require('../src/services/projectService');
  const model = require('../src/models/quoteModel');
  const secret = crypto.randomBytes(32).toString('hex');
  process.env.JWT_SECRET = secret;
  const app = express();
  app.use(express.json());
  app.use('/api/quotes', require('../src/routes/quoteRoutes'));
  app.use('/api/board', require('../src/routes/boardRoutes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = 'http://127.0.0.1:' + server.address().port + '/api/';
  async function api(path, body, expected = 200, tenantId = 101) {
    const response = await fetch(base + path, {
      method: body ? 'PATCH' : 'GET',
      headers: {'Content-Type': 'application/json', Authorization: 'Bearer ' + jwt.sign({tenantId, userId: tenantId}, secret)},
      body: JSON.stringify(body)
    });
    assert.equal(response.status, expected);
    return (await response.json()).data;
  }
  const body = {customer_id: 101, evaluation_id: null, delivery_time: 2, total_amount: 100, items: []};
  const create = () => quotes.createQuote(101, body);
  const send = (id, version = 1, status = 200, tenant = 101) =>
    api('quotes/' + id + '/status', {status: 'enviada', version_number: version, sent_at: '2000-01-01'}, status, tenant);
  const row = async id => (await api('board/summary')).quoting.find(q => q.quote_id === id);
  const state = async id => {
    const [[record]] = await pool.query('SELECT status, UNIX_TIMESTAMP(sent_at) AS epoch FROM quotes WHERE id=? AND tenant_id=101', [id]);
    return record;
  };

  await t.test('first confirmation wins, across tenants, retries and revisions', async () => {
    const id = await create();
    const draft = await row(id);
    assert.equal(draft.sent_at, null);
    assert.equal(draft.version_number, 1);
    assert.ok(draft.quote_folio > 0 && draft.created_at);
    await send(id, 1, 404, 202);
    assert.deepEqual(await state(id), {status: 'borrador', epoch: null});
    await Promise.all(Array.from({length: 5}, () => send(id)));
    const original = await state(id);
    assert.equal(original.status, 'enviada');
    assert.ok(Math.abs(Date.now() / 1000 - original.epoch) < 120);
    const iso = new Date(original.epoch * 1000).toISOString();
    assert.equal((await row(id)).sent_at, iso);
    assert.equal((await api('quotes/' + id)).sent_at, iso);
    await new Promise(resolve => setTimeout(resolve, 1100));
    await send(id);
    assert.deepEqual(await state(id), original);
    await quotes.updateQuoteStatus(id, 101, 'rechazada');
    await send(id, 1, 409);
    assert.equal((await state(id)).epoch, original.epoch);
    const next = (await quotes.updateQuote(id, 101, body)).quoteId;
    await send(id, 1, 409);
    const revision = await row(next);
    assert.equal(revision.quote_folio, draft.quote_folio);
    assert.equal(revision.version_number, 2);
    assert.equal(revision.sent_at, null);
    const history = await api('quotes/' + next + '/history');
    assert.equal(history.find(v => v.quote_id === id).sent_at, iso);
    await send(next, 2);
    const sent = await state(next);
    await projects.createProjectFromQuote(101, next, {project_name: 'Confirmed'});
    await send(next, 2, 409);
    assert.deepEqual(await state(next), {status: 'aceptada', epoch: sent.epoch});
  });

  await t.test('legacy sends remain undated and stale drafts cannot be confirmed', async () => {
    const id = await create();
    await pool.query("UPDATE quotes SET status='enviada' WHERE id=? AND tenant_id=101", [id]);
    await send(id);
    assert.equal((await row(id)).sent_at, null);
    const draft = await create();
    await quotes.updateQuote(draft, 101, body);
    await send(draft, 1, 409);
    assert.deepEqual(await state(draft), {status: 'borrador', epoch: null});
  });

  await t.test('rollback after the real SQL update restores both fields', async t => {
    const id = await create();
    const original = model.updateStatus;
    let wrote = false;
    t.mock.method(model, 'updateStatus', async (...args) => {
      await original(...args);
      const [[pending]] = await args[3].query('SELECT status, sent_at FROM quotes WHERE id=?', [id]);
      wrote = pending.status === 'enviada' && pending.sent_at !== null;
      throw new Error('Injected failure before commit');
    });
    await send(id, 1, 500);
    assert.equal(wrote, true);
    assert.deepEqual(await state(id), {status: 'borrador', epoch: null});
  });
});
