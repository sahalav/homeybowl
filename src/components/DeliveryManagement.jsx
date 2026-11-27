import React, { useEffect, useState } from 'react';
import { LogOut, MapPinned, Pencil, Plus, RotateCcw } from 'lucide-react';
import { signInForCustomerManagement } from '../services/customersApi';
import {
  fetchDeliveryAreas,
  saveDeliveryArea,
} from '../services/deliveryApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './DeliveryManagement.css';

const emptyArea = {
  name: '',
  pincode: '',
  delivery_charge: '',
  is_active: true,
};

const formatAmount = (value) => Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const SignIn = ({ businessName, onSignIn }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      await onSignIn(username.trim(), password);
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : 'Staff sign-in failed.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="delivery-management-page">
      <section className="delivery-login">
        <span className="delivery-eyebrow">{businessName} · Staff</span>
        <h1>Delivery areas</h1>
        <p>Sign in with an Admin or Manager account to manage delivery areas.</p>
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
          {error && <p className="delivery-error" role="alert">{error}</p>}
          <button className="delivery-primary-button" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const DeliveryManagement = () => {
  const { settings } = useWebsiteSettings();
  const [staff, setStaff] = useState(getStaffSession);
  const [areas, setAreas] = useState([]);
  const [form, setForm] = useState(emptyArea);
  const [editingId, setEditingId] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadCount, setReloadCount] = useState(0);

  const canManage = Boolean(
    staff && ['admin', 'manager'].includes(staff.user.role),
  );

  useEffect(() => {
    if (!canManage) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');
    fetchDeliveryAreas({ access: staff.access, signal: controller.signal })
      .then(setAreas)
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Delivery areas could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [canManage, staff, reloadCount]);

  const signIn = async (username, password) => {
    const session = await signInForCustomerManagement(username, password);
    if (!['admin', 'manager'].includes(session.user.role)) {
      throw new Error('Only Admin and Manager roles can manage delivery areas.');
    }
    saveStaffSession(session);
    setStaff(session);
  };

  const startEditing = (area) => {
    setEditingId(area.id);
    setForm({
      name: area.name,
      pincode: area.pincode,
      delivery_charge: area.delivery_charge,
      is_active: area.is_active,
    });
    setNotice('');
    setError('');
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyArea);
  };

  const saveArea = async (event) => {
    event.preventDefault();
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      await saveDeliveryArea({
        access: staff.access,
        id: editingId,
        fields: {
          ...form,
          name: form.name.trim(),
          pincode: form.pincode.trim(),
          delivery_charge: form.delivery_charge,
        },
      });
      resetForm();
      setNotice(editingId ? 'Delivery area updated.' : 'Delivery area added.');
      setReloadCount((current) => current + 1);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Delivery area could not be saved.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const toggleArea = async (area) => {
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      await saveDeliveryArea({
        access: staff.access,
        id: area.id,
        fields: { is_active: !area.is_active },
      });
      setNotice(area.is_active ? 'Delivery area deactivated.' : 'Delivery area activated.');
      setReloadCount((current) => current + 1);
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Delivery area status could not be updated.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  if (!staff) {
    return <SignIn businessName={settings.business_name} onSignIn={signIn} />;
  }

  if (!canManage) {
    return (
      <main className="delivery-management-page">
        <section className="delivery-access-denied">
          <h1>Delivery area management</h1>
          <p>Your role can’t manage delivery areas. Ask an Admin or Manager for access.</p>
          <button
            type="button"
            className="delivery-secondary-button"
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
    <main className="delivery-management-page">
      <div className="delivery-management-shell">
        <header className="delivery-topbar">
          <a href="/" className="delivery-brand">{settings.business_name} <span>Staff</span></a>
          <nav aria-label="Staff navigation">
            <a href="/admin/dashboard">Admin Dashboard</a>
            <a href="/admin/customers">Customers</a>
            <span>{staff.user.username} · {staff.user.role}</span>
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

        <section className="delivery-heading">
          <div>
            <span className="delivery-eyebrow">Restaurant settings</span>
            <h1>Delivery areas</h1>
            <p>Set the PIN codes and charges offered during checkout.</p>
          </div>
          <MapPinned size={30} aria-hidden="true" />
        </section>

        {error && <p className="delivery-error" role="alert">{error}</p>}
        {notice && <p className="delivery-notice" role="status">{notice}</p>}

        <div className="delivery-layout">
          <section className="delivery-panel" aria-labelledby="delivery-form-title">
            <h2 id="delivery-form-title">
              {editingId ? 'Edit delivery area' : 'Add delivery area'}
            </h2>
            <form className="delivery-form" onSubmit={saveArea}>
              <label>
                Area name
                <input
                  required
                  maxLength={160}
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  disabled={isSaving}
                />
              </label>
              <label>
                PIN code
                <input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={form.pincode}
                  onChange={(event) => setForm({ ...form, pincode: event.target.value })}
                  disabled={isSaving}
                />
              </label>
              <label>
                Delivery charge (₹)
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.delivery_charge}
                  onChange={(event) => setForm({
                    ...form,
                    delivery_charge: event.target.value,
                  })}
                  disabled={isSaving}
                />
              </label>
              {editingId && (
                <label className="delivery-active-toggle">
                  <input
                    type="checkbox"
                    checked={form.is_active}
                    onChange={(event) => setForm({
                      ...form,
                      is_active: event.target.checked,
                    })}
                    disabled={isSaving}
                  />
                  Active and available at checkout
                </label>
              )}
              <div className="delivery-form-actions">
                <button
                  className="delivery-primary-button"
                  type="submit"
                  disabled={isSaving}
                >
                  <Plus size={17} />
                  {isSaving ? 'Saving…' : editingId ? 'Save changes' : 'Add area'}
                </button>
                {editingId && (
                  <button
                    className="delivery-secondary-button"
                    type="button"
                    onClick={resetForm}
                    disabled={isSaving}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </section>

          <section className="delivery-panel" aria-labelledby="delivery-list-title">
            <div className="delivery-list-heading">
              <div>
                <h2 id="delivery-list-title">Configured areas</h2>
                <p>{areas.length} {areas.length === 1 ? 'area' : 'areas'}</p>
              </div>
              <button
                className="delivery-secondary-button"
                type="button"
                onClick={() => setReloadCount((current) => current + 1)}
                disabled={isLoading}
              >
                <RotateCcw size={15} /> Refresh
              </button>
            </div>
            {isLoading ? (
              <p className="delivery-empty" role="status">Loading delivery areas…</p>
            ) : areas.length ? (
              <div className="delivery-table-wrap">
                <table className="delivery-table">
                  <thead>
                    <tr>
                      <th>Area</th>
                      <th>PIN code</th>
                      <th>Charge</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {areas.map((area) => (
                      <tr key={area.id}>
                        <td><strong>{area.name}</strong></td>
                        <td>{area.pincode}</td>
                        <td>₹{formatAmount(area.delivery_charge)}</td>
                        <td>
                          <span className={`delivery-status ${area.is_active ? 'active' : 'inactive'}`}>
                            {area.is_active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="delivery-row-actions">
                            <button
                              className="delivery-secondary-button"
                              type="button"
                              onClick={() => startEditing(area)}
                              disabled={isSaving}
                              aria-label={`Edit ${area.name}`}
                            >
                              <Pencil size={15} /> Edit
                            </button>
                            <button
                              className="delivery-secondary-button"
                              type="button"
                              onClick={() => toggleArea(area)}
                              disabled={isSaving}
                            >
                              {area.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="delivery-empty">No delivery areas configured yet.</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
};

export default DeliveryManagement;
