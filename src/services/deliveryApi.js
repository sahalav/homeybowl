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

const isDeliveryArea = (area) => area
  && Number.isInteger(area.id)
  && typeof area.name === 'string'
  && typeof area.pincode === 'string'
  && /^\d{6}$/.test(area.pincode)
  && Number.isFinite(Number(area.delivery_charge))
  && typeof area.is_active === 'boolean';

const request = async (path, { access, method = 'GET', body, signal } = {}) => {
  const headers = {};
  if (access) headers.Authorization = `Bearer ${access}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the delivery service.');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The delivery service returned an unreadable response.');
  }
  if (!response.ok) {
    const message = collectMessages(data).join(' ');
    throw new Error(message || `Delivery request failed (${response.status}).`);
  }
  return data;
};

const validateAreaList = (data) => {
  if (!Array.isArray(data) || !data.every(isDeliveryArea)) {
    throw new Error('The delivery service returned an invalid area list.');
  }
  return data;
};

export const fetchActiveDeliveryAreas = async ({ signal } = {}) => (
  validateAreaList(
    await request('/api/v1/delivery/areas/', { signal }),
  )
);

export const fetchDeliveryAreas = async ({ access, signal }) => (
  validateAreaList(
    await request('/api/v1/delivery/areas/', { access, signal }),
  )
);

export const saveDeliveryArea = async ({ access, id, fields }) => {
  const area = await request(
    id
      ? `/api/v1/delivery/areas/${encodeURIComponent(id)}/`
      : '/api/v1/delivery/areas/',
    {
      access,
      method: id ? 'PATCH' : 'POST',
      body: fields,
    },
  );
  if (!isDeliveryArea(area)) {
    throw new Error('The delivery service returned an invalid area.');
  }
  return area;
};

const toMinorUnits = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) {
    throw new TypeError('Delivery totals must be finite, non-negative amounts.');
  }
  return Math.round(amount * 100);
};

export const calculateDeliveryTotal = (subtotal, deliveryCharge) => (
  (toMinorUnits(subtotal) + toMinorUnits(deliveryCharge)) / 100
).toFixed(2);
