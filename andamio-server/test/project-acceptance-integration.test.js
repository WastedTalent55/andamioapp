const {test} = require('node:test');
const assert = require('node:assert/strict');

test('AND-001 isolated MySQL races and version history', {skip: !process.env.ANDAMIO_TEST_CONFIG}, async t => {
  const pool = await require('./isolated-db.cjs')();
  t.after(() => pool.end());
  const path = require.resolve('../src/config/db');
  require.cache[path] = {id:path, filename:path, loaded:true, exports:pool};
  const quotes = require('../src/services/quoteService');
  const projects = require('../src/services/projectService');
  const body = {customer_id:101, evaluation_id:null, total_amount:100, delivery_time:3, items:[]};
  const form = {project_name:'Prueba AND-001', notes:'Conservar', start_date:'2026-12-01'};
  const id = await quotes.createQuote(101, body);
  await quotes.updateQuoteStatus(id,101,'enviada');
  assert.equal((await projects.acceptQuote(101,id)).requiresProjectData,true);
  assert.equal((await quotes.getQuoteById(id,101)).status,'enviada');
  const results = await Promise.all([form,form].map(data => projects.createProjectFromQuote(101,id,data)));
  assert.deepEqual(results.map(r => r.outcome).sort(), ['created','unchanged']);
  const projectId = results[0].projectId;
  assert.equal(results[1].projectId,projectId);
  const [[before]] = await pool.query('SELECT * FROM projects WHERE id=?',[projectId]);
  const {quoteId} = await quotes.updateQuote(id,101,{...body,total_amount:240});
  await quotes.updateQuoteStatus(quoteId,101,'enviada');
  assert.equal((await projects.getProjectById(projectId,101)).quote_id,id);
  await assert.rejects(projects.acceptQuote(202,quoteId),{code:'QUOTE_NOT_FOUND'});
  const [a,b,patch] = await Promise.allSettled([
    projects.acceptQuote(101,quoteId), projects.acceptQuote(101,quoteId),
    quotes.updateQuoteStatus(quoteId,101,'borrador')
  ]);
  assert.deepEqual([a.value.outcome,b.value.outcome].sort(),['unchanged','updated']);
  if (patch.status === 'rejected') assert.equal(patch.reason.code,'QUOTE_STATUS_CONFLICT');
  for (const version of [id,quoteId]) {
    assert.equal((await quotes.getQuoteById(version,101)).status,'aceptada');
    await assert.rejects(quotes.updateQuoteStatus(version,101,'rechazada'),{code:'QUOTE_STATUS_CONFLICT'});
  }
  const [rows] = await pool.query('SELECT * FROM projects WHERE tenant_id=101 AND quote_id IN (?,?)',[id,quoteId]);
  assert.equal(rows.length,1);
  for (const key of ['id','project_name','notes','start_date','estimated_end_date','status','customer_id']) {
    assert.deepEqual(rows[0][key],before[key]);
  }
  assert.equal(Number((await projects.getProjectById(projectId,101)).total_amount),240);
  const race = await Promise.allSettled([
    quotes.updateQuote(quoteId,101,body), projects.acceptQuote(101,quoteId)
  ]);
  assert.equal(race[0].status,'fulfilled');
  if (race[1].status === 'rejected') assert.equal(race[1].reason.code,'QUOTE_NOT_CURRENT');
  assert.equal((await projects.getProjectById(projectId,101)).quote_id,quoteId);
});
