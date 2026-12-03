import React, { useEffect, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  ChefHat,
  XCircle,
  Clock3,
  IndianRupee,
  LogOut,
  PackageCheck,
  ShoppingBag,
  Wallet,
} from 'lucide-react';
import { signInForCustomerManagement } from '../services/customersApi';
import { fetchDashboard } from '../services/dashboardApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import CallManagementSection from './CallManagementSection';
import './AdminDashboard.css';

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

const metricCards = [
  { key: 'total_orders', label: 'Total orders', icon: ShoppingBag, tone: 'green' },
  { key: 'today_orders', label: "Today's orders", icon: CalendarDays, tone: 'orange' },
  { key: 'total_revenue', label: 'Total revenue', icon: Wallet, tone: 'blue', currency: true },
  { key: 'today_revenue', label: "Today's revenue", icon: IndianRupee, tone: 'gold', currency: true },
];

const orderStatuses = [
  { key: 'pending_orders', label: 'Pending', icon: Clock3, tone: 'orange' },
  { key: 'confirmed_orders', label: 'Confirmed', icon: CheckCircle2, tone: 'blue' },
  { key: 'preparing_orders', label: 'Preparing', icon: ChefHat, tone: 'gold' },
  { key: 'delivered_orders', label: 'Delivered', icon: PackageCheck, tone: 'green' },
  { key: 'cancelled_orders', label: 'Cancelled', icon: XCircle, tone: 'red' },
];

const StaffLogin = ({ businessName, onSignIn }) => {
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
    <main className="admin-dashboard-page">
      <section className="dashboard-login">
        <span className="dashboard-eyebrow">{businessName} · Staff</span>
        <h1>Admin dashboard</h1>
        <p>Sign in with an authorized staff account to view restaurant activity.</p>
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
          {error && <p className="dashboard-error" role="alert">{error}</p>}
          <button className="dashboard-primary-button" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const AdminDashboard = () => {
  const { settings } = useWebsiteSettings();
  const [staff, setStaff] = useState(() => {
    const session = getStaffSession();
    return session && ['admin', 'manager'].includes(session.user.role)
      ? session
      : null;
  });
  const [dashboard, setDashboard] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);

  const signIn = async (username, password) => {
    const session = await signInForCustomerManagement(username, password);
    if (!['admin', 'manager'].includes(session.user.role)) {
      throw new Error('Your staff role does not have dashboard access.');
    }
    saveStaffSession(session);
    setStaff(session);
  };

  useEffect(() => {
    if (!staff) return undefined;
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    fetchDashboard(staff.access, controller.signal)
      .then(setDashboard)
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Dashboard data could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [staff, reloadCount]);

  if (!staff) {
    return <StaffLogin businessName={settings.business_name} onSignIn={signIn} />;
  }

  return (
    <main className="admin-dashboard-page">
      <div className="dashboard-shell">
        <header className="dashboard-topbar">
          <a className="dashboard-brand" href="/">{settings.business_name} <span>Admin</span></a>
          <nav className="dashboard-nav" aria-label="Staff navigation">
            <a href="#call-requests">Call Requests</a>
            <a href="/admin/customers">Customers</a>
            <a href="/admin/delivery">Delivery Areas</a>
            <a href="/admin/reviews">Reviews</a>
            <a href="/admin/reports">Reports</a>
            {staff.user.role === 'admin' && (
              <a href="/admin/settings">Website Settings</a>
            )}
            <span>{staff.user.username} · {staff.user.role}</span>
            <button
              type="button"
              onClick={() => {
                clearStaffSession();
                setStaff(null);
                setDashboard(null);
              }}
            >
              <LogOut size={16} /> Sign out
            </button>
          </nav>
        </header>

        <section className="dashboard-heading">
          <div>
            <span className="dashboard-eyebrow">Restaurant overview</span>
            <h1>Dashboard</h1>
            <p>Order activity and revenue at a glance.</p>
          </div>
          <button
            className="dashboard-refresh"
            type="button"
            onClick={() => setReloadCount((current) => current + 1)}
            disabled={isLoading}
          >
            {isLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </section>

        {error && <p className="dashboard-error" role="alert">{error}</p>}
        {isLoading && !dashboard && (
          <p className="dashboard-loading" role="status">Loading dashboard…</p>
        )}

        {dashboard && (
          <>
            <section className="dashboard-metric-grid" aria-label="Order and revenue totals">
              {metricCards.map(({ key, label, icon: Icon, tone, currency }) => (
                <article className={`dashboard-metric-card tone-${tone}`} key={key}>
                  <div className="dashboard-metric-icon"><Icon size={20} /></div>
                  <span>{label}</span>
                  <strong>
                    {currency
                      ? `₹${formatAmount(dashboard[key])}`
                      : dashboard[key].toLocaleString('en-IN')}
                  </strong>
                </article>
              ))}
            </section>

            <section className="dashboard-status-section" aria-labelledby="dashboard-status-title">
              <div className="dashboard-section-heading">
                <div>
                  <span className="dashboard-eyebrow">Live workflow</span>
                  <h2 id="dashboard-status-title">Orders by status</h2>
                </div>
              </div>
              <div className="dashboard-status-grid">
                {orderStatuses.map(({ key, label, icon: Icon, tone }) => (
                  <article className={`dashboard-status-card tone-${tone}`} key={key}>
                    <div className="dashboard-status-icon"><Icon size={18} /></div>
                    <span>{label}</span>
                    <strong>{dashboard[key].toLocaleString('en-IN')}</strong>
                  </article>
                ))}
              </div>
            </section>

            <section className="dashboard-recent-section" aria-labelledby="dashboard-recent-title">
              <div className="dashboard-section-heading">
                <div>
                  <span className="dashboard-eyebrow">Latest activity</span>
                  <h2 id="dashboard-recent-title">Recent orders</h2>
                </div>
                <span className="dashboard-recent-caption">Latest 10 orders</span>
              </div>
              {dashboard.recent_orders.length ? (
                <div className="dashboard-table-wrap">
                  <table className="dashboard-table">
                    <thead>
                      <tr>
                        <th>Customer</th>
                        <th>Order number</th>
                        <th>Date</th>
                        <th>Amount</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.recent_orders.map((order) => (
                        <tr key={order.id}>
                          <td><strong>{order.customer_name}</strong></td>
                          <td>{order.order_number}</td>
                          <td><time dateTime={order.created_at}>{formatDate(order.created_at)}</time></td>
                          <td>₹{formatAmount(order.total_amount)}</td>
                          <td>
                            <span className={`dashboard-order-status status-${order.status}`}>
                              {order.status_display}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="dashboard-empty">No orders yet.</p>
              )}
            </section>

            <CallManagementSection access={staff.access} reloadSignal={reloadCount} />
          </>
        )}
      </div>
    </main>
  );
};

export default AdminDashboard;
