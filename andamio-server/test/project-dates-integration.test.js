const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

test('Project calendar dates through MySQL and HTTP', {skip: !process.env.ANDAMIO_TEST_CONFIG}, async t => {
  const pool = await require('./isolated-db.cjs')();
  t.after(() => pool.end());
  const db = require.resolve('../src/config/db');
  require.cache[db] = {id: db, filename: db, loaded: true, exports: pool};
  const quotes = require('../src/services/quoteService');
  const projects = require('../src/models/projectModel');
  for (const key of ['TZ', 'JWT_SECRET']) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  process.env.JWT_SECRET = crypto.randomBytes(32).toString('hex');
  const token = jwt.sign({tenantId: 101, userId: 101}, process.env.JWT_SECRET, {expiresIn: '5m'});
  const app = express();
  app.use(express.json());
  app.use('/api/projects', require('../src/routes/projectRoutes'));
  app.use('/api/board', require('../src/routes/boardRoutes'));
  const server = await new Promise(resolve => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  t.after(() => new Promise(resolve => server.close(resolve)));

  async function api(path, method = 'GET', data) {
    const response = await fetch('http://127.0.0.1:' + server.address().port + '/api' + path, {
      method, headers: {Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify(data)
    });
    assert.equal(response.status, 200);
    return (await response.json()).data;
  }

  const body = {customer_id: 101, evaluation_id: null, delivery_time: 2, total_amount: 100, items: []};
  const form = {project_name: 'Calendario', status: 'activo', notes: null};
  for (const zone of ['UTC', 'America/Mexico_City', 'Asia/Tokyo']) {
    await t.test(zone, async () => {
      process.env.TZ = zone;
      assert.equal(Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
      let id = await quotes.createQuote(101, body);
      const initial = {start_date: '2026-12-17', estimated_end_date: '2026-12-22'};
      const {projectId} = await api('/projects/from-quote/' + id, 'POST', {...form, ...initial});
      const path = '/projects/' + projectId;
      async function verify(start, end) {
        const detail = await api(path);
        const list = await api('/projects');
        for (const json of [detail, list.find(p => p.id === projectId)]) {
          for (const key of ['start_date', 'estimated_end_date']) {
            if (json[key] !== null) assert.match(json[key], /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/, key);
          }
          assert.equal(json.created_at, new Date(json.created_at).toISOString());
        }
        const board = await api('/board/summary');
        const model = await projects.getByQuoteId(id, 101);
        for (const row of [model, detail, list.find(p => p.id === projectId)]) {
          assert.equal(row.start_date, start);
          assert.equal(row.estimated_end_date, end);
        }
        assert.equal(board.active.find(row => row.project_id === projectId).project_start_date, start);
        assert.ok(model.created_at instanceof Date);
        assert.equal(detail.created_at, model.created_at.toISOString());
      }
      await verify(initial.start_date, initial.estimated_end_date);
      for (const [start, end] of [['2026-12-31', '2027-01-01'], ['', null], [null, '2026-04-30'],
        ['2026-05-01', null], ['2024-02-29', '2024-03-01']]) {
        await api(path, 'PUT', {...form, start_date: start, estimated_end_date: end});
        await verify(start || null, end);
      }
      id = (await quotes.updateQuote(id, 101, {...body, total_amount: 200})).quoteId;
      const result = await api('/projects/accept-quote/' + id, 'POST', {});
      assert.equal(result.projectId, projectId);
      assert.equal(result.outcome, 'updated');
      await verify('2024-02-29', '2024-03-01');
    });
  }
});
