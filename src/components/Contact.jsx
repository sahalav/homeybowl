import React from 'react';
import {
  MapPin,
  Phone,
  Clock,
  Instagram,
  Facebook,
  MessageCircle,
  ExternalLink,
  Send,
  PackageCheck,
} from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './Contact.css';

const Contact = () => {
  const { settings } = useWebsiteSettings();
  const whatsappMessage = encodeURIComponent(
    `Hello ${settings.business_name}! I would like to place a food order.`,
  );
  const hasDeliveryInformation = Boolean(
    settings.delivery_timings
    || settings.estimated_delivery_time
    || (settings.minimum_order_amount !== null
      && settings.minimum_order_amount !== '')
    || settings.delivery_policy
    || settings.cancellation_policy,
  );
  const minimumOrderAmount = settings.minimum_order_amount !== null
    && settings.minimum_order_amount !== ''
    ? `₹${Number(settings.minimum_order_amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
    : '';

  return (
    <section id="contact" className="contact-section">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Get in Touch</span>
          <h2 className="section-title">
            Visit or Order From {settings.business_name}
          </h2>
          <p className="section-subtitle">
            We are ready to serve you piping hot homemade Malabar delicacies.
          </p>
        </div>

        <div className="contact-grid">
          {/* Left Contact Info Cards */}
          <div className="contact-info-column">
            {/* Address */}
            <div className="contact-card">
              <div className="contact-icon-box">
                <MapPin size={22} />
              </div>
              <div>
                <h3>Location</h3>
                <p>{settings.business_name}, {settings.address}</p>
              </div>
            </div>

            {/* Phone & WhatsApp */}
            <div className="contact-card">
              <div className="contact-icon-box">
                <Phone size={22} />
              </div>
              <div>
                <h3>Phone & Ordering</h3>
                <p>{settings.phone}</p>
                <span className="info-sub">Direct call for table reservations & takeaway</span>
              </div>
            </div>

            {/* Hours */}
            <div className="contact-card">
              <div className="contact-icon-box">
                <Clock size={22} />
              </div>
              <div>
                <h3>Opening Hours</h3>
                <p>{settings.opening_hours}</p>
                <span className="info-sub">Non-stop kitchen & fast delivery</span>
              </div>
            </div>

            {hasDeliveryInformation && (
              <div className="contact-card">
                <div className="contact-icon-box">
                  <PackageCheck size={22} />
                </div>
                <div>
                  <h3>Delivery Information</h3>
                  {settings.delivery_timings && (
                    <p><strong>Delivery timings:</strong> {settings.delivery_timings}</p>
                  )}
                  {settings.estimated_delivery_time && (
                    <p>
                      <strong>Estimated delivery time:</strong>{' '}
                      {settings.estimated_delivery_time}
                    </p>
                  )}
                  {minimumOrderAmount && (
                    <p><strong>Minimum order amount:</strong> {minimumOrderAmount}</p>
                  )}
                  {settings.delivery_policy && (
                    <p><strong>Delivery policy:</strong> {settings.delivery_policy}</p>
                  )}
                  {settings.cancellation_policy && (
                    <p>
                      <strong>Cancellation policy:</strong>{' '}
                      {settings.cancellation_policy}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* WhatsApp Direct Action Banner */}
            <div className="whatsapp-action-card">
              <div className="wa-header">
                <MessageCircle size={28} color="#25D366" />
                <div>
                  <h4>Instant WhatsApp Order</h4>
                  <p>Order directly on WhatsApp for quick delivery</p>
                </div>
              </div>
              <a 
                href={`https://wa.me/${settings.whatsapp_number}?text=${whatsappMessage}`}
                target="_blank" 
                rel="noopener noreferrer"
                className="btn btn-primary btn-wa"
              >
                <Send size={18} /> Order via WhatsApp Now
              </a>
            </div>

            {/* Social Links */}
            <div className="contact-social-row">
              {settings.instagram_url && (
                <a
                  href={settings.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="social-btn instagram"
                >
                  <Instagram size={20} /> Instagram
                </a>
              )}
              {settings.facebook_url && (
                <a
                  href={settings.facebook_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="social-btn facebook"
                >
                  <Facebook size={20} /> Facebook
                </a>
              )}
            </div>
          </div>

          {/* Right Map Placeholder & Quick Inquiry */}
          <div className="contact-map-column">
            <div className="map-placeholder-card">
              <div className="map-header">
                <h3>Our Location Map</h3>
                <span className="map-tag">{settings.address}</span>
              </div>
              
              <div className="map-frame">
                {/* Styled Map Illustration/Mockup */}
                <div className="map-mockup">
                  <div className="pin-pulse">
                    <MapPin size={32} color="#E86A33" fill="#E86A33" />
                  </div>
                  <div className="map-details">
                    <strong>{settings.business_name}</strong>
                    <span>{settings.address}</span>
                  </div>
                </div>
              </div>

              <div className="map-footer">
                <a 
                  href={`https://maps.google.com/?q=${encodeURIComponent(settings.address)}`}
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="btn btn-outline btn-sm w-full"
                >
                  <ExternalLink size={16} /> Open in Google Maps
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Contact;
