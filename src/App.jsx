import React, { useEffect } from 'react';
import { CartProvider, useCart } from './context/CartContext';

import Navbar from './components/Navbar';
import Hero from './components/Hero';
import Menu from './components/Menu';
import About from './components/About';
import WhyChooseUs from './components/WhyChooseUs';
import SpecialBanner from './components/SpecialBanner';
import Gallery from './components/Gallery';
import Testimonials from './components/Testimonials';
import Contact from './components/Contact';
import Footer from './components/Footer';
import Cart from './components/Cart';
import FaqChatbot from './components/FaqChatbot';
import FloatingContact from './components/FloatingContact';
import MyOrders from './components/MyOrders';
import CustomerManagement from './components/CustomerManagement';
import AdminDashboard from './components/AdminDashboard';
import DeliveryManagement from './components/DeliveryManagement';
import WebsiteSettings from './components/WebsiteSettings';
import ReviewManagement from './components/ReviewManagement';
import Reports from './components/Reports';
import {
  useWebsiteSettings,
  WebsiteSettingsProvider,
} from './context/WebsiteSettingsContext';

// Toast notification displayed when an item is added to cart
const Toast = () => {
  const { toastMessage } = useCart();
  if (!toastMessage) return null;
  return (
    <div className="toast-container">
      <div className="toast">{toastMessage}</div>
    </div>
  );
};

const AppContent = () => {
  // Close body scroll when cart is open
  const { isCartOpen } = useCart();
  const { error: websiteSettingsError } = useWebsiteSettings();

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || !('IntersectionObserver' in window)) return undefined;

    const revealSelector = [
      '.hero-content',
      '.hero-visual',
      '.section-header',
      '.food-card',
      '.about-visual',
      '.about-content',
      '.why-card',
      '.banner-content',
      '.gallery-item',
      '.testimonial-card',
      '.contact-card',
      '.whatsapp-action-card',
      '.map-placeholder-card',
      '.footer-top-grid > *',
      '.footer-bottom',
    ].join(', ');

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' });

    const observeNewElements = (node) => {
      if (!(node instanceof Element)) return;
      if (node.matches(revealSelector)) observer.observe(node);
      node.querySelectorAll(revealSelector).forEach((element) => observer.observe(element));
    };

    document.documentElement.classList.add('motion-ready');
    observeNewElements(document.body);

    const mutationObserver = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach(observeNewElements);
      });
    });
    mutationObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      mutationObserver.disconnect();
      document.documentElement.classList.remove('motion-ready');
    };
  }, []);

  useEffect(() => {
    if (isCartOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isCartOpen]);

  return (
    <>
      {/* Sticky Navigation */}
      <Navbar />
      {websiteSettingsError && (
        <p className="website-settings-alert" role="alert">
          Website details could not be refreshed: {websiteSettingsError}
        </p>
      )}

      {/* Main Page Content */}
      <main>
        {/* 1. Hero Banner */}
        <Hero />

        {/* 2. Popular Dishes + Full Menu */}
        <Menu />

        {/* Customer order tracking */}
        <MyOrders />

        {/* 3. About Homey Bowl */}
        <About />

        {/* 4. Why Choose Us */}
        <WhyChooseUs />

        {/* 5. Promotional Banner */}
        <SpecialBanner />

        {/* 6. Food Gallery */}
        <Gallery />

        {/* 7. Customer Testimonials */}
        <Testimonials />

        {/* 8. Contact & Location */}
        <Contact />
      </main>

      {/* Footer */}
      <Footer />

      {/* Cart Slide-out Drawer */}
      <Cart />

      {/* Floating FAQ Chatbot */}
      <FaqChatbot />

      {/* Floating Contact Button */}
      <FloatingContact />

      {/* Add-to-cart Toast Notification */}
      <Toast />
    </>
  );
};

const AppRoutes = () => {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';

  if (pathname === '/admin/dashboard') {
    return <AdminDashboard />;
  }

  if (pathname === '/admin/customers') {
    return <CustomerManagement />;
  }

  if (pathname === '/admin/delivery') {
    return <DeliveryManagement />;
  }
  if (pathname === '/admin/settings') {
    return <WebsiteSettings />;
  }
  if (pathname === '/admin/reviews') {
    return <ReviewManagement />;
  }
  if (pathname === '/admin/reports') {
    return <Reports />;
  }

  return (
    <CartProvider>
      <AppContent />
    </CartProvider>
  );
};

const App = () => (
  <WebsiteSettingsProvider>
    <AppRoutes />
  </WebsiteSettingsProvider>
);

export default App;
