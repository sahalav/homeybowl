import React, { useEffect, useState } from 'react';
import { LogOut, MessageSquareQuote, RefreshCw, ShieldCheck } from 'lucide-react';
import { signInForCustomerManagement } from '../services/customersApi';
import {
  deleteReview,
  fetchAdminReviews,
  moderateReview,
} from '../services/reviewsApi';
import {
  clearStaffSession,
  getStaffSession,
  saveStaffSession,
} from '../services/staffSession';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './ReviewManagement.css';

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
    <main className="review-management-page">
      <section className="review-login">
        <span className="review-eyebrow">{businessName} · Staff</span>
        <h1>Review moderation</h1>
        <p>Sign in with an Admin or Manager account to moderate customer reviews.</p>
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
          {error && <p className="review-error" role="alert">{error}</p>}
          <button className="review-primary-button" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>
      </section>
    </main>
  );
};

const ReviewManagement = () => {
  const { settings } = useWebsiteSettings();
  const [staff, setStaff] = useState(getStaffSession);
  const [reviews, setReviews] = useState([]);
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
    fetchAdminReviews({ access: staff.access, signal: controller.signal })
      .then(setReviews)
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Reviews could not be loaded.',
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
      throw new Error('Only Admin and Manager roles can manage reviews.');
    }
    saveStaffSession(session);
    setStaff(session);
  };

  const actOnReview = async (review, action) => {
    if (
      action === 'delete'
      && !window.confirm(`Delete the review for order ${review.order_number}?`)
    ) {
      return;
    }
    setIsSaving(true);
    setError('');
    setNotice('');
    try {
      if (action === 'delete') {
        await deleteReview({ access: staff.access, id: review.id });
        setNotice('Review deleted.');
      } else {
        await moderateReview({
          access: staff.access,
          id: review.id,
          action,
        });
        setNotice(action === 'approve' ? 'Review approved.' : 'Review hidden.');
      }
      setReloadCount((count) => count + 1);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : 'The review could not be updated.',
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
      <main className="review-management-page">
        <section className="review-access-denied">
          <h1>Review moderation</h1>
          <p>Your role cannot manage reviews. Ask an Admin or Manager for access.</p>
          <button
            type="button"
            className="review-secondary-button"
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
    <main className="review-management-page">
      <div className="review-management-shell">
        <header className="review-topbar">
          <a href="/" className="review-brand">{settings.business_name} <span>Staff</span></a>
          <nav aria-label="Staff navigation">
            <a href="/admin/dashboard">Admin Dashboard</a>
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

        <section className="review-heading">
          <div>
            <span className="review-eyebrow">Customer feedback</span>
            <h1>Reviews</h1>
            <p>Approve reviews for the public website or hide and delete them.</p>
          </div>
          <button
            type="button"
            className="review-secondary-button"
            onClick={() => setReloadCount((count) => count + 1)}
            disabled={isLoading || isSaving}
          >
            <RefreshCw size={16} /> {isLoading ? 'Refreshing…' : 'Refresh'}
          </button>
        </section>

        {error && <p className="review-error" role="alert">{error}</p>}
        {notice && <p className="review-notice" role="status">{notice}</p>}
        {isLoading && <p className="review-message" role="status">Loading reviews…</p>}
        {!isLoading && !error && reviews.length === 0 && (
          <p className="review-message">No reviews have been submitted yet.</p>
        )}

        <div className="review-list">
          {reviews.map((review) => (
            <article className="review-card" key={review.id}>
              <header>
                <div>
                  <span className="review-eyebrow">Order {review.order_number}</span>
                  <h2>{review.customer_name}</h2>
                </div>
                <span className={`review-status status-${review.status}`}>
                  {review.status}
                </span>
              </header>
              <p className="review-card-rating" aria-label={`${review.rating} out of 5 stars`}>
                {'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
              </p>
              <p className="review-card-comment">{review.comment}</p>
              <p className="review-card-date">
                Submitted {new Date(review.created_at).toLocaleString('en-IN')}
              </p>
              <div className="review-actions">
                {review.status !== 'approved' && (
                  <button
                    type="button"
                    className="review-primary-button"
                    disabled={isSaving}
                    onClick={() => actOnReview(review, 'approve')}
                  >
                    <ShieldCheck size={16} /> Approve
                  </button>
                )}
                {review.status !== 'hidden' && (
                  <button
                    type="button"
                    className="review-secondary-button"
                    disabled={isSaving}
                    onClick={() => actOnReview(review, 'hide')}
                  >
                    Hide
                  </button>
                )}
                <button
                  type="button"
                  className="review-danger-button"
                  disabled={isSaving}
                  onClick={() => actOnReview(review, 'delete')}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
};

export default ReviewManagement;
