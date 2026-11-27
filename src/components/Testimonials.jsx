import React, { useEffect, useState } from 'react';
import { Star, Quote } from 'lucide-react';
import { fetchApprovedReviews } from '../services/reviewsApi';
import './Testimonials.css';

const Testimonials = () => {
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetchApprovedReviews(controller.signal)
      .then(setReviews)
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Customer reviews could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, []);

  return (
    <section id="testimonials" className="testimonials-section">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Customer Stories</span>
          <h2 className="section-title">Loved by Foodies Everywhere</h2>
          <p className="section-subtitle">
            Here is what our valuable guests have to say about our authentic Malabar food.
          </p>
        </div>

        {isLoading && <p className="testimonials-message" role="status">Loading approved reviews…</p>}
        {error && <p className="testimonials-message error" role="alert">{error}</p>}
        {!isLoading && !error && reviews.length === 0 && (
          <p className="testimonials-message">No approved reviews yet.</p>
        )}
        {!error && reviews.length > 0 && (
          <div className="testimonials-grid">
            {reviews.map((item) => (
              <div key={item.id} className="testimonial-card">
                <div className="testimonial-top">
                  <div className="stars-row">
                    {[...Array(item.rating)].map((_, i) => (
                      <Star key={i} size={16} fill="#FF9F29" color="#FF9F29" />
                    ))}
                  </div>
                  <Quote size={28} className="quote-icon" />
                </div>

                <p className="testimonial-text">“{item.comment}”</p>

                <div className="testimonial-user">
                  <div className="user-info">
                    <h4 className="user-name">{item.verified_customer}</h4>
                    <span className="user-location">Order verified</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};

export default Testimonials;
