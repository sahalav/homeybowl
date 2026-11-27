import { API_BASE_URL } from './api.js';

const SAVED_ORDERS_KEY = 'homey_bowl_my_orders';

const isNonNegativeAmount = (value) => (
  (typeof value === 'string' || typeof value === 'number')
  && String(value).trim() !== ''
  && Number.isFinite(Number(value))
  && Number(value) >= 0
);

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

const postJson = async (path, payload, failureMessage) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(failureMessage);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(failureMessage);
  }

  if (!response.ok) {
    const message = collectMessages(data).join(' ');
    throw new Error(message || failureMessage);
  }

  return data;
};

export const createOrder = async (order) => {
  const data = await postJson(
    '/api/v1/orders/',
    order,
    'Could not save the order. Your cart has not been cleared; please try again.'
  );
  if (
    !data ||
    typeof data.order_number !== 'string' ||
    !Array.isArray(data.items) ||
    typeof data.tracking_token !== 'string'
  ) {
    throw new Error(
      'The order service did not confirm the saved order. Your cart has not been cleared.'
    );
  }

  return data;
};

export const getSavedOrders = () => {
  const savedOrders = localStorage.getItem(SAVED_ORDERS_KEY);
  if (!savedOrders) return [];

  let orders;
  try {
    orders = JSON.parse(savedOrders);
  } catch {
    throw new Error('Saved order tracking information could not be read.');
  }
  if (
    !Array.isArray(orders) ||
    orders.some(
      (order) =>
        !order ||
        typeof order.order_number !== 'string' ||
        typeof order.tracking_token !== 'string'
    )
  ) {
    throw new Error('Saved order tracking information is invalid.');
  }
  return orders;
};

export const rememberOrder = (orderNumber, trackingToken) => {
  const savedOrders = getSavedOrders();
  const orders = [
    { order_number: orderNumber, tracking_token: trackingToken },
    ...savedOrders.filter((order) => order.order_number !== orderNumber),
  ];
  localStorage.setItem(SAVED_ORDERS_KEY, JSON.stringify(orders));
  window.dispatchEvent(new Event('homeybowl-orders-updated'));
};

export const trackOrder = async (trackingToken) => {
  const order = await postJson(
    '/api/v1/orders/track/',
    { tracking_token: trackingToken },
    'Could not load this order. Please try refreshing.'
  );
  if (
    !order ||
    typeof order.order_number !== 'string' ||
    !Array.isArray(order.items) ||
    !isNonNegativeAmount(order.subtotal) ||
    typeof order.offer_code !== 'string' ||
    !isNonNegativeAmount(order.discount_amount) ||
    !isNonNegativeAmount(order.delivery_fee) ||
    !isNonNegativeAmount(order.total_amount)
  ) {
    throw new Error('The tracking service returned invalid order details.');
  }
  return order;
};
