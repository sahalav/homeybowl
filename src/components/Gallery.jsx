import React, { useState } from 'react';
import { GALLERY_ITEMS } from '../data/menuData';
import { Eye, X } from 'lucide-react';
import './Gallery.css';

const Gallery = () => {
  const [selectedImage, setSelectedImage] = useState(null);

  return (
    <section id="gallery" className="gallery-section">
      <div className="container">
        <div className="section-header">
          <span className="section-badge">Visual Delight</span>
          <h2 className="section-title">Food Gallery</h2>
          <p className="section-subtitle">
            Take a visual tour of our freshly prepared homemade Malabar delicacies.
          </p>
        </div>

        <div className="gallery-grid">
          {GALLERY_ITEMS.map((item) => (
            <div 
              key={item.id} 
              className="gallery-item"
              onClick={() => setSelectedImage(item)}
            >
              <img src={item.image} alt={item.title} title={item.imageCredit} className="gallery-img" />
              <div className="gallery-overlay">
                <span className="gallery-cat">{item.category}</span>
                <h4 className="gallery-title">{item.title}</h4>
                <div className="gallery-view-btn">
                  <Eye size={18} /> View Dish
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Lightbox Modal */}
      {selectedImage && (
        <div className="lightbox-overlay" onClick={() => setSelectedImage(null)}>
          <div className="lightbox-content" onClick={(e) => e.stopPropagation()}>
            <button className="lightbox-close" onClick={() => setSelectedImage(null)}>
              <X size={24} />
            </button>
            <img src={selectedImage.image} alt={selectedImage.title} title={selectedImage.imageCredit} className="lightbox-img" />
            <div className="lightbox-caption">
              <span className="section-badge">{selectedImage.category}</span>
              <h3>{selectedImage.title}</h3>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default Gallery;
