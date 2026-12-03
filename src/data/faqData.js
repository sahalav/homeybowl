export const FAQ_QUESTIONS = [
  {
    id: 'food-items',
    question: 'What food items are available?',
    keywords: [
      'chicken biryani',
      'chicken biriyani',
      'beef biryani',
      'beef biriyani',
      'biryani',
      'biriyani',
      'food',
      'menu',
      'item',
      'items',
      'dish',
      'dishes',
      'eat',
      'porotta',
      'appam',
      'idiyappam',
      'chapathi',
      'chicken',
      'beef',
      'fish',
      'curry',
      'ghee rice',
      'sadya',
      'snacks',
      'samosa',
      'cutlet',
      'pazham pori',
      'juice',
      'juices',
      'drinks',
      'malabar',
    ],
    actionLabel: 'Browse Full Menu',
    actionHref: '#menu',
  },
  {
    id: 'prices',
    question: 'What are the prices?',
    keywords: ['price', 'prices', 'cost', 'rate', 'rates', 'pricing', 'rupee', 'rupees', 'how much'],
    actionLabel: 'View Menu Prices',
    actionHref: '#menu',
  },
  {
    id: 'home-delivery',
    question: 'Do you provide home delivery?',
    keywords: ['home delivery', 'delivery', 'deliver', 'delivery time', 'delivery fee', 'takeaway', 'pickup', 'pin code', 'pincode'],
    actionLabel: 'Delivery Details',
    actionHref: '#contact',
  },
  {
    id: 'place-order',
    question: 'How can I place an order?',
    keywords: ['place an order', 'place order', 'order', 'checkout', 'cart', 'buy'],
    actionLabel: 'Start Ordering',
    actionHref: '#menu',
  },
  {
    id: 'track-order',
    question: 'How can I track my order?',
    keywords: ['track', 'tracking', 'order status', 'my order', 'my orders'],
    actionLabel: 'Go to My Orders',
    actionHref: '#my-orders',
  },
  {
    id: 'contact',
    question: 'How can I contact you?',
    keywords: ['contact', 'call', 'phone', 'whatsapp', 'number', 'support', 'reach you'],
    actionLabel: 'Go to Contact Section',
    actionHref: '#contact',
  },
];

export const getFaqAnswer = (questionId, settings = {}) => {
  const businessName = settings.business_name || 'Homey Bowl';
  const phone = settings.phone || '+91 7510165163';
  const openingHours = settings.opening_hours || 'Monday – Sunday: 11:00 AM – 11:00 PM';
  const deliveryTimings = settings.delivery_timings;
  const estimatedTime = settings.estimated_delivery_time;
  const minOrder = settings.minimum_order_amount !== null
    && settings.minimum_order_amount !== undefined
    && settings.minimum_order_amount !== ''
    ? `₹${Number(settings.minimum_order_amount).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`
    : null;

  switch (questionId) {
    case 'food-items':
      return (
        `${businessName} serves authentic homemade Malabar delicacies across 6 categories: `
        + 'Porotta & Breads (Kerala Porotta, Appam, Idiyappam), Chicken & Meat curries/fries, '
        + 'Rice & Biryani (Chicken Biryani, Beef Biryani, Ghee Rice), Malabar Specials (Sadya Meals, Fish Curry), '
        + 'Snacks, and Fresh Juices & Drinks.'
      );
    case 'prices':
      return (
        'Our dishes are freshly prepared and affordably priced — breads and snacks start from ₹15, '
        + 'and full meals, curries, and biryanis are clearly priced on each menu card. '
        + 'Check the Menu section for live prices and any active coupon offers.'
      );
    case 'home-delivery': {
      const details = [
        `Yes! ${businessName} provides both home delivery to supported PIN codes and takeaway/pickup.`,
      ];
      if (deliveryTimings) details.push(`Delivery timings: ${deliveryTimings}.`);
      if (estimatedTime) details.push(`Estimated delivery time: ${estimatedTime}.`);
      if (minOrder) details.push(`Minimum order for delivery: ${minOrder}.`);
      details.push('You can select your delivery area at checkout to see the exact delivery fee.');
      return details.join(' ');
    }
    case 'place-order':
      return (
        'Browse the Menu section, add your favourite dishes to the Cart, open the Cart drawer, '
        + 'choose Delivery or Takeaway, apply a coupon if you have one, and submit your order. '
        + 'You can also call or message us via WhatsApp from the Contact section.'
      );
    case 'track-order':
      return (
        'Scroll to the "My Orders" section and enter your Order Number (e.g. HB-...) '
        + 'to check live order status from New to Delivered.'
      );
    case 'contact':
      return (
        `You can reach ${businessName} directly by phone at ${phone} (${openingHours}). `
        + 'Use the floating "Contact" button at the bottom-right corner to Call Now or Request a Call Back.'
      );
    default:
      return null;
  }
};

