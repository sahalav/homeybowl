import React from 'react';
import { Leaf, Award, Heart, Zap } from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import './WhyChooseUs.css';

const FEATURES = [
  {
    id: 1,
    icon: Leaf,
    title: 'Fresh Ingredients',
    description: 'We source fresh farm produce, pure coconut oil, and stone-ground spices every morning.'
  },
  {
    id: 2,
    icon: Award,
    title: 'Authentic Flavours',
    description: 'Genuine Malabar recipes handed down through generations for that signature homely taste.'
  },
  {
    id: 3,
    icon: Heart,
    title: 'Made with Care',
    description: 'Cooked fresh to order in small batches without artificial colors or preservatives.'
  },
  {
    id: 4,
    icon: Zap,
    title: 'Quick & Fresh',
    description: 'Piping hot food delivered fast in eco-friendly leak-proof packaging to keep it crisp.'
  }
];

const WhyChooseUs = () => {
  const { settings } = useWebsiteSettings();

  return (
    <section className="why-us-section">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Why Choose Us</span>
          <h2 className="section-title">The {settings.business_name} Difference</h2>
          <p className="section-subtitle">
            We take pride in cooking food that warms your soul and satisfies your cravings.
          </p>
        </div>

        <div className="why-us-grid">
          {FEATURES.map((feat) => {
            const IconComponent = feat.icon;
            return (
              <div key={feat.id} className="why-card">
                <div className="why-icon-wrapper">
                  <IconComponent size={28} />
                </div>
                <h3 className="why-title">{feat.title}</h3>
                <p className="why-desc">{feat.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default WhyChooseUs;
