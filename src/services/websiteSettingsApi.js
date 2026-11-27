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

const isWebsiteSettings = (settings) => settings
  && typeof settings.business_name === 'string'
  && typeof settings.tagline === 'string'
  && typeof settings.address === 'string'
  && typeof settings.phone === 'string'
  && typeof settings.whatsapp_number === 'string'
  && typeof settings.email === 'string'
  && typeof settings.opening_hours === 'string'
  && typeof settings.delivery_timings === 'string'
  && typeof settings.estimated_delivery_time === 'string'
  && (settings.minimum_order_amount === null
    || typeof settings.minimum_order_amount === 'string')
  && typeof settings.delivery_policy === 'string'
  && typeof settings.cancellation_policy === 'string'
  && (settings.logo === null || typeof settings.logo === 'string')
  && typeof settings.instagram_url === 'string'
  && typeof settings.facebook_url === 'string';

const request = async ({ access, body, method = 'GET', signal }) => {
  const headers = { Accept: 'application/json' };
  if (access) headers.Authorization = `Bearer ${access}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/website-settings/`, {
      method,
      headers,
      ...(body === undefined ? {} : { body }),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new Error('Could not connect to the website settings service.');
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('The website settings service returned an unreadable response.');
  }
  if (!response.ok) {
    const message = collectMessages(data).join(' ');
    throw new Error(
      message || `Website settings request failed (${response.status}).`,
    );
  }
  if (!isWebsiteSettings(data)) {
    throw new Error('The website settings service returned invalid settings.');
  }
  return data;
};

export const fetchWebsiteSettings = ({ signal } = {}) => (
  request({ signal })
);

export const saveWebsiteSettings = ({ access, fields, signal }) => (
  request({
    access,
    body: fields,
    method: 'PATCH',
    signal,
  })
);
