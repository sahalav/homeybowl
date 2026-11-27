import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchReports } from './reportsApi.js';

const originalFetch = globalThis.fetch;
const report = {
  period: 'daily',
  start_date: '2026-11-24',
  end_date: '2026-11-24',
  total_orders: 4,
  total_revenue: '350.00',
  cancelled_orders: 1,
  delivery_orders: 3,
  delivery_revenue: '200.00',
  takeaway_orders: 1,
  takeaway_revenue: '150.00',
  best_selling_products: [{
    product_id: null,
    product_name: 'Chicken Biryani',
    quantity_sold: 5,
  }],
  daily_sales: [{
    date: '2026-11-24',
    order_count: 4,
    revenue: '350.00',
    cancelled_orders: 1,
  }],
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('daily report request includes date and staff authorization', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(report);
  };

  assert.deepEqual(
    await fetchReports({
      access: 'manager-token',
      period: 'daily',
      date: '2026-11-24',
    }),
    report,
  );
  assert.equal(
    request.url,
    'http://127.0.0.1:8000/api/v1/reports/?period=daily&date=2026-11-24',
  );
  assert.equal(request.options.headers.Authorization, 'Bearer manager-token');
});

test('weekly and monthly reports send the requested period and anchor date', async () => {
  const requests = [];
  globalThis.fetch = async (url) => {
    requests.push(url);
    return Response.json({ ...report, period: requests.length === 1 ? 'weekly' : 'monthly' });
  };

  await fetchReports({
    access: 'admin-token',
    period: 'weekly',
    date: '2026-11-24',
  });
  await fetchReports({
    access: 'admin-token',
    period: 'monthly',
    date: '2026-11-24',
  });

  assert.equal(
    requests[0],
    'http://127.0.0.1:8000/api/v1/reports/?period=weekly&date=2026-11-24',
  );
  assert.equal(
    requests[1],
    'http://127.0.0.1:8000/api/v1/reports/?period=monthly&date=2026-11-24',
  );
});

test('custom report request sends both inclusive date bounds', async () => {
  let requestUrl;
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return Response.json({ ...report, period: 'custom' });
  };

  await fetchReports({
    access: 'admin-token',
    period: 'custom',
    startDate: '2026-11-01',
    endDate: '2026-11-24',
  });

  assert.equal(
    requestUrl,
    'http://127.0.0.1:8000/api/v1/reports/?period=custom&start_date=2026-11-01&end_date=2026-11-24',
  );
});

test('report errors and malformed successful responses are surfaced', async () => {
  globalThis.fetch = async () => Response.json(
    { detail: 'Your role is not permitted to perform this action.' },
    { status: 403 },
  );

  await assert.rejects(
    fetchReports({
      access: 'operator-token',
      period: 'daily',
      date: '2026-11-24',
    }),
    /Your role is not permitted/,
  );

  globalThis.fetch = async () => Response.json({ period: 'daily' });
  await assert.rejects(
    fetchReports({
      access: 'manager-token',
      period: 'daily',
      date: '2026-11-24',
    }),
    /returned invalid report data/,
  );
});
