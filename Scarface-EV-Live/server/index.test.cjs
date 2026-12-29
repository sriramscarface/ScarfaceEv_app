'use strict';

const assert = require('node:assert/strict');
const { after, test } = require('node:test');
const { app, isAdmin } = require('./index.cjs');

const server = app.listen(0, '127.0.0.1');
const ready = new Promise((resolve, reject) => {
  server.once('listening', resolve);
  server.once('error', reject);
});

after(async () => {
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});

test('serves the OTP-enabled browser app', async () => {
  await ready;
  const response = await fetch(`http://127.0.0.1:${server.address().port}/`);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /Verification code/);
  assert.doesNotMatch(html, /firebase-config/);
});

test('recognizes the three configured admin addresses regardless of case or whitespace', () => {
  assert.equal(isAdmin('sriram@scarfaceev.com'), true);
  assert.equal(isAdmin(' HASITH@SCARFACEEV.COM '), true);
  assert.equal(isAdmin('VinayKumarPatel1126@gmail.com'), true);
  assert.equal(isAdmin('customer@example.invalid'), false);
});

test('health endpoint reports database readiness explicitly', async () => {
  await ready;
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/health`);
  const body = await response.json();
  assert.ok([200, 503].includes(response.status));
  assert.equal(response.status === 200, body.ok === true);
  if (response.status === 503) assert.match(body.error, /PostgreSQL is not configured/);
});
