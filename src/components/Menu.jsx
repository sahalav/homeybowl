import React, { useEffect, useState } from 'react';
import FoodCard from './FoodCard';
import CategoryFilter from './CategoryFilter';
import { Search, Sparkles } from 'lucide-react';
import {
  fetchCatalogCategories,
  fetchCatalogProducts,
} from '../services/catalogApi';
import './Menu.css';

const Menu = () => {
  const [activeCategory, setActiveCategory] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const controller = new AbortController();

    const loadCatalog = async () => {
      setIsLoading(true);
      setError('');
      try {
        const [loadedProducts, loadedCategories] = await Promise.all([
          fetchCatalogProducts(controller.signal),
          fetchCatalogCategories(controller.signal),
        ]);
        if (!controller.signal.aborted) {
          setProducts(loadedProducts);
          setCategories(loadedCategories);
        }
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'An unexpected error occurred while loading the menu.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    };

    loadCatalog();
    return () => controller.abort();
  }, [retryCount]);

  const categoryOptions = [{ id: 'all', name: 'All' }, ...categories];
  const popularDishes = products.filter((item) => item.isPopular);
  const filteredItems = products.filter((item) => {
    const matchesCategory = activeCategory === 'all' || item.category === activeCategory;
    const matchesSearch = item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          item.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  if (isLoading || error) {
    return (
      <div id="menu" className="menu-wrapper-section">
        <div className="container">
          <div className="menu-empty-state" role={error ? 'alert' : 'status'}>
            <h3>{error ? 'Unable to load menu' : 'Loading menu...'}</h3>
            <p>
              {error
                ? error
                : 'Please wait while we load the latest dishes.'}
            </p>
            {error && (
              <button
                className="btn btn-primary"
                onClick={() => setRetryCount((count) => count + 1)}
              >
                Try Again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div id="menu" className="menu-wrapper-section">
      {/* SECTION 1: CUSTOMER FAVOURITES */}
      <section className="popular-section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">
              <Sparkles size={14} style={{ display: 'inline', marginRight: 4 }} /> Most Loved
            </span>
            <h2 className="section-title">Customer Favourites</h2>
            <p className="section-subtitle">
              Hand-picked Kerala classics cooked fresh daily to delight your tastebuds.
            </p>
          </div>

          <div className="menu-grid">
            {popularDishes.slice(0, 8).map((dish, index) => (
              <FoodCard key={dish.id} item={dish} revealIndex={index} />
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 2: FULL EXPLORE MENU */}
      <section className="full-menu-section">
        <div className="container">
          <div className="section-header">
            <span className="section-badge">Full Menu</span>
            <h2 className="section-title">Explore Our Malabar Kitchen</h2>
            <p className="section-subtitle">
              Select your favourite dishes from our traditional homemade menu.
            </p>

            {/* Search Box */}
            <div className="menu-search-box">
              <Search size={18} className="search-icon" />
              <input 
                type="text"
                placeholder="Search porotta, biryani, chicken fry..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="menu-search-input"
              />
              {searchQuery && (
                <button className="clear-search-btn" onClick={() => setSearchQuery('')}>
                  Clear
                </button>
              )}
            </div>
          </div>

          {/* Category Tabs */}
          <CategoryFilter 
            categories={categoryOptions}
            activeCategory={activeCategory}
            onSelectCategory={setActiveCategory}
          />

          {/* Menu Items Grid */}
          {products.length === 0 ? (
            <div className="menu-empty-state" role="status">
              <h3>No products available</h3>
              <p>There are no dishes available at the moment. Please check back soon.</p>
            </div>
          ) : filteredItems.length > 0 ? (
            <div className="menu-grid" key={`${activeCategory}-${searchQuery}`}>
              {filteredItems.map((item, index) => (
                <FoodCard key={item.id} item={item} revealIndex={index} />
              ))}
            </div>
          ) : (
            <div className="menu-empty-state">
              <h3>No dishes found</h3>
              <p>We couldn't find any dishes matching "{searchQuery}". Try selecting another category or clear search.</p>
              <button className="btn btn-primary" onClick={() => { setActiveCategory('all'); setSearchQuery(''); }}>
                Reset Filters
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};

export default Menu;
