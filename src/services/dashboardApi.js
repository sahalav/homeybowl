import { API_BASE_URL } from './api.js';

const readJson = async (response) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The dashboard service returned an unreadable response.');
  }
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    throw new Error(detail || `Dashboard request failed (${response.status}).`);
  }
  return data;
};

export const fetchDashboard = async (access, signal) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/dashboard/`, {
      headers: { Authorization: `Bearer ${access}` },
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the dashboard service.');
  }

  const data = await readJson(response);
  const countFields = [
    'total_orders',
    'today_orders',
    'pending_orders',
    'confirmed_orders',
    'preparing_orders',
    'delivered_orders',
    'cancelled_orders',
  ];
  const validCounts = countFields.every(
    (field) => Number.isInteger(data?.[field]) && data[field] >= 0,
  );
  const validRevenue = ['total_revenue', 'today_revenue'].every(
    (field) => Number.isFinite(Number(data?.[field])),
  );
  const validRecentOrders = Array.isArray(data?.recent_orders)
    && data.recent_orders.every(
      (order) => order
        && typeof order.order_number === 'string'
        && typeof order.customer_name === 'string'
        && typeof order.created_at === 'string'
        && Number.isFinite(Number(order.total_amount))
        && typeof order.status === 'string'
        && typeof order.status_display === 'string',
    );

  if (!validCounts || !validRevenue || !validRecentOrders) {
    throw new Error('The dashboard service returned invalid metrics.');
  }
  return data;
};
