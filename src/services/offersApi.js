import { API_BASE_URL } from './api.js';

const collectMessages = (value, messages = []) => {
  if (typeof value === 'string') {
    messages.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => collectMessages(item, messages));
  } else if (value && typeof value === 'object') {
    Object.values(value).forEach((item) => collectMessages(item, messages));
  }
  return messages;
};

const isAmount = (value) => (
  (typeof value === 'string' || typeof value === 'number')
  && String(value).trim() !== ''
  && Number.isFinite(Number(value))
  && Number(value) >= 0
);

const toMinorUnits = (value) => {
  if (!isAmount(value)) {
    throw new TypeError('Coupon amounts must be finite, non-negative values.');
  }
  return Math.round(Number(value) * 100);
};

export const calculateDiscountedSubtotal = (subtotal, discountAmount) => {
  const subtotalMinor = toMinorUnits(subtotal);
  const discountMinor = toMinorUnits(discountAmount);
  if (discountMinor > subtotalMinor) {
    throw new RangeError('Coupon discount cannot exceed the subtotal.');
  }
  return ((subtotalMinor - discountMinor) / 100).toFixed(2);
};

export const validateCoupon = async ({ code, items, signal }) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/offers/validate/`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ code: code.trim(), items }),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the coupon service.');
  }

  let data;
  let responseBody;
  try {
    responseBody = await response.text();
  } catch {
    throw new Error('The coupon service response could not be read.');
  }

  if (!responseBody.trim()) {
    if (!response.ok) {
      throw new Error(`Coupon request failed (HTTP ${response.status}).`);
    }
    throw new Error(
      `The coupon service returned an empty response (HTTP ${response.status}).`,
    );
  }

  try {
    data = JSON.parse(responseBody);
  } catch {
    const contentType = response.headers.get('content-type');
    throw new Error(
      `The coupon service returned a non-JSON response (HTTP ${response.status}${contentType ? `, ${contentType}` : ''}).`,
    );
  }

  if (!response.ok) {
    const message = collectMessages(data).join(' ');
    throw new Error(message || 'This coupon could not be applied.');
  }

  if (
    !data
    || typeof data.code !== 'string'
    || typeof data.name !== 'string'
    || !['percentage', 'fixed'].includes(data.discount_type)
    || !isAmount(data.subtotal)
    || !isAmount(data.discount_amount)
    || toMinorUnits(data.discount_amount) > toMinorUnits(data.subtotal)
  ) {
    throw new Error('The coupon service returned invalid discount details.');
  }

  return data;
};
