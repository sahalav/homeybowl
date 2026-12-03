import { API_BASE_URL } from './api.js';

export const CALL_REQUEST_STATUSES = ['pending', 'contacted', 'completed'];

export const validatePhoneNumber = (value) => {
  const trimmed = String(value ?? '').trim();
  const digits = trimmed.replace(/\D/g, '');
  if (
    !trimmed
    || /[^+()\-\s0-9]/.test(trimmed)
    || digits.length < 10
    || digits.length > 15
  ) {
    return 'Enter a valid phone number containing 10 to 15 digits.';
  }
  return '';
};

const extractErrorMessage = (data, status) => {
  if (typeof data?.detail === 'string' && data.detail) return data.detail;
  for (const field of ['name', 'phone_number', 'message', 'status']) {
    const fieldError = data?.[field];
    if (Array.isArray(fieldError) && typeof fieldError[0] === 'string') {
      return fieldError[0];
    }
    if (typeof fieldError === 'string' && fieldError) {
      return fieldError;
    }
  }
  return `Call request failed (${status}).`;
};

const readJson = async (response) => {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The call service returned an unreadable response.');
  }
  if (!response.ok) {
    throw new Error(extractErrorMessage(data, response.status));
  }
  return data;
};

const isCallRequestRecord = (record) => (
  record
  && Number.isInteger(record.id)
  && typeof record.name === 'string'
  && typeof record.phone_number === 'string'
  && typeof record.message === 'string'
  && CALL_REQUEST_STATUSES.includes(record.status)
  && typeof record.created_at === 'string'
);

export const submitCallRequest = async ({
  name,
  phoneNumber,
  message,
  signal,
}) => {
  const trimmedName = String(name ?? '').trim();
  const trimmedPhone = String(phoneNumber ?? '').trim();
  const trimmedMessage = String(message ?? '').trim();

  if (!trimmedName) {
    throw new Error('Enter your name.');
  }
  const phoneError = validatePhoneNumber(trimmedPhone);
  if (phoneError) {
    throw new Error(phoneError);
  }
  if (!trimmedMessage) {
    throw new Error('Enter a short message.');
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/call-requests/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: trimmedName,
        phone_number: trimmedPhone,
        message: trimmedMessage,
      }),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the call service.');
  }

  const data = await readJson(response);
  if (!isCallRequestRecord(data)) {
    throw new Error('The call service returned invalid data.');
  }
  return data;
};

export const fetchCallRequests = async ({
  access,
  search = '',
  status = '',
  signal,
}) => {
  const query = new URLSearchParams();
  if (search.trim()) query.set('search', search.trim());
  if (status) query.set('status', status);
  const queryString = query.toString();
  const url = `${API_BASE_URL}/api/v1/call-requests/${queryString ? `?${queryString}` : ''}`;

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${access}` },
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the call service.');
  }

  const data = await readJson(response);
  const results = Array.isArray(data?.results) ? data.results : data;
  if (!Array.isArray(results) || !results.every(isCallRequestRecord)) {
    throw new Error('The call service returned invalid call request records.');
  }
  return {
    count: Number.isInteger(data?.count) ? data.count : results.length,
    results,
  };
};

export const updateCallRequestStatus = async ({ access, id, status }) => {
  if (!CALL_REQUEST_STATUSES.includes(status)) {
    throw new Error('Select a valid call request status.');
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/call-requests/${id}/`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${access}`,
      },
      body: JSON.stringify({ status }),
    });
  } catch {
    throw new Error('Could not connect to the call service.');
  }

  const data = await readJson(response);
  if (!isCallRequestRecord(data)) {
    throw new Error('The call service returned an invalid call request record.');
  }
  return data;
};

export const deleteCallRequest = async ({ access, id }) => {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/call-requests/${id}/`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${access}` },
    });
  } catch {
    throw new Error('Could not connect to the call service.');
  }

  if (!response.ok) {
    await readJson(response);
  }
};
