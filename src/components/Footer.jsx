import React from 'react';
import {
  UtensilsCrossed,
  Phone,
  MapPin,
  Mail,
  Instagram,
  Facebook,
  Heart,
  Clock3,
} from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './Footer.css';

const Footer = () => {
  const { settings } = useWebsiteSettings();

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top-grid">
          {/* Brand Info */}
          <div className="footer-brand-col">
            <a href="#home" className="footer-logo">
              <div className="footer-logo-icon">
                {settings.logo
                  ? <img className="brand-logo-image" src={settings.logo} alt="" />
                  : <UtensilsCrossed size={22} color="#FFFFFF" />}
              </div>
              <div className="brand-text">
                <span className="brand-name white">{settings.business_name}</span>
                <span className="brand-tag">{settings.tagline}</span>
              </div>
            </a>

            <p className="footer-about-text">
              Authentic Kerala & Malabar food prepared with fresh ingredients, traditional spices, and the genuine warmth of home.
            </p>

            <div className="footer-socials">
              {settings.instagram_url && (
                <a href={settings.instagram_url} target="_blank" rel="noopener noreferrer" aria-label="Instagram">
                  <Instagram size={18} />
                </a>
              )}
              {settings.facebook_url && (
                <a href={settings.facebook_url} target="_blank" rel="noopener noreferrer" aria-label="Facebook">
                  <Facebook size={18} />
                </a>
              )}
              <a href={`https://wa.me/${settings.whatsapp_number}`} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
                <Phone size={18} />
              </a>
            </div>
          </div>

          {/* Quick Links */}
          <div className="footer-links-col">
            <h4 className="footer-heading">Quick Links</h4>
            <ul className="footer-nav">
              <li><a href="#home">Home</a></li>
              <li><a href="#menu">Popular Menu</a></li>
              <li><a href="#about">About Our Kitchen</a></li>
              <li><a href="#gallery">Food Gallery</a></li>
              <li><a href="#testimonials">Customer Reviews</a></li>
              <li><a href="#contact">Contact Us</a></li>
            </ul>
          </div>

          {/* Menu Categories */}
          <div className="footer-links-col">
            <h4 className="footer-heading">Menu Highlights</h4>
            <ul className="footer-nav">
              <li><a href="#menu">Kerala Porotta & Breads</a></li>
              <li><a href="#menu">Malabar Chicken Biryani</a></li>
              <li><a href="#menu">Kerala Beef Fry</a></li>
              <li><a href="#menu">Nadan Chicken Curry</a></li>
              <li><a href="#menu">Pazham Pori & Unnakaya</a></li>
              <li><a href="#menu">Fresh Tropical Drinks</a></li>
            </ul>
          </div>

          {/* Contact Details */}
          <div className="footer-contact-col">
            <h4 className="footer-heading">Contact & Hours</h4>
            <ul className="footer-contact-list">
              <li>
                <MapPin size={18} className="contact-icon" />
                <span>{settings.address}</span>
              </li>
              <li>
                <Phone size={18} className="contact-icon" />
                <span>{settings.phone}</span>
              </li>
              <li>
                <Mail size={18} className="contact-icon" />
                <span>{settings.email}</span>
              </li>
              <li>
                <Clock3 size={18} className="contact-icon" />
                <span>{settings.opening_hours}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Footer Bottom Bar */}
        <div className="footer-bottom">
          <p>© {new Date().getFullYear()} {settings.business_name}. All Rights Reserved. Crafted with <Heart size={14} fill="#E86A33" color="#E86A33" style={{ display: 'inline', margin: '0 2px' }} /> for Malabar food lovers.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
