import React, { useEffect, useState } from 'react';
import { ArrowLeft, LogOut, Search, Users } from 'lucide-react';
import {
  fetchCustomer,
  fetchCustomers,
  signInForCustomerManagement,
} from '../services/customersApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './CustomerManagement.css';

const formatAmount = (value) => Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};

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
      setError(signInError instanceof Error ? signInError.message : 'Staff sign-in failed.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="customer-management-page">
      <section className="customer-sign-in">
        <span className="customer-eyebrow">{businessName} · Staff</span>
        <h1>Customer management</h1>
        <p>Sign in with an authorized staff account to view customer records.</p>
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
          {error && <p className="customer-error" role="alert">{error}</p>}
          <button className="customer-primary-button" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const CustomerDetails = ({ customer, onBack }) => (
  <section className="customer-detail-view">
    <button className="customer-back-button" type="button" onClick={onBack}>
      <ArrowLeft size={17} /> Back to customers
    </button>
    <div className="customer-detail-heading">
      <div>
        <span className="customer-eyebrow">Customer profile</span>
        <h1>{customer.name}</h1>
        <p>{customer.phone} <span aria-hidden="true">·</span> {customer.email || 'Email not provided'}</p>
      </div>
      <div className="customer-summary">
        <span>{customer.order_count} {customer.order_count === 1 ? 'order' : 'orders'}</span>
        <strong>₹{formatAmount(customer.total_spending)}</strong>
        <small>Lifetime spending</small>
      </div>
    </div>
    <h2>Order history</h2>
    {customer.orders.length === 0 ? (
      <p className="customer-empty">No orders found.</p>
    ) : (
      <div className="customer-order-list">
        {customer.orders.map((order) => (
          <article className="customer-order-card" key={order.id}>
            <header>
              <div>
                <strong>{order.order_number}</strong>
                <time dateTime={order.created_at}>{formatDate(order.created_at)}</time>
              </div>
              <span className={`customer-order-status status-${order.status}`}>
                {order.status_display}
              </span>
            </header>
            <ul>
              {order.items.map((item, index) => (
                <li key={`${item.product_name}-${index}`}>
                  <span>{item.product_name} × {item.quantity}</span>
                  <span>₹{formatAmount(item.subtotal)}</span>
                </li>
              ))}
            </ul>
            <footer>
              <span>{order.order_type === 'takeaway' ? 'Takeaway' : 'Delivery'}</span>
              <strong>₹{formatAmount(order.total_amount)}</strong>
            </footer>
          </article>
        ))}
      </div>
    )}
  </section>
);

const CustomerManagement = () => {
  const { settings } = useWebsiteSettings();
  const [staff, setStaff] = useState(getStaffSession);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [customerPage, setCustomerPage] = useState(null);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!staff) return undefined;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError('');
      try {
        const data = await fetchCustomers({
          access: staff.access,
          search,
          page,
          signal: controller.signal,
        });
        setCustomerPage(data);
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Customers could not be loaded.');
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, search ? 200 : 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [staff, search, page]);

  const openCustomer = async (id) => {
    setIsLoading(true);
    setError('');
    try {
      setSelectedCustomer(await fetchCustomer({ access: staff.access, id }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Customer details could not be loaded.');
    } finally {
      setIsLoading(false);
    }
  };

  const signIn = async (username, password) => {
    const session = await signInForCustomerManagement(username, password);
    saveStaffSession(session);
    setStaff(session);
  };

  if (!staff) {
    return <SignIn businessName={settings.business_name} onSignIn={signIn} />;
  }

  return (
    <main className="customer-management-page">
      <div className="customer-management-shell">
        <header className="customer-management-topbar">
          <a href="/" className="customer-brand">{settings.business_name} <span>Staff</span></a>
          {['admin', 'manager'].includes(staff.user.role) && (
            <nav className="customer-admin-nav" aria-label="Staff navigation">
              <a href="/admin/dashboard">Admin Dashboard</a>
            </nav>
          )}
          <div className="customer-staff-menu">
            <span>{staff.user.username} · {staff.user.role}</span>
            <button
              type="button"
              onClick={() => {
                clearStaffSession();
                setStaff(null);
                setSelectedCustomer(null);
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </div>
        </header>

        {selectedCustomer ? (
          <CustomerDetails
            customer={selectedCustomer}
            onBack={() => setSelectedCustomer(null)}
          />
        ) : (
          <section className="customer-list-view">
            <div className="customer-list-heading">
              <div>
                <span className="customer-eyebrow">Relationship overview</span>
                <h1>Customers</h1>
                <p>Customer profiles are grouped by the phone number used on their orders.</p>
              </div>
              <div className="customer-count-card">
                <Users size={20} />
                <span><strong>{customerPage?.count ?? '—'}</strong> customers</span>
              </div>
            </div>
            <label className="customer-search">
              <Search size={18} />
              <span className="sr-only">Search by customer name or phone</span>
              <input
                type="search"
                placeholder="Search by name or phone number"
                value={search}
                onChange={(event) => { setSearch(event.target.value); setPage(1); }}
              />
            </label>
            {error && <p className="customer-error" role="alert">{error}</p>}
            <div className="customer-table-wrap">
              <table className="customer-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Phone</th>
                    <th>Email</th>
                    <th>Orders</th>
                    <th>Total spending</th>
                    <th><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody>
                  {customerPage?.results.map((customer) => (
                    <tr key={customer.id}>
                      <td><strong>{customer.name}</strong></td>
                      <td>{customer.phone}</td>
                      <td>{customer.email || '—'}</td>
                      <td>{customer.order_count}</td>
                      <td>₹{formatAmount(customer.total_spending)}</td>
                      <td>
                        <button
                          className="customer-open-button"
                          type="button"
                          onClick={() => openCustomer(customer.id)}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!isLoading && customerPage?.results.length === 0 && (
                    <tr><td className="customer-empty" colSpan="6">No customers match your search.</td></tr>
                  )}
                  {isLoading && (
                    <tr><td className="customer-empty" colSpan="6" role="status">Loading customers…</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="customer-pagination">
              <span>{customerPage?.count ?? 0} matching customers</span>
              <div>
                <button
                  type="button"
                  disabled={!customerPage?.previous || isLoading}
                  onClick={() => setPage((current) => current - 1)}
                >Previous</button>
                <span>Page {page}</span>
                <button
                  type="button"
                  disabled={!customerPage?.next || isLoading}
                  onClick={() => setPage((current) => current + 1)}
                >Next</button>
              </div>
            </div>
          </section>
        )}
      </div>
    </main>
  );
};

export default CustomerManagement;