export const getFallbackResponse = (settings = {}) => {
  const phone = settings.phone || '+91 7510165163';
  return {
    title: 'Need personal assistance?',
    message:
      `I can only answer our common FAQ topics right now. For anything else, please use the floating "Contact" button below to Call Now (${phone}) or Request a Call Back from our team.`,
    actionLabel: 'Open Contact Section',
    actionHref: '#contact',
  };
};

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const containsKeyword = (text, keyword) => {
  const pattern = new RegExp(`\\b${escapeRegExp(keyword)}\\b`, 'i');
  return pattern.test(text);
};

export const matchFaqByInput = (rawInput) => {
  const normalized = String(rawInput ?? '').trim().toLowerCase();
  if (!normalized) return null;

  let bestMatch = null;
  let bestScore = 0;

  for (const item of FAQ_QUESTIONS) {
    if (item.question.toLowerCase() === normalized) {
      return item;
    }
    const score = item.keywords.reduce(
      (total, keyword) => (containsKeyword(normalized, keyword) ? total + 1 : total),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      bestMatch = item;
    }
  }

  return bestScore > 0 ? bestMatch : null;
};


const NON_SPECIFIC_FOOD_QUERIES = new Set([
  'what food items are available',
  'what food is available',
  'what dishes are available',
  'what is on the menu',
  'show me the menu',
  'menu',
]);

const FOOD_SYNONYMS = {
  biriyani: 'biryani',
  biriyanis: 'biryani',
  biryanis: 'biryani',
  parotta: 'porotta',
  paratha: 'porotta',
  chapati: 'chapathi',
  chappathi: 'chapathi',
  chappati: 'chapathi',
  idiappam: 'idiyappam',
  unnakai: 'unnakaya',
  pazhampori: 'pazham pori',
  samosas: 'samosa',
  cutlets: 'cutlet',
  porottas: 'porotta',
  parottas: 'porotta',
  appams: 'appam',
  chapathis: 'chapathi',
  juices: 'juice',
  drinks: 'drink',
  meals: 'meal',
  curries: 'curry',
  snacks: 'snack',
  coolers: 'cooler',
};

const FOOD_QUERY_FILLER_WORDS = new Set([
  'a', 'an', 'any', 'are', 'available', 'availability', 'can', 'currently',
  'cost', 'costs', 'do', 'does', 'for', 'got', 'have', 'here', 'how', 'i',
  'in', 'is', 'it', 'kind', 'kinds', 'many', 'me', 'much', 'now', 'of', 'on',
  'or', 'please', 'price', 'prices', 'pricing', 'product', 'products', 'rate',
  'rates', 'right', 'rupee', 'rupees', 'serve', 'show', 'some', 'stock', 'tell',
  'the', 'there', 'these', 'this', 'those', 'today', 'type', 'types', 'what',
  'which', 'you',
]);

const KNOWN_FOOD_TERMS = new Set([
  'biryani', 'biriyani', 'porotta', 'parotta', 'paratha', 'chapathi', 'chapati',
  'appam', 'idiyappam', 'chicken', 'beef', 'mutton', 'fish', 'meen', 'prawn',
  'egg', 'veg', 'curry', 'fry', 'roast', '65', 'ghee', 'rice', 'sadya',
  'meals', 'meal', 'unnakaya', 'unnakai', 'pazham', 'pori', 'cutlet', 'samosa',
  'snack', 'snacks', 'juice', 'juices', 'mango', 'watermelon', 'pineapple',
  'shake', 'drink', 'drinks', 'roll', 'pizza', 'burger', 'pasta', 'noodles',
  'shawarma', 'mandi', 'korma', 'masala', 'dosa', 'idli', 'puttu', 'kadala',
]);

const isMenuAvailabilityQuestion = (rawInput) => (
  /^(?:is|are|do you have|do you serve|do you sell|do you make|have you got|got|can i get|can i order|what|which|how many)\b/i
    .test(String(rawInput ?? '').trim())
);

