import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  calculateDeliveryTotal,
  fetchActiveDeliveryAreas,
  fetchDeliveryAreas,
  saveDeliveryArea,
} from './deliveryApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('checkout loads active areas without requiring staff authentication', async () => {
  let request;
  const areas = [{
    id: 4,
    name: 'Central',
    pincode: '673001',
    delivery_charge: '8.50',
    is_active: true,
    created_at: '2026-11-20T08:30:00Z',
    updated_at: '2026-11-20T08:30:00Z',
  }];
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(areas);
  };

  assert.deepEqual(await fetchActiveDeliveryAreas(), areas);
  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/delivery/areas/');
  assert.equal(request.options.headers.Authorization, undefined);
});

test('staff area listing and updates include the shared bearer token', async () => {
  const requests = [];
  const area = {
    id: 4,
    name: 'Central',
    pincode: '673001',
    delivery_charge: '9.00',
    is_active: true,
    created_at: '2026-11-20T08:30:00Z',
    updated_at: '2026-11-20T09:00:00Z',
  };
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return Response.json(
      options.method === 'PATCH' ? area : [area],
      { status: options.method === 'PATCH' ? 200 : 200 },
    );
  };

  assert.deepEqual(
    await fetchDeliveryAreas({ access: 'staff-token' }),
    [area],
  );
  assert.deepEqual(
    await saveDeliveryArea({
      access: 'staff-token',
      id: area.id,
      fields: { delivery_charge: '9.00' },
    }),
    area,
  );
  assert.equal(requests[0].options.headers.Authorization, 'Bearer staff-token');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer staff-token');
  assert.equal(requests[1].options.method, 'PATCH');
});

test('delivery total adds charges in integer paise and rejects invalid amounts', () => {
  assert.equal(calculateDeliveryTotal(91, '8.50'), '99.50');
  assert.equal(calculateDeliveryTotal(0.1 + 0.2, '0.10'), '0.40');
  assert.throws(() => calculateDeliveryTotal(10, '-1'), /non-negative/);
});

test('delivery API rejects malformed area data and surfaces server errors', async () => {
  globalThis.fetch = async () => Response.json([{
    id: 1,
    name: 'Invalid',
    pincode: '67301',
    delivery_charge: '4.00',
    is_active: true,
  }]);

  await assert.rejects(
    fetchActiveDeliveryAreas(),
    /invalid area list/,
  );

  globalThis.fetch = async () => Response.json(
    { delivery_charge: ['Must be non-negative.'] },
    { status: 400 },
  );
  await assert.rejects(
    saveDeliveryArea({
      access: 'staff-token',
      fields: { delivery_charge: '-1' },
    }),
    /Must be non-negative/,
  );
});
