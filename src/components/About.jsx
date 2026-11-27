import React from 'react';
import { ShieldCheck, Flame, Heart, Utensils } from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './About.css';

const About = () => {
  const { settings } = useWebsiteSettings();

  return (
    <section id="about" className="about-section">
      <div className="container about-container">
        {/* Left Visual Frame */}
        <div className="about-visual">
          <div className="about-image-card">
            <img 
              src="https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=900&q=80" 
              alt="Authentic Kerala Claypot Cooking & Homemade Spices" 
              className="about-img"
            />
            <div className="about-floating-badge">
              <span className="badge-years">100%</span>
              <span className="badge-text">Authentic Recipes</span>
            </div>
          </div>
        </div>

        {/* Right Story Content */}
        <div className="about-content">
          <span className="section-badge">Our Heritage Story</span>
          <h2 className="section-title">Food That Feels Like Home</h2>
          
          <p className="about-lead">
            At <strong>{settings.business_name}</strong>, we bring the rich, authentic culinary traditions of Malabar and Kerala straight to your table.
          </p>

          <p className="about-paragraph">
            Every dish is prepared using time-honored family recipes, fresh coconut, hand-crushed pepper, and stone-ground Malabar spices simmered slow in traditional earthenware pots. No preservatives, no shortcuts—just pure, uncompromised homemade love.
          </p>

          <div className="about-highlights-grid">
            <div className="about-highlight-item">
              <div className="highlight-icon">
                <Flame size={20} />
              </div>
              <div>
                <h4>Earthenware Claypots</h4>
                <p>Simmered slow for deep, natural spice infusion.</p>
              </div>
            </div>

            <div className="about-highlight-item">
              <div className="highlight-icon">
                <Heart size={20} />
              </div>
              <div>
                <h4>Pure Homemade Love</h4>
                <p>Cooked with the warmth and care of mother's kitchen.</p>
              </div>
            </div>

            <div className="about-highlight-item">
              <div className="highlight-icon">
                <ShieldCheck size={20} />
              </div>
              <div>
                <h4>Fresh Coconut & Spices</h4>
                <p>100% natural, locally sourced fresh ingredients daily.</p>
              </div>
            </div>

            <div className="about-highlight-item">
              <div className="highlight-icon">
                <Utensils size={20} />
              </div>
              <div>
                <h4>Hand-Layered Porotta</h4>
                <p>Authentic flaky Malabar-style porottas.</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default About;
