import React, { useEffect, useState } from 'react';
import { RefreshCw, ShoppingBag } from 'lucide-react';
import { getSavedOrders, trackOrder } from '../services/ordersApi';
import {
  getOrderReviewStatus,
  submitOrderReview,
} from '../services/reviewsApi';
import './MyOrders.css';

const ORDER_STEPS = [
  { value: 'new', label: 'New' },
  { value: 'confirmed', label: 'Confirmed' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'out_for_delivery', label: 'Out for Delivery' },
  { value: 'delivered', label: 'Delivered' },
];

const formatAmount = (value) =>
  Number(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDate = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
};

const OrderProgress = ({ status }) => {
  if (status === 'cancelled') {
    return <p className="order-progress-cancelled">This order was cancelled.</p>;
  }

  const currentStep = ORDER_STEPS.findIndex((step) => step.value === status);
  return (
    <ol className="order-progress" aria-label="Order progress">
      {ORDER_STEPS.map((step, index) => {
        const stepState = index < currentStep
          ? 'complete'
          : index === currentStep
            ? 'current'
            : 'upcoming';
        return (
          <li
            className={`order-progress-step ${stepState}`}
            key={step.value}
            aria-current={index === currentStep ? 'step' : undefined}
          >
            <span className="order-progress-marker">
              {index < currentStep ? '✓' : index + 1}
            </span>
            <span className="order-progress-label">{step.label}</span>
          </li>
        );
      })}
    </ol>
  );
};

