import React, { useEffect, useState } from 'react';
import { ArrowRight, Star, HeartHandshake, Sparkles, ShoppingCart } from 'lucide-react';
import { useCart } from '../context/CartContext';
import './Hero.css';

const HERO_VIDEO_PATH = '/videos/homey-bowl-hero.mp4';
const HERO_POSTER =
  'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=80';
const HERO_IMAGE_ALT = 'Authentic Malabar Porotta and Chicken Curry Feast';

const Hero = () => {
  const { openCart } = useCart();
  const [hasHeroVideo, setHasHeroVideo] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    fetch(HERO_VIDEO_PATH, { method: 'HEAD', signal: controller.signal })
      .then((response) => {
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.toLowerCase().startsWith('video/mp4')) {
          setHasHeroVideo(true);
        }
      })
      .catch((error) => {
        if (error.name !== 'AbortError') setHasHeroVideo(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <section id="home" className="hero-section">
      <div className="container hero-container">
        {/* Left Hero Content */}
        <div className="hero-content">
          <div className="hero-badge">
            <Sparkles size={16} className="badge-icon" />
            <span>Authentic Kerala & Malabar Kitchen</span>
          </div>

          <h1 className="hero-title">
            Authentic Malabar Flavours, <span className="highlight-text">Made with Love</span>
          </h1>

          <p className="hero-subheading">
            Delicious Kerala & Malabar favourites prepared with the warmth, fresh spices, and unforgettable taste of home.
          </p>

          <div className="hero-actions">
            <a href="#menu" className="btn btn-primary btn-hero">
              Explore Menu <ArrowRight size={18} />
            </a>
            <a href="#menu" className="btn btn-outline btn-hero">
              <ShoppingCart size={18} /> Order Now
            </a>
          </div>

          {/* Social Proof / Key Highlights */}
          <div className="hero-features">
            <div className="feature-pill">
              <div className="feature-icon-wrapper">
                <HeartHandshake size={18} />
              </div>
              <div className="feature-info">
                <strong>100% Homemade</strong>
                <span>Traditional Recipes</span>
              </div>
            </div>

            <div className="feature-pill">
              <div className="feature-icon-wrapper star-bg">
                <Star size={18} fill="#FF9F29" color="#FF9F29" />
              </div>
              <div className="feature-info">
                <strong>4.9 Stars Rating</strong>
                <span>1,200+ Happy Customers</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Hero Image Card */}
        <div className="hero-visual">
          <div className="hero-image-frame">
            {hasHeroVideo ? (
              <video
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                poster={HERO_POSTER}
                className="hero-main-img"
                aria-label={HERO_IMAGE_ALT}
                onError={() => setHasHeroVideo(false)}
              >
                <source src={HERO_VIDEO_PATH} type="video/mp4" />
                <img
                  src={HERO_POSTER}
                  alt={HERO_IMAGE_ALT}
                  className="hero-main-img"
                />
              </video>
            ) : (
              <img src={HERO_POSTER} alt={HERO_IMAGE_ALT} className="hero-main-img" />
            )}

            {/* Floating Badge 1 */}
            <div className="floating-card top-left">
              <span className="badge-tag">🔥 Chef's Special</span>
              <p className="badge-title">Hot Kerala Porotta & Chicken Curry</p>
            </div>

            {/* Floating Badge 2 */}
            <div className="floating-card bottom-right">
              <div className="rating-row">
                <Star size={14} fill="#FF9F29" color="#FF9F29" />
                <Star size={14} fill="#FF9F29" color="#FF9F29" />
                <Star size={14} fill="#FF9F29" color="#FF9F29" />
                <Star size={14} fill="#FF9F29" color="#FF9F29" />
                <Star size={14} fill="#FF9F29" color="#FF9F29" />
              </div>
              <span className="rating-label">"Best Porotta in Town!"</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
