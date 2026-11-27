import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  fetchCustomer,
  fetchCustomers,
  signInForCustomerManagement,
} from './customersApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('staff sign-in uses the existing JWT endpoint and validates its response', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({
      access: 'staff-access',
      user: { username: 'operator', role: 'operator' },
    });
  };

  const result = await signInForCustomerManagement('operator', 'password');

  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/auth/token/');
  assert.equal(request.options.method, 'POST');
  assert.deepEqual(JSON.parse(request.options.body), {
    username: 'operator',
    password: 'password',
  });
  assert.equal(result.access, 'staff-access');
});

test('customer listing sends search, pagination, and staff authorization', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({
      count: 0,
      next: null,
      previous: null,
      results: [],
    });
  };

  const result = await fetchCustomers({
    access: 'staff-access',
    search: ' Samira ',
    page: 2,
  });

  assert.equal(result.count, 0);
  assert.match(request.url, /\/api\/v1\/customers\/\?page=2&page_size=25&search=Samira$/);
  assert.equal(request.options.headers.Authorization, 'Bearer staff-access');
});

test('customer detail safely encodes its identifier and validates order history', async () => {
  let requestedUrl;
  globalThis.fetch = async (url) => {
    requestedUrl = url;
    return Response.json({
      id: 12,
      name: 'Samira',
      phone: '+91 98765 43210',
      orders: [],
    });
  };

  const customer = await fetchCustomer({ access: 'staff-access', id: '12 /' });

  assert.match(requestedUrl, /customers\/12%20%2F\/$/);
  assert.equal(customer.name, 'Samira');
});

test('customer API errors are surfaced to the management UI', async () => {
  globalThis.fetch = async () => Response.json(
    { detail: 'Authentication credentials were not provided.' },
    { status: 401 },
  );

  await assert.rejects(
    fetchCustomers({ access: 'expired', page: 1 }),
    /Authentication credentials were not provided/,
  );
});
