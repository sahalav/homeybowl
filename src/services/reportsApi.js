import { API_BASE_URL } from './api.js';

const REPORT_PERIODS = ['daily', 'weekly', 'monthly', 'custom'];

const readJson = async (response) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The reports service returned an unreadable response.');
  }
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    throw new Error(detail || `Reports request failed (${response.status}).`);
  }
  return data;
};

const isNonNegativeInteger = (value) => (
  Number.isInteger(value) && value >= 0
);

const isReportsResponse = (data) => {
  const validMetrics = [
    'total_revenue',
    'delivery_revenue',
    'takeaway_revenue',
  ].every((field) => Number.isFinite(Number(data?.[field])));
  const validCounts = [
    'total_orders',
    'cancelled_orders',
    'delivery_orders',
    'takeaway_orders',
  ].every((field) => isNonNegativeInteger(data?.[field]));
  const validProducts = Array.isArray(data?.best_selling_products)
    && data.best_selling_products.every((product) => product
      && (product.product_id === null || Number.isInteger(product.product_id))
      && typeof product.product_name === 'string'
      && isNonNegativeInteger(product.quantity_sold));
  const validDailySales = Array.isArray(data?.daily_sales)
    && data.daily_sales.every((entry) => entry
      && typeof entry.date === 'string'
      && isNonNegativeInteger(entry.order_count)
      && Number.isFinite(Number(entry.revenue))
      && isNonNegativeInteger(entry.cancelled_orders));

  return data
    && REPORT_PERIODS.includes(data.period)
    && typeof data.start_date === 'string'
    && typeof data.end_date === 'string'
    && validMetrics
    && validCounts
    && validProducts
    && validDailySales;
};

export const fetchReports = async ({
  access,
  period,
  date,
  startDate,
  endDate,
  signal,
}) => {
  const query = new URLSearchParams({ period });
  if (period === 'custom') {
    query.set('start_date', startDate);
    query.set('end_date', endDate);
  } else {
    query.set('date', date);
  }

  let response;
  try {
    response = await fetch(
      `${API_BASE_URL}/api/v1/reports/?${query.toString()}`,
      {
        headers: { Authorization: `Bearer ${access}` },
        signal,
      },
    );
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the reports service.');
  }

  const data = await readJson(response);
  if (!isReportsResponse(data)) {
    throw new Error('The reports service returned invalid report data.');
  }
  return data;
};
