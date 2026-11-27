import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { trackOrder } from './ordersApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('order tracking returns subtotal, coupon, discount, delivery fee, and total', async () => {
  let request;
  const order = {
    order_number: 'HB-123456789ABC',
    items: [],
    subtotal: '200.00',
    offer_code: 'SAVE10',
    discount_amount: '20.00',
    delivery_fee: '8.50',
    total_amount: '188.50',
  };
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(order);
  };

  assert.deepEqual(await trackOrder('tracking-token'), order);
  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/orders/track/');
  assert.deepEqual(JSON.parse(request.options.body), {
    tracking_token: 'tracking-token',
  });
});

test('order tracking rejects responses missing the amount breakdown', async () => {
  globalThis.fetch = async () => Response.json({
    order_number: 'HB-123456789ABC',
    items: [],
    total_amount: '188.50',
  });

  await assert.rejects(
    trackOrder('tracking-token'),
    /invalid order details/,
  );
});
