const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');
const jwt = require('jsonwebtoken');

test('Board appointment times through MySQL and HTTP', {skip: !process.env.ANDAMIO_TEST_CONFIG}, async t => {
  const pool = await require('./isolated-db.cjs')();
  t.after(() => pool.end());
  const db = require.resolve('../src/config/db');
  require.cache[db] = {id: db, filename: db, loaded: true, exports: pool};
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
  app.use('/api/evaluations', require('../src/routes/evaluationRoutes'));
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

  const expected = new Map();
  for (const zone of ['UTC', 'America/Mexico_City', 'Asia/Tokyo']) {
    await t.test(zone, async () => {
      process.env.TZ = zone;
      const summary = () => api('/board/summary');
      for (const time of ['08:05', '16:30', '00:00']) {
        const scheduled = '2032-12-18T' + time;
        const {id} = await api('/evaluations', 'POST', {
          customer_id: 101, address_id: null, requested_work: 'Visita', scheduled_date: scheduled
        });
        expected.set(id, scheduled + ':00');
      }
      // Re-read earlier appointments as well as those just scheduled.
      const {evaluations} = await summary();
      for (const [id, scheduled] of expected) {
        const row = evaluations.find(item => item.eval_id === id);
        assert.ok(row);
        assert.equal(row.eval_date, scheduled);
        assert.equal(row.created_at, null); // No quote yet.
        const [[stored]] = await pool.query(
          "SELECT DATE_FORMAT(scheduled_date, '%Y-%m-%dT%H:%i:%s') AS appointment, created_at FROM evaluations WHERE id = ? AND tenant_id = ?",
          [id, 101]
        );
        assert.equal(stored.appointment, scheduled);
        assert.ok(stored.created_at instanceof Date);
      }
    });
  }
});
