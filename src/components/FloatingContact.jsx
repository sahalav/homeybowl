import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  Send,
  X,
} from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import {
  submitCallRequest,
  validatePhoneNumber,
} from '../services/callRequestsApi';
import './FloatingContact.css';

const toTelHref = (phone) => {
  const cleaned = String(phone ?? '').replace(/[^\d+]/g, '');
  return cleaned ? `tel:${cleaned}` : '';
};

const FloatingContact = () => {
  const { settings } = useWebsiteSettings();
  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState('options'); // 'options' | 'form' | 'success'
  const [name, setName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const telHref = toTelHref(settings.phone);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const toggleOpen = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next && view === 'success') {
        setView('options');
      }
      setError('');
      return next;
    });
  };

  const resetForm = () => {
    setName('');
    setPhoneNumber('');
    setMessage('');
    setError('');
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    const trimmedPhone = phoneNumber.trim();
    const trimmedMessage = message.trim();

    if (!trimmedName) {
      setError('Enter your name.');
      return;
    }
    const phoneError = validatePhoneNumber(trimmedPhone);
    if (phoneError) {
      setError(phoneError);
      return;
    }
    if (!trimmedMessage) {
      setError('Enter a short message.');
      return;
    }

    setError('');
    setIsSubmitting(true);
    try {
      await submitCallRequest({
        name: trimmedName,
        phoneNumber: trimmedPhone,
        message: trimmedMessage,
      });
      resetForm();
      setView('success');
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : 'Could not submit your call request.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="floating-contact-root">
      {isOpen && (
        <section
          className="floating-contact-panel"
          aria-label="Contact options"
          role="dialog"
        >
          <header className="floating-contact-header">
            <div>
              <span className="floating-contact-eyebrow">
                {settings.business_name}
              </span>
              <h3>Contact Us</h3>
            </div>
            <button
              type="button"
              className="floating-contact-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close contact options"
            >
              <X size={18} />
            </button>
          </header>

          {view === 'options' && (
            <div className="floating-contact-options">
              {telHref ? (
                <a
                  href={telHref}
                  className="floating-contact-option call-now"
                  onClick={() => setIsOpen(false)}
                >
                  <span className="floating-option-icon">
                    <PhoneCall size={20} />
                  </span>
                  <span className="floating-option-text">
                    <strong>Call Now</strong>
                    <small>{settings.phone}</small>
                  </span>
                </a>
              ) : (
                <div className="floating-contact-option disabled">
                  <span className="floating-option-icon">
                    <PhoneCall size={20} />
                  </span>
                  <span className="floating-option-text">
                    <strong>Call Now</strong>
                    <small>Phone number unavailable</small>
                  </span>
                </div>
              )}

              <button
                type="button"
                className="floating-contact-option request-call"
                onClick={() => {
                  setError('');
                  setView('form');
                }}
              >
                <span className="floating-option-icon">
                  <PhoneIncoming size={20} />
                </span>
                <span className="floating-option-text">
                  <strong>Request a Call</strong>
                  <small>Leave your number and we will call you back</small>
                </span>
              </button>
            </div>
          )}

          {view === 'form' && (
            <form className="floating-contact-form" onSubmit={handleSubmit} noValidate>
              <label>
                Name
                <input
                  type="text"
                  placeholder="Your full name"
                  maxLength={160}
                  required
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </label>

              <label>
                Phone Number
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  maxLength={32}
                  required
                  value={phoneNumber}
                  onChange={(event) => setPhoneNumber(event.target.value)}
                />
              </label>

              <label>
                Message
                <textarea
                  rows={3}
                  placeholder="Order inquiry, catering, or table reservation…"
                  maxLength={2000}
                  required
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                />
              </label>

              {error && (
                <p className="floating-contact-error" role="alert">
                  {error}
                </p>
              )}

              <div className="floating-contact-form-actions">
                <button
                  type="button"
                  className="floating-contact-back"
                  onClick={() => {
                    setError('');
                    setView('options');
                  }}
                  disabled={isSubmitting}
                >
                  Back
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm floating-contact-submit"
                  disabled={isSubmitting}
                >
                  <Send size={15} />
                  {isSubmitting ? 'Sending…' : 'Request Call'}
                </button>
              </div>
            </form>
          )}

          {view === 'success' && (
            <div className="floating-contact-success" role="status">
              <CheckCircle2 size={36} className="floating-success-icon" />
              <h4>Call Request Received</h4>
              <p>
                Thank you! Our team at {settings.business_name} will call you back
                shortly.
              </p>
              <div className="floating-contact-form-actions">
                <button
                  type="button"
                  className="floating-contact-back"
                  onClick={() => setView('options')}
                >
                  Options
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm floating-contact-submit"
                  onClick={() => setIsOpen(false)}
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      <button
        type="button"
        className={`floating-contact-trigger ${isOpen ? 'open' : ''}`}
        onClick={toggleOpen}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close contact menu' : 'Open contact options'}
      >
        {isOpen ? <X size={20} /> : <Phone size={20} />}
        <span>Contact</span>
      </button>
    </div>
  );
};

export default FloatingContact;
