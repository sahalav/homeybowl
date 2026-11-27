import { API_BASE_URL } from './api.js';

const readJson = async (response, failureMessage) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(failureMessage);
  }
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : '';
    throw new Error(detail || failureMessage);
  }
  return data;
};

export const signInForCustomerManagement = async (username, password) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/auth/token/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
  } catch {
    throw new Error('Could not connect to the staff sign-in service.');
  }

  const data = await readJson(response, 'Staff sign-in failed.');
  if (
    typeof data.access !== 'string'
    || !data.user
    || !['admin', 'manager', 'operator'].includes(data.user.role)
  ) {
    throw new Error('The staff sign-in service returned an invalid response.');
  }
  return { access: data.access, user: data.user };
};

const customerRequest = async (path, access, signal) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${access}` },
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to customer management.');
  }
  return readJson(response, 'Customer information could not be loaded.');
};

export const fetchCustomers = async ({ access, search = '', page = 1, signal }) => {
  const query = new URLSearchParams({ page: String(page), page_size: '25' });
  if (search.trim()) query.set('search', search.trim());
  const data = await customerRequest(
    `/api/v1/customers/?${query.toString()}`,
    access,
    signal,
  );
  if (
    !data
    || !Number.isInteger(data.count)
    || !Array.isArray(data.results)
    || (data.next !== null && typeof data.next !== 'string')
    || (data.previous !== null && typeof data.previous !== 'string')
  ) {
    throw new Error('The customer service returned an invalid list.');
  }
  return data;
};

export const fetchCustomer = async ({ access, id, signal }) => {
  const customer = await customerRequest(
    `/api/v1/customers/${encodeURIComponent(id)}/`,
    access,
    signal,
  );
  if (
    !customer
    || !Array.isArray(customer.orders)
    || typeof customer.phone !== 'string'
    || typeof customer.name !== 'string'
  ) {
    throw new Error('The customer service returned invalid details.');
  }
  return customer;
};
