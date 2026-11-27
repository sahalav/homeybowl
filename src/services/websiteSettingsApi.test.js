import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import {
  fetchWebsiteSettings,
  saveWebsiteSettings,
} from './websiteSettingsApi.js';

const originalFetch = globalThis.fetch;
const settings = {
  business_name: 'Homey Bowl',
  tagline: 'Made with love',
  address: 'Bengaluru',
  phone: '+91 7510165163',
  whatsapp_number: '917510165163',
  email: 'orders@homeybowl.com',
  opening_hours: 'Daily, 11 AM–11 PM',
  delivery_timings: 'Daily, 11 AM–10 PM',
  estimated_delivery_time: '30–45 minutes',
  minimum_order_amount: '250.00',
  delivery_policy: 'Free delivery within listed areas.',
  cancellation_policy: 'Contact us promptly to cancel.',
  logo: null,
  instagram_url: '',
  facebook_url: '',
  updated_at: '2026-11-21T10:00:00Z',
};

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('public settings request uses the Website Settings endpoint', async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json(settings);
  };

  assert.deepEqual(await fetchWebsiteSettings(), settings);
  assert.equal(
    request.url,
    'http://127.0.0.1:8000/api/v1/website-settings/',
  );
  assert.equal(request.options.method, 'GET');
  assert.equal(request.options.headers.Accept, 'application/json');
});

test('settings update sends multipart fields with the staff token', async () => {
  let request;
  const fields = new FormData();
  fields.append('business_name', 'Updated Homey Bowl');
  fields.append('email', '');
  fields.append('delivery_timings', 'Daily, 11 AM–10 PM');
  fields.append('estimated_delivery_time', '30–45 minutes');
  fields.append('minimum_order_amount', '250.00');
  fields.append('delivery_policy', 'Free delivery within listed areas.');
  fields.append('cancellation_policy', 'Contact us promptly to cancel.');
  fields.append('clear_logo', 'true');
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return Response.json({ ...settings, business_name: 'Updated Homey Bowl' });
  };

  const result = await saveWebsiteSettings({
    access: 'admin-token',
    fields,
  });

  assert.equal(result.business_name, 'Updated Homey Bowl');
  assert.equal(request.options.method, 'PATCH');
  assert.equal(request.options.headers.Authorization, 'Bearer admin-token');
  assert.equal(request.options.headers['Content-Type'], undefined);
  assert.equal(request.options.body, fields);
  assert.equal(request.options.body.get('email'), '');
  assert.equal(request.options.body.get('delivery_timings'), 'Daily, 11 AM–10 PM');
  assert.equal(request.options.body.get('estimated_delivery_time'), '30–45 minutes');
  assert.equal(request.options.body.get('minimum_order_amount'), '250.00');
  assert.equal(
    request.options.body.get('delivery_policy'),
    'Free delivery within listed areas.',
  );
  assert.equal(
    request.options.body.get('cancellation_policy'),
    'Contact us promptly to cancel.',
  );
  assert.equal(request.options.body.get('clear_logo'), 'true');
});

test('settings API errors are surfaced to the admin form', async () => {
  globalThis.fetch = async () => Response.json(
    { detail: 'Administrator role is required.' },
    { status: 403 },
  );

  await assert.rejects(
    saveWebsiteSettings({
      access: 'manager-token',
      fields: new FormData(),
    }),
    /Administrator role is required/,
  );
});

test('settings API rejects malformed successful responses', async () => {
  globalThis.fetch = async () => Response.json({ business_name: 'Incomplete' });

  await assert.rejects(
    fetchWebsiteSettings(),
    /returned invalid settings/,
  );
});
