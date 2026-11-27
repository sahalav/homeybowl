import { API_BASE_URL } from './api.js';

const request = async (path, { access, method = 'GET', body, signal } = {}) => {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (access) headers.Authorization = `Bearer ${access}`;

  let response;
  try {
    response = await fetch(
      path.startsWith('http') ? path : `${API_BASE_URL}${path}`,
      {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal,
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the reviews service.');
  }

  if (response.status === 204) return null;

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The reviews service returned an unreadable response.');
  }
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    throw new Error(detail || `Review request failed (${response.status}).`);
  }
  return data;
};

const isReview = (review) => (
  review
  && Number.isInteger(review.rating)
  && review.rating >= 1
  && review.rating <= 5
  && typeof review.comment === 'string'
  && typeof review.created_at === 'string'
);

const fetchAll = async (path, options) => {
  let url = path;
  const results = [];
  while (url) {
    const data = await request(url, options);
    if (Array.isArray(data)) {
      results.push(...data);
      break;
    }
    if (!data || !Array.isArray(data.results)) {
      throw new Error('The reviews service returned an invalid list.');
    }
    results.push(...data.results);
    if (data.next !== null && typeof data.next !== 'string') {
      throw new Error('The reviews service returned an invalid pagination link.');
    }
    url = data.next;
  }
  return results;
};

export const fetchApprovedReviews = async (signal) => {
  const reviews = await fetchAll('/api/v1/reviews/', { signal });
  if (!reviews.every((review) => (
    isReview(review)
    && Number.isInteger(review.id)
    && typeof review.verified_customer === 'string'
  ))) {
    throw new Error('The reviews service returned invalid review data.');
  }
  return reviews;
};

export const getOrderReviewStatus = async (trackingToken, signal) => {
  const data = await request('/api/v1/reviews/order-status/', {
    method: 'POST',
    body: { tracking_token: trackingToken },
    signal,
  });
  if (
    typeof data?.can_review !== 'boolean'
    || !(data.review_status === null || typeof data.review_status === 'string')
  ) {
    throw new Error('The reviews service returned an invalid order status.');
  }
  return data;
};

export const submitOrderReview = async ({ trackingToken, rating, comment }) => {
  const data = await request('/api/v1/reviews/submit/', {
    method: 'POST',
    body: {
      tracking_token: trackingToken,
      rating,
      comment,
    },
  });
  if (
    !Number.isInteger(data?.id)
    || data.status !== 'pending'
    || typeof data.created_at !== 'string'
  ) {
    throw new Error('The reviews service returned an invalid submission.');
  }
  return data;
};

export const fetchAdminReviews = async ({ access, signal }) => {
  const reviews = await fetchAll('/api/v1/reviews/admin/', { access, signal });
  if (!reviews.every((review) => (
    isReview(review)
    && Number.isInteger(review.id)
    && typeof review.order_number === 'string'
    && typeof review.customer_name === 'string'
    && ['pending', 'approved', 'hidden'].includes(review.status)
  ))) {
    throw new Error('The reviews service returned invalid moderation data.');
  }
  return reviews;
};

export const moderateReview = async ({ access, id, action }) => {
  if (!['approve', 'hide'].includes(action)) {
    throw new Error('Select a valid review moderation action.');
  }
  return request(`/api/v1/reviews/admin/${encodeURIComponent(id)}/${action}/`, {
    access,
    method: 'POST',
  });
};

export const deleteReview = async ({ access, id }) => {
  await request(`/api/v1/reviews/admin/${encodeURIComponent(id)}/`, {
    access,
    method: 'DELETE',
  });
};
