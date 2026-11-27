import React from 'react';
import { ShoppingBag, ArrowRight } from 'lucide-react';
import './SpecialBanner.css';

const SpecialBanner = () => {
  return (
    <section className="special-banner-section">
      <div className="container">
        <div className="banner-card">
          <div className="banner-content">
            <span className="banner-badge">Warm & Fresh Everyday</span>
            <h2 className="banner-title">Craving Something Delicious?</h2>
            <p className="banner-desc">
              From flaky layered porotta to rich Malabar chicken curry, bring home the taste you love in every single bite.
            </p>
            <div className="banner-actions">
              <a href="#menu" className="btn btn-primary btn-banner">
                <ShoppingBag size={18} /> Order Now <ArrowRight size={18} />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default SpecialBanner;
