import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchDashboard } from './dashboardApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('dashboard request includes staff authorization and returns metrics', async () => {
  let request;
  const dashboard = {
    total_orders: 12,
    today_orders: 3,
    total_revenue: '1500.00',
    today_revenue: '450.00',
    pending_orders: 2,
    confirmed_orders: 1,
    preparing_orders: 2,
    delivered_orders: 5,
    cancelled_orders: 2,
    recent_orders: [{
      id: 8,
      customer_name: 'Samira',
      order_number: 'HB-123456789012',
      created_at: '2026-11-20T08:30:00Z',
      total_amount: '150.00',
      status: 'new',
      status_display: 'New',
    }],
  };
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(dashboard);
  };

  const result = await fetchDashboard('staff-token');

  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/dashboard/');
  assert.equal(request.options.headers.Authorization, 'Bearer staff-token');
  assert.deepEqual(result, dashboard);
});

test('dashboard request surfaces authorization errors', async () => {
  globalThis.fetch = async () => Response.json(
    { detail: 'Your role is not permitted to perform this action.' },
    { status: 403 },
  );

  await assert.rejects(
    fetchDashboard('operator-token'),
    /Your role is not permitted/,
  );
});

test('dashboard rejects malformed metric payloads', async () => {
  globalThis.fetch = async () => Response.json({
    total_orders: 'many',
    recent_orders: [],
  });

  await assert.rejects(
    fetchDashboard('staff-token'),
    /returned invalid metrics/,
  );
});