const OrderReview = ({ trackingToken }) => {
  const [reviewAccess, setReviewAccess] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    getOrderReviewStatus(trackingToken, controller.signal)
      .then(setReviewAccess)
      .catch((statusError) => {
        if (!controller.signal.aborted) {
          setError(
            statusError instanceof Error
              ? statusError.message
              : 'Review eligibility could not be checked.',
          );
        }
      });
    return () => controller.abort();
  }, [trackingToken]);

  const submit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError('');
    try {
      const review = await submitOrderReview({
        trackingToken,
        rating,
        comment: comment.trim(),
      });
      setReviewAccess({ can_review: false, review_status: review.status });
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Your review could not be submitted.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="order-review" aria-label="Review this order">
      <h4>Rate this order</h4>
      {error && <p className="my-orders-message error" role="alert">{error}</p>}
      {!reviewAccess && !error && (
        <p className="order-review-message" role="status">Checking review eligibility…</p>
      )}
      {reviewAccess?.can_review && (
        <form className="order-review-form" onSubmit={submit}>
          <fieldset>
            <legend>Your rating</legend>
            <div className="order-review-stars">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-label={`${value} star${value === 1 ? '' : 's'}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                >
                  {value} ★
                </button>
              ))}
            </div>
          </fieldset>
          <label>
            Your review
            <textarea
              required
              maxLength={2000}
              value={comment}
              onChange={(event) => setComment(event.target.value)}
              placeholder="Tell us what you thought of your meal."
            />
          </label>
          <button
            className="btn btn-primary order-review-submit"
            type="submit"
            disabled={isSubmitting || rating < 1}
          >
            {isSubmitting ? 'Submitting…' : 'Submit review'}
          </button>
        </form>
      )}
      {reviewAccess?.review_status === 'pending' && (
        <p className="order-review-message" role="status">
          Thanks — your review is awaiting approval.
        </p>
      )}
      {reviewAccess?.review_status === 'approved' && (
        <p className="order-review-message" role="status">
          Your review is approved and visible to customers.
        </p>
      )}
      {reviewAccess?.review_status === 'hidden' && (
        <p className="order-review-message" role="status">
          Your review was hidden by staff. This order has already been reviewed.
        </p>
      )}
    </section>
  );
};

const MyOrders = () => {
  const [trackedOrders, setTrackedOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [refreshCount, setRefreshCount] = useState(0);

  useEffect(() => {
    let isCurrent = true;

    const loadOrders = async () => {
      setIsLoading(true);
      setLoadError('');
      try {
        const savedOrders = getSavedOrders();
        const results = await Promise.all(
          savedOrders.map(async (savedOrder) => {
            try {
              const order = await trackOrder(savedOrder.tracking_token);
              if (order.order_number !== savedOrder.order_number) {
                throw new Error('The saved tracking access does not match.');
              }
              return { order, trackingToken: savedOrder.tracking_token };
            } catch (error) {
              return {
                orderNumber: savedOrder.order_number,
                error: error instanceof Error
                  ? error.message
                  : 'This order could not be loaded.',
              };
            }
          })
        );
        if (isCurrent) setTrackedOrders(results);
      } catch (error) {
        if (isCurrent) {
          setLoadError(
            error instanceof Error
              ? error.message
              : 'Saved orders could not be loaded.'
          );
        }
      } finally {
        if (isCurrent) setIsLoading(false);
      }
    };

    loadOrders();
    window.addEventListener('homeybowl-orders-updated', loadOrders);
    return () => {
      isCurrent = false;
      window.removeEventListener('homeybowl-orders-updated', loadOrders);
    };
  }, [refreshCount]);

  return (
    <section className="my-orders-section" id="my-orders" aria-labelledby="my-orders-title">
      <div className="container">
        <div className="my-orders-heading">
          <div>
            <span className="section-badge">Order Tracking</span>
            <h2 className="section-title" id="my-orders-title">My Orders</h2>
            <p className="section-subtitle">
              Follow your order as it moves from our kitchen to you.
            </p>
          </div>
          <button
            className="btn btn-secondary my-orders-refresh"
            type="button"
            onClick={() => setRefreshCount((count) => count + 1)}
            disabled={isLoading}
          >
            <RefreshCw size={17} /> {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {loadError && <p className="my-orders-message error" role="alert">{loadError}</p>}
        {isLoading && <p className="my-orders-message" role="status">Loading your orders...</p>}
        {!isLoading && !loadError && trackedOrders.length === 0 && (
          <div className="my-orders-empty">
            <ShoppingBag size={34} />
            <h3>No saved orders yet</h3>
            <p>Orders placed from this browser will appear here.</p>
          </div>
        )}

        <div className="my-orders-list">
          {trackedOrders.map((result) => (
            <article
              className="my-order-card"
              key={result.order?.order_number || result.orderNumber}
            >
              {result.error ? (
                <div className="my-order-unavailable" role="alert">
                  <h3>Order {result.orderNumber}</h3>
                  <p>{result.error}</p>
                </div>
              ) : (
                <>
                  <div className="my-order-header">
                    <div>
                      <span className="my-order-label">Order number</span>
                      <h3>{result.order.order_number}</h3>
                      <time dateTime={result.order.created_at}>
                        {formatDate(result.order.created_at)}
                      </time>
                    </div>
                    <span className={`my-order-status status-${result.order.status}`}>
                      {result.order.status_display}
                    </span>
                  </div>

                  <div className="my-order-details">
                    <div className="my-order-items">
                      <h4>Items</h4>
                      <ul>
                        {result.order.items.map((item, index) => (
                          <li key={`${item.product_name}-${index}`}>
                            <span>{item.product_name} × {item.quantity}</span>
                            <span>₹{formatAmount(item.subtotal)}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="my-order-totals">
                      <p>
                        Payment <strong>{result.order.payment_status_display}</strong>
                      </p>
                      <p>
                        Original subtotal <strong>₹{formatAmount(result.order.subtotal)}</strong>
                      </p>
                      {result.order.offer_code && (
                        <p>
                          Coupon <strong>{result.order.offer_code}</strong>
                        </p>
                      )}
                      <p>
                        Discount <strong>−₹{formatAmount(result.order.discount_amount)}</strong>
                      </p>
                      <p>
                        Delivery fee <strong>₹{formatAmount(result.order.delivery_fee)}</strong>
                      </p>
                      <p className="my-order-final-total">
                        Final total <strong>₹{formatAmount(result.order.total_amount)}</strong>
                      </p>
                    </div>
                  </div>

                  <OrderProgress status={result.order.status} />
                  {result.order.status === 'delivered' && (
                    <OrderReview trackingToken={result.trackingToken} />
                  )}
                </>
              )}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};

export default MyOrders;
