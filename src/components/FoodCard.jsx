import React from 'react';
import { Plus, Star, ShoppingCart, Check } from 'lucide-react';
import { useCart } from '../context/CartContext';
import './FoodCard.css';

const FoodCard = ({ item, revealIndex = 0 }) => {
  const { addToCart, cart } = useCart();

  const cartItem = cart.find((i) => i.id === item.id);
  const inCartQty = cartItem ? cartItem.quantity : 0;

  return (
    <div className="food-card" style={{ '--reveal-delay': `${(revealIndex % 8) * 55}ms` }}>
      {/* Food Image Container */}
      <div className="food-card-img-wrapper">
        <img
          src={item.image}
          alt={item.name}
          title={item.imageCredit}
          className="food-card-img"
          loading="lazy"
        />
        
        {/* Top Badges */}
        <div className="food-card-badges">
          <span className={`food-indicator ${item.isVeg ? 'veg' : 'non-veg'}`} title={item.isVeg ? 'Vegetarian' : 'Non-Vegetarian'} />
          {item.isPopular && <span className="popular-badge">Popular</span>}
        </div>

        {/* Rating overlay */}
        <div className="rating-badge">
          <Star size={12} fill="#FF9F29" color="#FF9F29" />
          <span>{item.rating}</span>
        </div>
      </div>

      {/* Card Body */}
      <div className="food-card-content">
        <div className="food-card-header">
          <h3 className="food-card-title">{item.name}</h3>
        </div>

        <p className="food-card-desc">{item.description}</p>

        {/* Footer: Price & Action */}
        <div className="food-card-footer">
          <div className="price-tag">
            <span className="currency">₹</span>
            <span className="amount">{item.price}</span>
          </div>

          <button 
            className={`add-cart-btn ${inCartQty > 0 ? 'added' : ''}`}
            onClick={() => addToCart(item)}
            aria-label={`Add ${item.name} to cart`}
          >
            {inCartQty > 0 ? (
              <>
                <Check size={16} /> Added ({inCartQty})
              </>
            ) : (
              <>
                <Plus size={16} /> Add
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export default FoodCard;
