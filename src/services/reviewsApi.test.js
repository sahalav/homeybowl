import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  deleteReview,
  fetchAdminReviews,
  fetchApprovedReviews,
  getOrderReviewStatus,
  moderateReview,
  submitOrderReview,
} from './reviewsApi.js';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('public review list only accepts valid review records', async () => {
  let requestUrl;
  globalThis.fetch = async (url) => {
    requestUrl = url;
    return Response.json({
      count: 1,
      next: null,
      results: [{
        id: 1,
        rating: 5,
        comment: 'Great meal',
        verified_customer: 'Verified customer',
        created_at: '2026-11-23T12:00:00Z',
      }],
    });
  };

  const reviews = await fetchApprovedReviews();

  assert.equal(requestUrl, 'http://127.0.0.1:8000/api/v1/reviews/');
  assert.equal(reviews[0].rating, 5);
});

test('order review status posts the tracking token in the request body', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ can_review: true, review_status: null });
  };

  assert.deepEqual(
    await getOrderReviewStatus('signed-tracking-token'),
    { can_review: true, review_status: null },
  );
  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/reviews/order-status/');
  assert.deepEqual(JSON.parse(request.options.body), {
    tracking_token: 'signed-tracking-token',
  });
});

test('review submission sends rating and comment with the signed order token', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(
      { id: 4, status: 'pending', created_at: '2026-11-23T12:00:00Z' },
      { status: 201 },
    );
  };

  await submitOrderReview({
    trackingToken: 'signed-tracking-token',
    rating: 4,
    comment: 'Fresh and tasty.',
  });

  assert.equal(request.url, 'http://127.0.0.1:8000/api/v1/reviews/submit/');
  assert.deepEqual(JSON.parse(request.options.body), {
    tracking_token: 'signed-tracking-token',
    rating: 4,
    comment: 'Fresh and tasty.',
  });
});

test('admin moderation requests carry staff authorization', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    if (options.method === 'DELETE') return new Response(null, { status: 204 });
    const review = {
      id: 7,
      order_number: 'HB-TEST',
      customer_name: 'Test customer',
      rating: 5,
      comment: 'Good',
      status: 'approved',
      created_at: '2026-11-23T12:00:00Z',
    };
    return Response.json(url.endsWith('/admin/')
      ? { results: [review], next: null }
      : review);
  };

  await fetchAdminReviews({ access: 'staff-token' });
  await moderateReview({ access: 'staff-token', id: 7, action: 'approve' });
  await deleteReview({ access: 'staff-token', id: 7 });

  assert.equal(requests[0].options.headers.Authorization, 'Bearer staff-token');
  assert.equal(requests[1].url, 'http://127.0.0.1:8000/api/v1/reviews/admin/7/approve/');
  assert.equal(requests[2].options.method, 'DELETE');
});

test('moderation rejects unsupported actions before making a request', async () => {
  globalThis.fetch = async () => {
    throw new Error('Unexpected request.');
  };

  await assert.rejects(
    moderateReview({ access: 'staff-token', id: 7, action: 'edit' }),
    /valid review moderation action/,
  );
});
