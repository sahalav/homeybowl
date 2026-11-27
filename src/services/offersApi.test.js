import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  calculateDiscountedSubtotal,
  validateCoupon,
} from './offersApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('coupon validation sends the code and cart items to the backend', async () => {
  let request;
  const resultData = {
    code: 'SAVE10',
    name: 'Ten percent off',
    discount_type: 'percentage',
    discount_value: '10.00',
    subtotal: '200.00',
    discount_amount: '20.00',
  };
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(resultData);
  };

  const result = await validateCoupon({
    code: ' save10 ',
    items: [{ product: 'chicken-cutlet', quantity: 2 }],
  });

  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/offers/validate/');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Accept, 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), {
    code: 'save10',
    items: [{ product: 'chicken-cutlet', quantity: 2 }],
  });
  assert.deepEqual(result, resultData);
  assert.equal(
    calculateDiscountedSubtotal(result.subtotal, result.discount_amount),
    '180.00',
  );
});

test('coupon validation accepts numeric Decimal values from DRF JSON rendering', async () => {
  const resultData = {
    code: 'SAVE10',
    name: 'Ten percent off',
    discount_type: 'percentage',
    discount_value: 10,
    subtotal: 200,
    discount_amount: 20,
  };
  globalThis.fetch = async () => Response.json(resultData);

  assert.deepEqual(
    await validateCoupon({
      code: 'SAVE10',
      items: [{ product: 'chicken-cutlet', quantity: 2 }],
    }),
    resultData,
  );
});

test('coupon validation surfaces backend eligibility errors', async () => {
  globalThis.fetch = async () => Response.json(
    { code: ['The order subtotal does not meet the minimum order amount.'] },
    { status: 400 },
  );

  await assert.rejects(
    validateCoupon({
      code: 'MIN500',
      items: [{ product: 'chicken-cutlet', quantity: 1 }],
    }),
    /does not meet the minimum order amount/,
  );
});

test('coupon validation rejects malformed successful responses', async () => {
  globalThis.fetch = async () => Response.json({
    code: 'SAVE10',
    name: 'Ten percent off',
    discount_type: 'percentage',
    subtotal: 'not-an-amount',
    discount_amount: '20.00',
  });

  await assert.rejects(
    validateCoupon({
      code: 'SAVE10',
      items: [{ product: 'chicken-cutlet', quantity: 2 }],
    }),
    /invalid discount details/,
  );
});

test('coupon validation identifies non-JSON server responses', async () => {
  globalThis.fetch = async () => new Response(
    '<!doctype html><title>Not found</title>',
    {
      status: 404,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    },
  );

  await assert.rejects(
    validateCoupon({
      code: 'SAVE10',
      items: [{ product: 'chicken-cutlet', quantity: 2 }],
    }),
    /non-JSON response \(HTTP 404, text\/html; charset=utf-8\)/,
  );
});

test('coupon validation identifies an empty successful response', async () => {
  globalThis.fetch = async () => new Response(null, { status: 204 });

  await assert.rejects(
    validateCoupon({
      code: 'SAVE10',
      items: [{ product: 'chicken-cutlet', quantity: 2 }],
    }),
    /empty response \(HTTP 204\)/,
  );
});

test('discounted subtotal uses integer paise and rejects discounts above subtotal', () => {
  assert.equal(calculateDiscountedSubtotal('0.30', '0.10'), '0.20');
  assert.throws(
    () => calculateDiscountedSubtotal('10.00', '10.01'),
    /cannot exceed the subtotal/,
  );
});
