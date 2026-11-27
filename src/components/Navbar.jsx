import React, { useState, useEffect } from 'react';
import { ShoppingBag, Menu as MenuIcon, X, Phone, UtensilsCrossed } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './Navbar.css';

const Navbar = () => {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { totalItems, openCart } = useCart();
  const { settings } = useWebsiteSettings();

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 30) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const closeMobileMenu = () => setMobileMenuOpen(false);

  return (
    <header className={`navbar ${isScrolled ? 'scrolled' : ''}`}>
      <div className="container navbar-container">
        {/* Logo */}
        <a href="#home" className="navbar-brand">
          <div className="logo-icon">
            {settings.logo
              ? <img className="brand-logo-image" src={settings.logo} alt="" />
              : <UtensilsCrossed size={22} color="#FFFFFF" />}
          </div>
          <div className="brand-text">
            <span className="brand-name">{settings.business_name}</span>
            <span className="brand-tag">{settings.tagline}</span>
          </div>
        </a>

        {/* Desktop Nav Links */}
        <nav className="nav-menu desktop-menu">
          <a href="#home" className="nav-link active">Home</a>
          <a href="#menu" className="nav-link">Menu</a>
          <a href="#about" className="nav-link">About</a>
          <a href="#gallery" className="nav-link">Gallery</a>
          <a href="#contact" className="nav-link">Contact</a>
          <a href="#my-orders" className="nav-link">My Orders</a>
        </nav>

        {/* Right CTA Actions */}
        <div className="nav-actions">
          {/* Cart Icon */}
          <button 
            className="cart-btn" 
            onClick={openCart} 
            aria-label="View Shopping Cart"
          >
            <ShoppingBag size={22} />
            {totalItems > 0 && <span className="cart-badge">{totalItems}</span>}
          </button>

          {/* Direct Order Button */}
          <a href="#menu" className="btn btn-primary btn-sm desktop-only">
            Order Now
          </a>

          {/* Mobile Hamburger Toggle */}
          <button 
            className="mobile-toggle" 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X size={26} /> : <MenuIcon size={26} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <div className={`mobile-menu-overlay ${mobileMenuOpen ? 'open' : ''}`} onClick={closeMobileMenu}>
        <div className="mobile-menu-content" onClick={(e) => e.stopPropagation()}>
          <div className="mobile-menu-header">
            <div className="brand-text">
              <span className="brand-name">{settings.business_name}</span>
              <span className="brand-tag">{settings.tagline}</span>
            </div>
            <button className="close-btn" onClick={closeMobileMenu}>
              <X size={24} />
            </button>
          </div>

          <nav className="mobile-nav-links">
            <a href="#home" onClick={closeMobileMenu}>Home</a>
            <a href="#menu" onClick={closeMobileMenu}>Menu & Customer Favourites</a>
            <a href="#about" onClick={closeMobileMenu}>About Us</a>
            <a href="#gallery" onClick={closeMobileMenu}>Food Gallery</a>
            <a href="#testimonials" onClick={closeMobileMenu}>Reviews</a>
            <a href="#contact" onClick={closeMobileMenu}>Contact & Location</a>
            <a href="#my-orders" onClick={closeMobileMenu}>My Orders</a>
          </nav>

          <div className="mobile-menu-footer">
            <a href="#menu" className="btn btn-primary w-full" onClick={closeMobileMenu}>
              Explore Full Menu
            </a>
            <a href={`https://wa.me/${settings.whatsapp_number}`} target="_blank" rel="noopener noreferrer" className="mobile-whatsapp">
              <Phone size={18} /> WhatsApp Order ({settings.phone})
            </a>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
