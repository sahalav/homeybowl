import React, { useEffect, useState } from 'react';
import { LogOut, Save, Settings } from 'lucide-react';
import { signInForCustomerManagement } from '../services/customersApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './WebsiteSettings.css';

const emptyForm = {
  business_name: '',
  tagline: '',
  address: '',
  phone: '',
  whatsapp_number: '',
  email: '',
  opening_hours: '',
  delivery_timings: '',
  estimated_delivery_time: '',
  minimum_order_amount: '',
  delivery_policy: '',
  cancellation_policy: '',
  instagram_url: '',
  facebook_url: '',
};

const StaffLogin = ({ businessName, onSignIn, error, isSubmitting }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    await onSignIn(username.trim(), password);
  };

  return (
    <main className="website-settings-page">
      <section className="website-settings-login">
        <span className="website-settings-eyebrow">{businessName} · Staff</span>
        <h1>Website Settings</h1>
        <p>Sign in with an Admin account to update public business details.</p>
        <form onSubmit={submit}>
          <label>
            Username
            <input
              autoComplete="username"
              required
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          {error && <p className="website-settings-error" role="alert">{error}</p>}
          <button className="website-settings-primary" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const WebsiteSettings = () => {
  const [staff, setStaff] = useState(getStaffSession);
  const {
    settings,
    isLoading,
    error: loadError,
    updateSettings,
  } = useWebsiteSettings();
  const [form, setForm] = useState(emptyForm);
  const [logoFile, setLogoFile] = useState(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const isAdmin = Boolean(staff && staff.user.role === 'admin');

  useEffect(() => {
    setForm({
      business_name: settings.business_name,
      tagline: settings.tagline,
      address: settings.address,
      phone: settings.phone,
      whatsapp_number: settings.whatsapp_number,
      email: settings.email,
      opening_hours: settings.opening_hours,
      delivery_timings: settings.delivery_timings,
      estimated_delivery_time: settings.estimated_delivery_time,
      minimum_order_amount: settings.minimum_order_amount ?? '',
      delivery_policy: settings.delivery_policy,
      cancellation_policy: settings.cancellation_policy,
      instagram_url: settings.instagram_url,
      facebook_url: settings.facebook_url,
    });
  }, [settings]);

  const signIn = async (username, password) => {
    setIsSigningIn(true);
    setError('');
    try {
      const session = await signInForCustomerManagement(username, password);
      if (session.user.role !== 'admin') {
        throw new Error('Only Admin users can update website settings.');
      }
      saveStaffSession(session);
      setStaff(session);
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : 'Admin sign-in failed.',
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      const fields = new FormData();
      Object.entries(form).forEach(([key, value]) => fields.append(key, value));
      fields.append('clear_logo', String(removeLogo));
      if (logoFile) fields.append('logo', logoFile);
      await updateSettings(staff.access, fields);
      setLogoFile(null);
      setRemoveLogo(false);
      setNotice('Website settings saved and published.');
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Website settings could not be saved.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!staff) {
    return (
      <StaffLogin
        businessName={settings.business_name}
        onSignIn={signIn}
        error={error}
        isSubmitting={isSigningIn}
      />
    );
  }

  if (!isAdmin) {
    return (
      <main className="website-settings-page">
        <section className="website-settings-panel">
          <h1>Website Settings</h1>
          <p>Only Admin users can update website settings.</p>
          <button
            type="button"
            className="website-settings-secondary"
            onClick={() => {
              clearStaffSession();
              setStaff(null);
            }}
          >
            <LogOut size={16} /> Sign out
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="website-settings-page">
      <div className="website-settings-shell">
        <header className="website-settings-topbar">
          <a className="website-settings-brand" href="/admin/dashboard">
            {settings.business_name} <span>Admin</span>
          </a>
          <nav aria-label="Admin navigation">
            <a href="/admin/dashboard">Dashboard</a>
            <a href="/admin/customers">Customers</a>
            <a href="/admin/delivery">Delivery Areas</a>
            <span>{staff.user.username} · Admin</span>
            <button
              type="button"
              onClick={() => {
                clearStaffSession();
                setStaff(null);
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </nav>
        </header>

        <section className="website-settings-heading">
          <div>
            <span className="website-settings-eyebrow">Public website</span>
            <h1>Website Settings</h1>
            <p>Manage the business details shown across {settings.business_name}.</p>
          </div>
          <Settings size={30} aria-hidden="true" />
        </section>

        {loadError && (
          <p className="website-settings-error" role="alert">
            Existing settings could not be loaded: {loadError}
          </p>
        )}
        {error && <p className="website-settings-error" role="alert">{error}</p>}
        {notice && <p className="website-settings-notice" role="status">{notice}</p>}

        <form className="website-settings-form" onSubmit={submit}>
          <section className="website-settings-panel">
            <h2>Business details</h2>
            <div className="website-settings-grid">
              <label>
                Business name
                <input
                  required
                  maxLength={160}
                  value={form.business_name}
                  onChange={(event) => setForm({
                    ...form,
                    business_name: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Tagline
                <input
                  required
                  maxLength={255}
                  value={form.tagline}
                  onChange={(event) => setForm({ ...form, tagline: event.target.value })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label className="website-settings-wide">
                Address
                <textarea
                  required
                  rows={3}
                  value={form.address}
                  onChange={(event) => setForm({ ...form, address: event.target.value })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Phone
                <input
                  required
                  type="tel"
                  value={form.phone}
                  onChange={(event) => setForm({ ...form, phone: event.target.value })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                WhatsApp number (8–15 digits, country code included)
                <input
                  required
                  type="tel"
                  inputMode="tel"
                  pattern="[0-9]{8,15}"
                  maxLength={15}
                  value={form.whatsapp_number}
                  onChange={(event) => setForm({
                    ...form,
                    whatsapp_number: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Email (optional)
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => setForm({ ...form, email: event.target.value })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Opening hours
                <textarea
                  required
                  rows={2}
                  value={form.opening_hours}
                  onChange={(event) => setForm({
                    ...form,
                    opening_hours: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Instagram URL
                <input
                  type="url"
                  placeholder="https://instagram.com/your-account"
                  value={form.instagram_url}
                  onChange={(event) => setForm({
                    ...form,
                    instagram_url: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Facebook URL
                <input
                  type="url"
                  placeholder="https://facebook.com/your-page"
                  value={form.facebook_url}
                  onChange={(event) => setForm({
                    ...form,
                    facebook_url: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label className="website-settings-logo">
                Logo image
                <input
                  key={removeLogo ? 'remove-logo' : 'upload-logo'}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={(event) => {
                    setLogoFile(event.target.files?.[0] || null);
                    setRemoveLogo(false);
                    setError('');
                  }}
                  disabled={isLoading || isSaving || removeLogo}
                />
                <span>PNG, JPEG, WebP, or GIF; maximum 5 MB.</span>
                {logoFile && <span>Selected: {logoFile.name}</span>}
              </label>
              {settings.logo && (
                <label className="website-settings-remove-logo">
                  <input
                    type="checkbox"
                    checked={removeLogo}
                    onChange={(event) => {
                      setRemoveLogo(event.target.checked);
                      if (event.target.checked) setLogoFile(null);
                    }}
                    disabled={isLoading || isSaving}
                  />
                  Remove current logo
                </label>
              )}
              {settings.logo && !removeLogo && (
                <div className="website-settings-logo-preview">
                  <span>Current logo</span>
                  <img src={settings.logo} alt={`${settings.business_name} logo`} />
                </div>
              )}
              {removeLogo && (
                <p className="website-settings-remove-note">
                  The current logo will be removed when you save.
                </p>
              )}
            </div>
          </section>

          <section className="website-settings-panel">
            <h2>Delivery information</h2>
            <div className="website-settings-grid">
              <label>
                Delivery timings
                <textarea
                  rows={2}
                  value={form.delivery_timings}
                  onChange={(event) => setForm({
                    ...form,
                    delivery_timings: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Estimated delivery time
                <input
                  maxLength={100}
                  placeholder="e.g. 30–45 minutes"
                  value={form.estimated_delivery_time}
                  onChange={(event) => setForm({
                    ...form,
                    estimated_delivery_time: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label>
                Minimum order amount (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.minimum_order_amount}
                  onChange={(event) => setForm({
                    ...form,
                    minimum_order_amount: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label className="website-settings-wide">
                Delivery policy
                <textarea
                  rows={3}
                  value={form.delivery_policy}
                  onChange={(event) => setForm({
                    ...form,
                    delivery_policy: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
              <label className="website-settings-wide">
                Cancellation policy
                <textarea
                  rows={3}
                  value={form.cancellation_policy}
                  onChange={(event) => setForm({
                    ...form,
                    cancellation_policy: event.target.value,
                  })}
                  disabled={isLoading || isSaving}
                />
              </label>
            </div>
          </section>

          <div className="website-settings-actions">
            <button
              className="website-settings-primary"
              type="submit"
              disabled={isLoading || isSaving}
            >
              <Save size={16} />
              {isSaving ? 'Saving…' : 'Save settings'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
};

export default WebsiteSettings;
