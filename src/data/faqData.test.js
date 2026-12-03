import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MENU_ITEMS } from './menuData.js';
import {
  FAQ_QUESTIONS,
  getFallbackResponse,
  getFaqAnswer,
  matchFaqByInput,
  resolveChatbotQuery,
} from './faqData.js';

test('FAQ_QUESTIONS includes all 6 required predefined questions', () => {
  const expectedQuestions = [
    'What food items are available?',
    'What are the prices?',
    'Do you provide home delivery?',
    'How can I place an order?',
    'How can I track my order?',
    'How can I contact you?',
  ];

  assert.equal(FAQ_QUESTIONS.length, 6);
  assert.deepEqual(
    FAQ_QUESTIONS.map((item) => item.question),
    expectedQuestions,
  );
});

test('getFaqAnswer returns predefined answers and incorporates website settings', () => {
  const settings = {
    business_name: 'Homey Bowl Test',
    phone: '+91 99999 88888',
    opening_hours: '10 AM – 10 PM',
    delivery_timings: '11 AM – 9:30 PM',
    estimated_delivery_time: '35 mins',
    minimum_order_amount: '150.00',
  };

  for (const item of FAQ_QUESTIONS) {
    const answer = getFaqAnswer(item.id, settings);
    assert.equal(typeof answer, 'string');
    assert.ok(answer.length > 20);
  }

  const deliveryAnswer = getFaqAnswer('home-delivery', settings);
  assert.match(deliveryAnswer, /11 AM – 9:30 PM/);
  assert.match(deliveryAnswer, /35 mins/);
  assert.match(deliveryAnswer, /150\.00/);

  const contactAnswer = getFaqAnswer('contact', settings);
  assert.match(contactAnswer, /\+91 99999 88888/);
});

test('matchFaqByInput matches known keywords and returns null for unknown queries', () => {
  assert.equal(matchFaqByInput('Do you have biryani or porotta?')?.id, 'food-items');
  assert.equal(matchFaqByInput('How can I track my order?')?.id, 'track-order');
  assert.equal(matchFaqByInput('Do you offer vegan gluten-free catering at midnight?'), null);
  assert.equal(matchFaqByInput('   '), null);
});

test('getFallbackResponse directs customers to the existing Contact/Call feature', () => {
  const fallback = getFallbackResponse({ phone: '+91 98765 43210' });
  assert.match(fallback.message, /Contact/i);
  assert.match(fallback.message, /Call Now/i);
  assert.match(fallback.message, /\+91 98765 43210/);
  assert.equal(fallback.actionHref, '#contact');
});


test('keyword matching supports biriyani, biryani, chicken biryani and other menu items', () => {
  for (const query of [
    'Is biriyani available?',
    'Do you have biryani?',
    'chicken biryani',
    'chicken biriyani',
    'Do you serve Kerala porotta and appam?',
  ]) {
    const matched = matchFaqByInput(query);
    assert.equal(matched?.id, 'food-items', `Expected "${query}" to match food-items`);
  }
});