const isMenuPriceQuestion = (rawInput) => (
  /^(?:what(?:\s+is|['’]s)?\s+(?:the\s+)?price(?:\s+of)?|price\s+of|how\s+much|cost\s+of|rate\s+of)\b/i
    .test(String(rawInput ?? '').trim())
);

const normalizeFoodText = (value) => String(value ?? '')
  .toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ')
  .split(/\s+/)
  .filter(Boolean)
  .map((token) => FOOD_SYNONYMS[token] || token)
  .join(' ');

const formatCurrency = (price) => `₹${Number(price).toLocaleString('en-IN', {
  minimumFractionDigits: Number.isInteger(Number(price)) ? 0 : 2,
  maximumFractionDigits: 2,
})}`;

export const extractFoodQuery = (rawInput) => {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (NON_SPECIFIC_FOOD_QUERIES.has(lower)) {
    return null;
  }

  const candidate = lower
    .split(/\s+/)
    .filter((token) => !FOOD_QUERY_FILLER_WORDS.has(token))
    .map((token) => FOOD_SYNONYMS[token] || token)
    .join(' ')
    .trim();

  if (!candidate) return null;

  const candidateTokens = normalizeFoodText(candidate).split(/\s+/).filter(Boolean);
  const hasKnownFoodTerm = candidateTokens.some(
    (token) => KNOWN_FOOD_TERMS.has(token),
  );
  const asksAboutAvailability =
    isMenuAvailabilityQuestion(trimmed) || isMenuPriceQuestion(trimmed);
  if (!hasKnownFoodTerm && !asksAboutAvailability) {
    return null;
  }

  return candidate;
};

export const findMatchingMenuItems = (foodQuery, products = []) => {
  const normalizedQuery = normalizeFoodText(foodQuery);
  if (!normalizedQuery || !Array.isArray(products) || !products.length) {
    return [];
  }

  const queryTokens = normalizedQuery.split(' ').filter(Boolean);
  const exactMatches = [];
  const partialMatches = [];
  const categoryMatches = [];

  for (const product of products) {
    if (!product || typeof product.name !== 'string') continue;
    const normalizedName = normalizeFoodText(product.name);
    const normalizedCategory = normalizeFoodText(product.category);
    if (!normalizedName) continue;

    if (normalizedName === normalizedQuery) {
      exactMatches.push(product);
      continue;
    }

    const nameTokens = normalizedName.split(' ').filter(Boolean);
    const categoryTokens = normalizedCategory.split(' ').filter(Boolean);
    const allTokensPresent = queryTokens.every(
      (qToken) => nameTokens.includes(qToken) || normalizedName.includes(qToken),
    );
    if (allTokensPresent) {
      partialMatches.push(product);
    }

    const allCategoryTokensPresent = queryTokens.every(
      (qToken) => categoryTokens.includes(qToken),
    );
    if (allCategoryTokensPresent) {
      categoryMatches.push(product);
    }
  }

  const nameMatches = exactMatches.length ? exactMatches : partialMatches;
  if (!nameMatches.length) return categoryMatches;

  return [...new Map(
    [...nameMatches, ...categoryMatches].map((product) => [product.id || product.name, product]),
  ).values()];
};

export const buildFoodAvailabilityAnswer = ({
  foodQuery,
  products,
  catalogError,
}) => {
  if (catalogError || !Array.isArray(products)) {
    return {
      isAvailable: null,
      matchedItems: [],
      message:
        `I couldn't verify live menu availability for "${foodQuery}" right now. `
        + 'Please check the Menu section or use the Contact button below to confirm with our team.',
    };
  }

  const matches = findMatchingMenuItems(foodQuery, products);
  if (!matches.length) {
    return {
      isAvailable: false,
      matchedItems: [],
      message:
        `I couldn't find "${foodQuery}" among our currently available menu items, `
        + 'so it is not currently available to order. Please check the Menu section or contact our team.',
    };
  }

  if (matches.length === 1) {
    const item = matches[0];
    return {
      isAvailable: true,
      matchedItems: matches,
      message: `Yes, ${item.name} is currently available on our menu at ${formatCurrency(item.price)}.`,
    };
  }

  const preview = matches
    .slice(0, 5)
    .map((item) => `${item.name} (${formatCurrency(item.price)})`)
    .join(', ');
  const extraCount = matches.length > 5 ? ` and ${matches.length - 5} more` : '';

  return {
    isAvailable: true,
    matchedItems: matches,
    message: `Yes, we currently have ${preview}${extraCount} available on our menu.`,
  };
};

export const resolveChatbotQuery = (
  rawInput,
  settings = {},
  { products = null, catalogError = false } = {},
) => {
  const userText = String(rawInput ?? '').trim();
  if (!userText) return null;

  const foodQuery = extractFoodQuery(userText);
  if (foodQuery) {
    const knownFoodTerm = foodQuery
      .split(/\s+/)
      .some((token) => KNOWN_FOOD_TERMS.has(token));
    const matchedItems = findMatchingMenuItems(foodQuery, products || []);
    const matchedFaq = matchFaqByInput(userText);
    const isNonFoodFaq = matchedFaq
      && matchedFaq.id !== 'food-items'
      && !(matchedFaq.id === 'prices' && isMenuPriceQuestion(userText));
    const shouldReportUnavailable =
      !isNonFoodFaq
      && (knownFoodTerm
        || matchedItems.length
        || isMenuPriceQuestion(userText)
        || ((Array.isArray(products) || catalogError)
          && isMenuAvailabilityQuestion(userText)));
    if (shouldReportUnavailable) {
      const availability = buildFoodAvailabilityAnswer({
        foodQuery,
        products,
        catalogError,
      });
      return {
        userText,
        isFallback: false,
        isFoodLookup: true,
        foodQuery,
        matchedItems: availability.matchedItems,
        question: {
          id: 'food-lookup',
          question: userText,
          actionLabel: availability.isAvailable ? 'Order from Menu' : 'Browse Menu',
          actionHref: '#menu',
        },
        answer: availability.message,
        fallback: null,
      };
    }
  }

  const matched = matchFaqByInput(userText);
  if (matched) {
    return {
      userText,
      isFallback: false,
      isFoodLookup: false,
      question: matched,
      answer: getFaqAnswer(matched.id, settings),
      fallback: null,
    };
  }

  return {
    userText,
    isFallback: true,
    isFoodLookup: false,
    question: null,
    answer: null,
    fallback: getFallbackResponse(settings),
  };
};
