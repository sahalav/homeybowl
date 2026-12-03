import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  deleteCallRequest,
  fetchCallRequests,
  submitCallRequest,
  updateCallRequestStatus,
} from './callRequestsApi.js';

const originalFetch = globalThis.fetch;

const sampleRecord = {
  id: 1,
  name: 'Amina Nair',
  phone_number: '+91 98765 43210',
  message: 'Catering inquiry for 20 guests',
  status: 'pending',
  status_display: 'Pending',
  created_at: '2026-12-02T12:00:00Z',
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('submitCallRequest validates fields client-side before sending', async () => {
  await assert.rejects(
    submitCallRequest({ name: '  ', phoneNumber: '9876543210', message: 'Hi' }),
    /Enter your name/,
  );
  await assert.rejects(
    submitCallRequest({ name: 'Amina', phoneNumber: '1234', message: 'Hi' }),
    /10 to 15 digits/,
  );
  await assert.rejects(
    submitCallRequest({ name: 'Amina', phoneNumber: '9876543210', message: '  ' }),
    /Enter a short message/,
  );
});

test('submitCallRequest posts trimmed fields to the public endpoint', async () => {
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return Response.json(sampleRecord, { status: 201 });
  };

  const result = await submitCallRequest({
    name: '  Amina Nair ',
    phoneNumber: ' +91 98765 43210 ',
    message: ' Catering inquiry for 20 guests ',
  });

  assert.deepEqual(result, sampleRecord);
  assert.equal(captured.url, 'http://127.0.0.1:8000/api/v1/call-requests/');
  assert.equal(captured.options.method, 'POST');
  assert.deepEqual(JSON.parse(captured.options.body), {
    name: 'Amina Nair',
    phone_number: '+91 98765 43210',
    message: 'Catering inquiry for 20 guests',
  });
});

test('fetchCallRequests sends search, status, and staff bearer token', async () => {
  let captured;
  globalThis.fetch = async (url, options) => {
    captured = { url, options };
    return Response.json({ count: 1, results: [sampleRecord] });
  };

  const data = await fetchCallRequests({
    access: 'staff-token',
    search: 'Amina',
    status: 'pending',
  });

  assert.equal(data.count, 1);
  assert.equal(data.results.length, 1);
  assert.equal(
    captured.url,
    'http://127.0.0.1:8000/api/v1/call-requests/?search=Amina&status=pending',
  );
  assert.equal(captured.options.headers.Authorization, 'Bearer staff-token');
});

test('updateCallRequestStatus patches status and deleteCallRequest sends DELETE', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    if (options.method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return Response.json({
      ...sampleRecord,
      status: 'completed',
      status_display: 'Completed',
    });
  };

  const updated = await updateCallRequestStatus({
    access: 'admin-token',
    id: 1,
    status: 'completed',
  });
  assert.equal(updated.status, 'completed');
  assert.equal(requests[0].options.method, 'PATCH');

  await deleteCallRequest({ access: 'admin-token', id: 1 });
  assert.equal(requests[1].options.method, 'DELETE');
  assert.equal(requests[1].url, 'http://127.0.0.1:8000/api/v1/call-requests/1/');
});
