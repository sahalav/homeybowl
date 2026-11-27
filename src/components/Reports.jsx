import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  CalendarDays,
  LogOut,
  Package,
  RotateCcw,
  ShoppingBag,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { signInForCustomerManagement } from '../services/customersApi';
import { fetchReports } from '../services/reportsApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './Reports.css';

const REPORT_PERIODS = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'custom', label: 'Custom range' },
];

const getLocalDate = () => {
  const today = new Date();
  const year = today.getFullYear();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatAmount = (value) => Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatDate = (value) => new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
}).format(new Date(`${value}T00:00:00Z`));

const StaffLogin = ({ businessName, onSignIn, error, isSubmitting }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    await onSignIn(username.trim(), password);
  };

  return (
    <main className="reports-page">
      <section className="reports-login">
        <span className="reports-eyebrow">{businessName} · Staff</span>
        <h1>Reports</h1>
        <p>Sign in with an Admin or Manager account to view sales reports.</p>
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
          {error && <p className="reports-error" role="alert">{error}</p>}
          <button className="reports-primary-button" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const Reports = () => {
  const { settings } = useWebsiteSettings();
  const [staff, setStaff] = useState(() => {
    const session = getStaffSession();
    return session && ['admin', 'manager'].includes(session.user.role)
      ? session
      : null;
  });
  const [period, setPeriod] = useState('daily');
  const [date, setDate] = useState(getLocalDate);
  const [startDate, setStartDate] = useState(getLocalDate);
  const [endDate, setEndDate] = useState(getLocalDate);
  const [report, setReport] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [signInError, setSignInError] = useState('');
  const [error, setError] = useState('');
  const [reloadCount, setReloadCount] = useState(0);

  const customRangeError = period === 'custom'
    ? (!startDate || !endDate
      ? 'Choose both a start date and an end date.'
      : startDate > endDate
        ? 'End date must be on or after start date.'
        : '')
    : '';

  // Derive only the params the current period actually needs so that
  // switching periods or changing an irrelevant date field never triggers
  // a redundant fetch.  For non-custom modes `date` drives the request;
  // for custom mode only `startDate` / `endDate` matter.
  const fetchParams = useMemo(
    () =>
      period === 'custom'
        ? { period, startDate, endDate }
        : { period, date },
    [period, date, startDate, endDate],
  );

  const signIn = async (username, password) => {
    setIsSigningIn(true);
    setSignInError('');
    try {
      const session = await signInForCustomerManagement(username, password);
      if (!['admin', 'manager'].includes(session.user.role)) {
        throw new Error('Only Admin and Manager roles can view reports.');
      }
      saveStaffSession(session);
      setStaff(session);
    } catch (loginError) {
      setSignInError(
        loginError instanceof Error
          ? loginError.message
          : 'Staff sign-in failed.',
      );
    } finally {
      setIsSigningIn(false);
    }
  };

  useEffect(() => {
    if (!staff) return undefined;
    // For custom period, suppress the fetch until both dates are valid.
    // For non-custom periods, suppress if no anchor date has been set.
    if (customRangeError) {
      setReport(null);
      setIsLoading(false);
      setError('');
      return undefined;
    }
    if (fetchParams.period !== 'custom' && !fetchParams.date) {
      setReport(null);
      setIsLoading(false);
      setError('');
      return undefined;
    }
    const controller = new AbortController();
    setIsLoading(true);
    setError('');

    fetchReports({
      access: staff.access,
      ...fetchParams,
      signal: controller.signal,
    })
      // Guard against a race where the response arrived just before abort()
      // was called: only commit the result if this effect is still current.
      .then((data) => {
        if (!controller.signal.aborted) setReport(data);
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Reports could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [staff, fetchParams, customRangeError, reloadCount]);

  if (!staff) {
    return (
      <StaffLogin
        businessName={settings.business_name}
        onSignIn={signIn}
        error={signInError}
        isSubmitting={isSigningIn}
      />
    );
  }

  const summaryCards = report
    ? [
      {
        label: 'Total orders',
        value: report.total_orders.toLocaleString('en-IN'),
        icon: ShoppingBag,
        tone: 'green',
      },
      {
        label: 'Revenue',
        value: `₹${formatAmount(report.total_revenue)}`,
        icon: Wallet,
        tone: 'blue',
      },
      {
        label: 'Cancelled orders',
        value: report.cancelled_orders.toLocaleString('en-IN'),
        icon: XCircle,
        tone: 'red',
      },
    ]
    : [];

  return (
    <main className="reports-page">
      <div className="reports-shell">
        <header className="reports-topbar">
          <a className="reports-brand" href="/admin/dashboard">
            {settings.business_name} <span>Admin</span>
          </a>
          <nav aria-label="Staff navigation">
            <a href="/admin/dashboard">Dashboard</a>
            <a href="/admin/reports" aria-current="page">Reports</a>
            <a href="/admin/customers">Customers</a>
            <a href="/admin/delivery">Delivery Areas</a>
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

        <section className="reports-heading">
          <div>
            <span className="reports-eyebrow">Restaurant overview</span>
            <h1>Reports</h1>
            <p>Review sales, orders, best-selling products, and order types.</p>
          </div>
          <BarChart3 size={30} aria-hidden="true" />
        </section>

        <section className="reports-filter-panel" aria-label="Report filters">
          <label>
            Report period
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value)}
            >
              {REPORT_PERIODS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {period === 'custom' ? (
            <>
              <label>
                Start date
                <input
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                />
              </label>
            </>
          ) : (
            <label>
              {period === 'daily' ? 'Report date' : 'Anchor date'}
              <input
                type="date"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
          )}
          <button
            type="button"
            className="reports-secondary-button"
            onClick={() => setReloadCount((current) => current + 1)}
            disabled={isLoading || Boolean(customRangeError)}
          >
            <RotateCcw size={15} /> Refresh
          </button>
          {customRangeError && (
            <p className="reports-error reports-filter-error" role="alert">
              {customRangeError}
            </p>
          )}
        </section>

        {error && <p className="reports-error" role="alert">{error}</p>}
        {isLoading && !report && (
          <p className="reports-loading" role="status">Loading report…</p>
        )}

        {report && (
          <>
            <div className="reports-range" role="status">
              <CalendarDays size={17} />
              <span>
                {formatDate(report.start_date)}
                {report.start_date !== report.end_date
                  && ` – ${formatDate(report.end_date)}`}
              </span>
              {isLoading && <span className="reports-refreshing">Updating…</span>}
            </div>

            <section className="reports-summary-grid" aria-label="Sales summary">
              {summaryCards.map(({ label, value, icon: Icon, tone }) => (
                <article className={`reports-summary-card tone-${tone}`} key={label}>
                  <div className="reports-summary-icon"><Icon size={20} /></div>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </section>

            <section className="reports-section" aria-labelledby="order-type-title">
              <div className="reports-section-heading">
                <div>
                  <span className="reports-eyebrow">Fulfilment</span>
                  <h2 id="order-type-title">Delivery vs Takeaway</h2>
                </div>
              </div>
              <div className="reports-order-type-grid">
                <article className="reports-type-card">
                  <div className="reports-type-title">
                    <Truck size={19} />
                    <h3>Delivery</h3>
                  </div>
                  <p>{report.delivery_orders.toLocaleString('en-IN')} orders</p>
                  <strong>₹{formatAmount(report.delivery_revenue)}</strong>
                </article>
                <article className="reports-type-card">
                  <div className="reports-type-title">
                    <Package size={19} />
                    <h3>Takeaway</h3>
                  </div>
                  <p>{report.takeaway_orders.toLocaleString('en-IN')} orders</p>
                  <strong>₹{formatAmount(report.takeaway_revenue)}</strong>
                </article>
              </div>
              <p className="reports-note">
                Order counts include cancellations; revenue excludes cancelled orders.
              </p>
            </section>

            <section className="reports-section" aria-labelledby="best-selling-title">
              <div className="reports-section-heading">
                <div>
                  <span className="reports-eyebrow">Product performance</span>
                  <h2 id="best-selling-title">Top 10 best-selling products</h2>
                </div>
              </div>
              {report.best_selling_products.length ? (
                <div className="reports-table-wrap">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th>Rank</th>
                        <th>Product</th>
                        <th>Quantity sold</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.best_selling_products.map((product, index) => (
                        <tr key={`${product.product_id ?? 'snapshot'}-${product.product_name}`}>
                          <td>{index + 1}</td>
                          <td><strong>{product.product_name}</strong></td>
                          <td>{product.quantity_sold.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="reports-empty">No product sales in this period.</p>
              )}
            </section>

            <section className="reports-section" aria-labelledby="daily-sales-title">
              <div className="reports-section-heading">
                <div>
                  <span className="reports-eyebrow">Period detail</span>
                  <h2 id="daily-sales-title">Daily sales breakdown</h2>
                </div>
              </div>
              {report.daily_sales.length ? (
                <div className="reports-table-wrap">
                  <table className="reports-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Orders</th>
                        <th>Revenue</th>
                        <th>Cancelled</th>
                      </tr>
                    </thead>
                    <tbody>
                      {report.daily_sales.map((day) => (
                        <tr key={day.date}>
                          <td>{formatDate(day.date)}</td>
                          <td>{day.order_count.toLocaleString('en-IN')}</td>
                          <td>₹{formatAmount(day.revenue)}</td>
                          <td>{day.cancelled_orders.toLocaleString('en-IN')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="reports-empty">No daily sales data for this period.</p>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
};

export default Reports;
