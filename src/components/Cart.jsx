import React, { useEffect, useRef, useState } from 'react';
import { X, Plus, Minus, Trash2, ShoppingBag, Send, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import {
  calculateDeliveryTotal,
  fetchActiveDeliveryAreas,
} from '../services/deliveryApi';
import {
  calculateDiscountedSubtotal,
  validateCoupon,
} from '../services/offersApi';
import { createOrder, rememberOrder } from '../services/ordersApi';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './Cart.css';

const formatAmount = (value) => Number(value).toLocaleString('en-IN', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const Cart = () => {
  const { settings } = useWebsiteSettings();
  const { cart, isCartOpen, closeCart, updateQuantity, removeFromCart, clearCart, totalPrice, totalItems } = useCart();
  const isSubmittingRef = useRef(false);
  const cartKey = JSON.stringify(cart.map((item) => [item.id, item.quantity]));
  const cartKeyRef = useRef(cartKey);
  cartKeyRef.current = cartKey;
  const [deliveryAreas, setDeliveryAreas] = useState([]);
  const [deliveryAreaId, setDeliveryAreaId] = useState('');
  const [isLoadingDeliveryAreas, setIsLoadingDeliveryAreas] = useState(true);
  const [deliveryAreasError, setDeliveryAreasError] = useState('');
  const [orderType, setOrderType] = useState('delivery');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponMessage, setCouponMessage] = useState('');
  const [couponMessageType, setCouponMessageType] = useState('');
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchActiveDeliveryAreas({ signal: controller.signal })
      .then(setDeliveryAreas)
      .catch((error) => {
        if (!controller.signal.aborted) {
          setDeliveryAreasError(
            error instanceof Error
              ? error.message
              : 'Delivery areas could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingDeliveryAreas(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (appliedCoupon && appliedCoupon.cartKey !== cartKey) {
      setAppliedCoupon(null);
      setCouponMessage('Your cart changed. Apply the coupon again.');
      setCouponMessageType('error');
    }
  }, [appliedCoupon, cartKey]);

  const activeCoupon = appliedCoupon?.cartKey === cartKey
    ? appliedCoupon
    : null;
  const selectedDeliveryArea = deliveryAreas.find(
    (area) => String(area.id) === String(deliveryAreaId),
  );
  const deliveryFee = orderType === 'delivery'
    ? selectedDeliveryArea?.delivery_charge || '0.00'
    : '0.00';
  const totalPayable = calculateDeliveryTotal(
    activeCoupon?.discountedSubtotal ?? totalPrice,
    deliveryFee,
  );

  if (!isCartOpen) return null;

  const handleApplyCoupon = async (event) => {
    event.preventDefault();
    const code = couponCode.trim();
    if (!code) {
      setCouponMessage('Enter a coupon code.');
      setCouponMessageType('error');
      return;
    }
    if (!cart.length) {
      setCouponMessage('Add items to your cart before applying a coupon.');
      setCouponMessageType('error');
      return;
    }

    const requestCartKey = cartKey;
    setIsApplyingCoupon(true);
    setCouponMessage('');
    setCouponMessageType('');
    try {
      const coupon = await validateCoupon({
        code,
        items: cart.map((item) => ({
          product: item.id,
          quantity: item.quantity,
        })),
      });
      if (cartKeyRef.current !== requestCartKey) {
        setCouponMessage('Your cart changed. Apply the coupon again.');
        setCouponMessageType('error');
        return;
      }
      setAppliedCoupon({
        code: coupon.code,
        name: coupon.name,
        subtotal: coupon.subtotal,
        discount_amount: coupon.discount_amount,
        discountedSubtotal: calculateDiscountedSubtotal(
          coupon.subtotal,
          coupon.discount_amount,
        ),
        cartKey: requestCartKey,
      });
      setCouponCode(coupon.code);
      setCouponMessage(`Coupon ${coupon.code} applied.`);
      setCouponMessageType('success');
    } catch (error) {
      setAppliedCoupon(null);
      setCouponMessage(
        error instanceof Error
          ? error.message
          : 'This coupon could not be applied.',
      );
      setCouponMessageType('error');
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
    setCouponMessage('Coupon removed.');
    setCouponMessageType('success');
  };

  const handleWhatsAppCheckout = async () => {
    if (cart.length === 0 || isSubmittingRef.current) return;

    const name = customerName.trim();
    const phone = customerPhone.trim();
    const address = customerAddress.trim();
    const phoneDigits = phone.replace(/\D/g, '');

    if (!name) {
      setValidationError('Please enter your name.');
      return;
    }
    if (!/^[+()\d\s-]+$/.test(phone) || phoneDigits.length < 10 || phoneDigits.length > 15) {
      setValidationError('Please enter a valid phone number (10–15 digits).');
      return;
    }
    if (orderType === 'delivery' && !address) {
      setValidationError('Please enter your delivery address.');
      return;
    }
    if (orderType === 'delivery' && !selectedDeliveryArea) {
      setValidationError(
        deliveryAreasError
          ? 'Delivery areas could not be loaded. Please try again later.'
          : deliveryAreas.length
            ? 'Please select a delivery area.'
            : 'Delivery is currently unavailable. Please choose takeaway or try again later.',
      );
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setValidationError('');
    setCheckoutSuccess(null);
    let whatsappWindow = null;

    try {
      whatsappWindow = window.open('about:blank', '_blank');
      const order = await createOrder({
        customer_name: name,
        customer_phone: phone,
        customer_email: customerEmail.trim(),
        delivery_address: orderType === 'delivery' ? address : '',
        order_type: orderType,
        ...(orderType === 'delivery'
          ? { delivery_area: selectedDeliveryArea.id }
          : {}),
        ...(activeCoupon ? { coupon_code: activeCoupon.code } : {}),
        items: cart.map((item) => ({
          product: item.id,
          quantity: item.quantity,
        })),
      });

      const orderDateTime = new Date().toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
      const orderItems = order.items
        .map(
          (item) =>
            `- ${item.product_name} × ${item.quantity} = ₹${item.subtotal}`
        )
        .join('\n');
      const message = [
        `NEW ORDER – ${settings.business_name.toUpperCase()}`,
        `ORDER NUMBER: ${order.order_number}`,
        '',
        `ORDER TYPE: ${orderType.toUpperCase()}`,
        ...(order.delivery_area ? [`Delivery Area: ${order.delivery_area}`] : []),
        '',
        'CUSTOMER DETAILS:',
        `Name: ${name}`,
        `Phone: ${phone}`,
        ...(customerEmail.trim() ? [`Email: ${customerEmail.trim()}`] : []),
        `Delivery Address: ${orderType === 'delivery' ? address : 'Not applicable (takeaway)'}`,
        '',
        'ORDER ITEMS:',
        orderItems,
        `SUBTOTAL: ₹${order.subtotal}`,
        ...(order.offer_code
          ? [`COUPON CODE: ${order.offer_code}`, `DISCOUNT: -₹${order.discount_amount}`]
          : []),
        `DELIVERY CHARGE: ₹${order.delivery_fee}`,
        `TOTAL AMOUNT: ₹${order.total_amount}`,
        '',
        'Payment Method: Cash on Delivery',
        '',
        `ORDER DATE & TIME: ${orderDateTime}`,
        '',
        'Please confirm this order.',
      ].join('\n');
      const whatsappUrl = `https://wa.me/${settings.whatsapp_number}?text=${encodeURIComponent(message)}`;

      let trackingSaved = true;
      try {
        rememberOrder(order.order_number, order.tracking_token);
      } catch (error) {
        trackingSaved = false;
        console.error('Could not save order tracking information.', error);
      }
      clearCart();
      setCheckoutSuccess({
        orderNumber: order.order_number,
        whatsappUrl,
        trackingSaved,
      });
      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.opener = null;
        whatsappWindow.location.href = whatsappUrl;
      }
    } catch (error) {
      if (whatsappWindow && !whatsappWindow.closed) {
        whatsappWindow.close();
      }
      setValidationError(
        error instanceof Error
          ? error.message
          : 'Order could not be saved. Your cart has not been cleared.'
      );
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="cart-drawer-overlay" onClick={closeCart}>
      <div className="cart-drawer-content" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="cart-header">
          <div className="cart-header-title">
            <ShoppingBag size={22} color="#1B3B2B" />
            <h3>Your Bowl ({totalItems})</h3>
          </div>
          <button className="cart-close-btn" onClick={closeCart}>
            <X size={24} />
          </button>
        </div>

        {/* Cart Body */}
        {cart.length > 0 ? (
          <>
            {/* Items List */}
            <div className="cart-items-list">
              {cart.map((item) => (
                <div key={item.id} className="cart-item">
                  <img src={item.image} alt={item.name} title={item.imageCredit} className="cart-item-img" />
                  
                  <div className="cart-item-details">
                    <h4 className="cart-item-name">{item.name}</h4>
                    <span className="cart-item-price">₹{item.price}</span>
                  </div>

                  {/* Quantity Controls */}
                  <div className="cart-item-actions">
                    <div className="qty-controls">
                      <button 
                        className="qty-btn" 
                        onClick={() => updateQuantity(item.id, -1)}
                        aria-label="Decrease quantity"
                        disabled={isSubmitting}
                      >
                        <Minus size={14} />
                      </button>
                      <span key={item.quantity} className="qty-value">{item.quantity}</span>
                      <button 
                        className="qty-btn" 
                        onClick={() => updateQuantity(item.id, 1)}
                        aria-label="Increase quantity"
                        disabled={isSubmitting}
                      >
                        <Plus size={14} />
                      </button>
                    </div>

                    <button 
                      className="remove-item-btn" 
                      onClick={() => removeFromCart(item.id)}
                      title="Remove item"
                      disabled={isSubmitting}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Order Settings Form */}
            <div className="cart-options">
              <div className="order-type-tabs">
                <button 
                  className={`type-tab ${orderType === 'delivery' ? 'active' : ''}`}
                  onClick={() => { setOrderType('delivery'); setValidationError(''); }}
                  disabled={isSubmitting}
                >
                  🚴 Delivery
                </button>
                <button 
                  className={`type-tab ${orderType === 'takeaway' ? 'active' : ''}`}
                  onClick={() => { setOrderType('takeaway'); setValidationError(''); }}
                  disabled={isSubmitting}
                >
                  🛍️ Takeaway / Pickup
                </button>
              </div>

              <div className="input-group">
                <input
                  type="email"
                  placeholder="Email (optional)"
                  value={customerEmail}
                  onChange={(e) => { setCustomerEmail(e.target.value); setValidationError(''); }}
                  className="cart-input"
                  aria-label="Email address (optional)"
                  autoComplete="email"
                  disabled={isSubmitting}
                />
              </div>

              <div className="input-group">
                <input 
                  type="text"
                  placeholder="Your Name"
                  value={customerName}
                  onChange={(e) => { setCustomerName(e.target.value); setValidationError(''); }}
                  className="cart-input"
                  aria-label="Your name"
                  aria-required="true"
                  disabled={isSubmitting}
                />
              </div>

              <div className="input-group">
                <input
                  type="tel"
                  placeholder="Phone Number"
                  value={customerPhone}
                  onChange={(e) => { setCustomerPhone(e.target.value); setValidationError(''); }}
                  className="cart-input"
                  aria-label="Phone number"
                  aria-required="true"
                  autoComplete="tel"
                  disabled={isSubmitting}
                />
              </div>

              <form className="coupon-form" onSubmit={handleApplyCoupon}>
                <label className="cart-input-label" htmlFor="coupon-code">
                  Coupon code
                </label>
                <div className="coupon-controls">
                  <input
                    id="coupon-code"
                    type="text"
                    placeholder="Enter coupon code"
                    value={couponCode}
                    onChange={(event) => {
                      setCouponCode(event.target.value);
                      setAppliedCoupon(null);
                      setCouponMessage('');
                      setCouponMessageType('');
                    }}
                    className="cart-input"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck="false"
                    disabled={isSubmitting || isApplyingCoupon || Boolean(activeCoupon)}
                  />
                  {activeCoupon ? (
                    <button
                      className="coupon-button coupon-remove-button"
                      type="button"
                      onClick={handleRemoveCoupon}
                      disabled={isSubmitting}
                    >
                      Remove
                    </button>
                  ) : (
                    <button
                      className="coupon-button"
                      type="submit"
                      disabled={isSubmitting || isApplyingCoupon || !couponCode.trim()}
                    >
                      {isApplyingCoupon ? 'Applying…' : 'Apply'}
                    </button>
                  )}
                </div>
                {activeCoupon && (
                  <p className="coupon-applied">
                    {activeCoupon.code} applied · Save ₹{formatAmount(activeCoupon.discount_amount)}
                  </p>
                )}
                {couponMessage && (
                  <p
                    className={`coupon-message ${couponMessageType}`}
                    role={couponMessageType === 'error' ? 'alert' : 'status'}
                  >
                    {couponMessage}
                  </p>
                )}
              </form>

              {orderType === 'delivery' && (
                <>
                  <div className="input-group">
                    <label className="cart-input-label" htmlFor="delivery-area">
                      Delivery area
                    </label>
                    <select
                      id="delivery-area"
                      value={deliveryAreaId}
                      onChange={(event) => {
                        setDeliveryAreaId(event.target.value);
                        setValidationError('');
                      }}
                      className="cart-input"
                      aria-label="Delivery area"
                      aria-required="true"
                      disabled={isSubmitting || isLoadingDeliveryAreas || Boolean(deliveryAreasError)}
                    >
                      <option value="">
                        {isLoadingDeliveryAreas
                          ? 'Loading delivery areas…'
                          : 'Select your delivery area'}
                      </option>
                      {deliveryAreas.map((area) => (
                        <option key={area.id} value={area.id}>
                          {area.name} · PIN {area.pincode} · ₹{area.delivery_charge}
                        </option>
                      ))}
                    </select>
                    {deliveryAreasError && (
                      <p className="cart-delivery-note" role="alert">
                        {deliveryAreasError}
                      </p>
                    )}
                    {!isLoadingDeliveryAreas && !deliveryAreasError && !deliveryAreas.length && (
                      <p className="cart-delivery-note">
                        No delivery areas are available. Takeaway is still available.
                      </p>
                    )}
                  </div>
                  <div className="input-group">
                    <input
                      type="text"
                      placeholder="Delivery Address / Landmark"
                      value={customerAddress}
                      onChange={(e) => { setCustomerAddress(e.target.value); setValidationError(''); }}
                      className="cart-input"
                      aria-label="Delivery address"
                      aria-required="true"
                      autoComplete="street-address"
                      disabled={isSubmitting}
                    />
                  </div>
                </>
              )}

              <div className="input-group">
                <input
                  type="text"
                  value="Cash on Delivery"
                  className="cart-input"
                  aria-label="Payment method"
                  readOnly
                />
              </div>
            </div>

            {/* Footer Summary & Checkout */}
            <div className="cart-footer">
              {validationError && <p className="cart-validation-error" role="alert">{validationError}</p>}
              <div className="price-summary">
                <div className="summary-row">
                  <span>Subtotal</span>
                  <span>
                    ₹{Number(activeCoupon?.subtotal ?? totalPrice).toFixed(2)}
                  </span>
                </div>
                {activeCoupon && (
                  <div className="summary-row coupon-discount-row">
                    <span>Discount ({activeCoupon.code})</span>
                    <span>−₹{formatAmount(activeCoupon.discount_amount)}</span>
                  </div>
                )}
                <div className="summary-row">
                  <span>Delivery Fee</span>
                  <span className={Number(deliveryFee) === 0 ? 'free-tag' : 'delivery-charge-value'}>
                    {Number(deliveryFee) === 0 ? 'FREE' : `₹${deliveryFee}`}
                  </span>
                </div>
                <div className="summary-row total-row">
                  <span>Total Payable</span>
                  <span className="total-amount">₹{totalPayable}</span>
                </div>
              </div>

              <button
                className="btn btn-primary btn-checkout"
                onClick={handleWhatsAppCheckout}
                disabled={isSubmitting || isApplyingCoupon || (
                  orderType === 'delivery'
                  && (isLoadingDeliveryAreas || Boolean(deliveryAreasError) || !deliveryAreas.length)
                )}
                aria-busy={isSubmitting}
              >
                <Send size={18} /> {isSubmitting ? 'Saving order...' : 'Checkout via WhatsApp'}
              </button>

              <button className="clear-all-link" onClick={clearCart} disabled={isSubmitting}>
                Clear All Items
              </button>
            </div>
          </>
        ) : (
          /* Empty State */
          <div className="cart-empty-state">
            <div className="empty-icon-box">
              <ShoppingBag size={48} />
            </div>
            <h3>Your Bowl is Empty</h3>
            <p>You haven't added any Malabar delicacies yet. Explore our delicious menu!</p>
            {checkoutSuccess && (
              <p role="status">
                Order {checkoutSuccess.orderNumber} was saved.{' '}
                {checkoutSuccess.trackingSaved ? (
                  <a href="#my-orders" onClick={closeCart}>
                    Track it in My Orders
                  </a>
                ) : (
                  'This browser could not save its tracking access.'
                )}{' '}
                If WhatsApp did not open,{' '}
                <a
                  href={checkoutSuccess.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  continue to WhatsApp
                </a>
                .
              </p>
            )}
            <a href="#menu" className="btn btn-primary" onClick={closeCart}>
              Explore Menu <ArrowRight size={18} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

export default Cart;
