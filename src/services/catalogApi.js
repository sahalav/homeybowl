import { API_BASE_URL } from './api';

const requestJson = async (url, signal) => {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Catalog request failed (${response.status}).`);
  }
  return response.json();
};

const fetchAllResults = async (path, signal) => {
  let url = `${API_BASE_URL}${path}?page_size=100`;
  const results = [];

  while (url) {
    const data = await requestJson(url, signal);
    if (Array.isArray(data)) {
      results.push(...data);
      break;
    }
    if (!data || !Array.isArray(data.results)) {
      throw new Error('The catalog API returned an unexpected response.');
    }

    results.push(...data.results);
    if (data.next !== null && typeof data.next !== 'string') {
      throw new Error('The catalog API returned an invalid pagination link.');
    }
    url = data.next;
  }

  return results;
};

export const fetchCatalogProducts = async (signal) => {
  const products = await fetchAllResults('/api/v1/catalog/products/', signal);

  return products.map((product) => {
    const price = Number(product.price);
    const rating = Number(product.rating ?? 0);

    if (
      !product.slug ||
      typeof product.name !== 'string' ||
      typeof product.category !== 'string' ||
      !Number.isFinite(price) ||
      price <= 0 ||
      !Number.isFinite(rating)
    ) {
      throw new Error('The catalog API returned an invalid product.');
    }

    return {
      id: product.slug,
      name: product.name,
      category: product.category,
      price,
      description: product.description || '',
      image: product.image_url || product.image || '',
      imageCredit: product.image_credit || '',
      isVeg: product.is_veg === true,
      isPopular: product.is_popular === true,
      rating,
    };
  });
};

export const fetchCatalogCategories = async (signal) => {
  const categories = await fetchAllResults('/api/v1/catalog/categories/', signal);

  return categories.map((category) => {
    if (
      typeof category.slug !== 'string' ||
      typeof category.name !== 'string'
    ) {
      throw new Error('The catalog API returned an invalid category.');
    }

    return { id: category.slug, name: category.name };
  });
};