test('resolveChatbotQuery preserves exact typed text and does not reuse previous FAQ', () => {
  const settings = { business_name: 'Homey Bowl', phone: '+91 98765 43210' };

  const biriyaniResult = resolveChatbotQuery('  Is biriyani available?  ', settings);
  assert.equal(biriyaniResult.userText, 'Is biriyani available?');
  assert.equal(biriyaniResult.isFallback, false);
  assert.equal(biriyaniResult.isFoodLookup, true);
  assert.equal(biriyaniResult.question.id, 'food-lookup');
  assert.match(biriyaniResult.answer, /couldn't verify live menu availability/i);
  assert.doesNotMatch(biriyaniResult.answer, /Chicken Biryani/);

  // Unrelated question containing "available" must trigger fallback, not food-items
  const unrelatedResult = resolveChatbotQuery('Are party tables available?', settings);
  assert.equal(unrelatedResult.userText, 'Are party tables available?');
  assert.equal(unrelatedResult.isFallback, true);
  assert.equal(unrelatedResult.question, null);
  assert.equal(unrelatedResult.answer, null);
  assert.match(unrelatedResult.fallback.message, /Contact/i);
});


const menuItems = MENU_ITEMS;

test('specific food availability questions check live menu data and show exact name and price', () => {
  const settings = { business_name: 'Homey Bowl', phone: '+91 98765 43210' };

  for (const query of ['Is biriyani available?', 'Is biryani available?']) {
    const biriyani = resolveChatbotQuery(query, settings, { products: menuItems });
    assert.equal(biriyani.isFoodLookup, true);
    assert.match(biriyani.answer, /Malabar Chicken Biryani \(₹240\)/);
    assert.match(biriyani.answer, /Malabar Beef Biryani \(₹260\)/);
    assert.doesNotMatch(biriyani.answer, /6 categories/);
  }

  const porotta = resolveChatbotQuery('Is porotta available?', settings, {
    products: menuItems,
  });
  assert.equal(porotta.isFoodLookup, true);
  assert.match(porotta.answer, /Kerala Porotta/);
  assert.match(porotta.answer, /₹15/);

  for (const query of [
    'Is chicken curry available?',
    'Do you have chicken curry?',
    'Do you have chicken curries?',
  ]) {
    const chickenCurry = resolveChatbotQuery(query, settings, { products: menuItems });
    assert.equal(chickenCurry.isFoodLookup, true, query);
    assert.match(chickenCurry.answer, /Kerala Chicken Curry \(₹180\)/);
    assert.match(chickenCurry.answer, /Special Malabar Chicken Curry \(₹210\)/);
    assert.doesNotMatch(chickenCurry.answer, /Chicken Fry|Chicken Roast/);
  }

  for (const query of [
    'What type of juice are available?',
    'What types of juice are available?',
    'What kinds of juices are available?',
    'What juices do you have?',
  ]) {
    const juices = resolveChatbotQuery(query, settings, { products: menuItems });
    assert.equal(juices.isFoodLookup, true, query);
    assert.match(juices.answer, /Fresh Lime Cooler \(₹40\)/);
    assert.match(juices.answer, /Watermelon Juice \(₹60\)/);
    assert.match(juices.answer, /Pineapple Juice \(₹65\)/);
    assert.doesNotMatch(juices.answer, /Chicken|Biryani|Porotta/);
  }

  const limeCooler = resolveChatbotQuery('Do you have fresh lime cooler?', settings, {
    products: menuItems,
  });
  assert.equal(limeCooler.isFoodLookup, true);
  assert.match(limeCooler.answer, /Fresh Lime Cooler is currently available .*₹40/);
});

test('individual price questions strip price wording and match real menu products', () => {
  const settings = { business_name: 'Homey Bowl', phone: '+91 98765 43210' };
  const priceQuestions = [
    ['What is the price of watermelon juice?', 'Watermelon Juice', '₹60'],
    ['Price of watermelon juice?', 'Watermelon Juice', '₹60'],
    ['How much does watermelon juice cost?', 'Watermelon Juice', '₹60'],
    ['How much for chicken biriyani?', 'Malabar Chicken Biryani', '₹240'],
    ['What is the price of fresh lime cooler?', 'Fresh Lime Cooler', '₹40'],
    ['Price of fresh lime cooler?', 'Fresh Lime Cooler', '₹40'],
  ];

  for (const [query, productName, price] of priceQuestions) {
    const result = resolveChatbotQuery(query, settings, { products: menuItems });
    assert.equal(result.isFoodLookup, true, query);
    assert.deepEqual(result.matchedItems.map((item) => item.name), [productName], query);
    assert.equal(
      result.answer,
      `Yes, ${productName} is currently available on our menu at ${price}.`,
      query,
    );
  }

  const unverified = resolveChatbotQuery(
    'What is the price of fresh lime cooler?',
    settings,
  );
  assert.equal(unverified.isFoodLookup, true);
  assert.match(unverified.answer, /couldn't verify live menu availability/i);
});

test('unavailable food items and unverified catalog errors never claim availability', () => {
  const settings = { business_name: 'Homey Bowl', phone: '+91 98765 43210' };

  const notOnMenu = resolveChatbotQuery('Do you have pizza?', settings, {
    products: menuItems,
  });
  assert.equal(notOnMenu.isFoodLookup, true);
  assert.match(notOnMenu.answer, /couldn't find "pizza".*not currently available/i);
  assert.doesNotMatch(notOnMenu.answer, /Yes,/);

  const unknownProduct = resolveChatbotQuery('Do you have iced coffee?', settings, {
    products: menuItems,
  });
  assert.equal(unknownProduct.isFoodLookup, true);
  assert.match(unknownProduct.answer, /couldn't find "iced coffee".*not currently available/i);
  assert.doesNotMatch(unknownProduct.answer, /Yes,/);

  const apiDown = resolveChatbotQuery('Is porotta available?', settings, {
    products: null,
    catalogError: true,
  });
  assert.equal(apiDown.isFoodLookup, true);
  assert.match(apiDown.answer, /couldn't verify live menu availability/i);
  assert.doesNotMatch(apiDown.answer, /Yes,/);
});
