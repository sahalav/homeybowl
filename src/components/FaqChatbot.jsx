import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  HelpCircle,
  MessageSquare,
  PhoneCall,
  Send,
  X,
} from 'lucide-react';
import { useWebsiteSettings } from '../context/WebsiteSettingsContext';
import { fetchCatalogProducts } from '../services/catalogApi';
import {
  FAQ_QUESTIONS,
  extractFoodQuery,
  getFallbackResponse,
  getFaqAnswer,
  resolveChatbotQuery,
} from '../data/faqData';
import './FaqChatbot.css';

const FaqChatbot = () => {
  const { settings } = useWebsiteSettings();
  const [isOpen, setIsOpen] = useState(false);
  const [selectedQuestion, setSelectedQuestion] = useState(null);
  const [customAnswer, setCustomAnswer] = useState('');
  const [customQuery, setCustomQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [showFallback, setShowFallback] = useState(false);
  const [isCheckingMenu, setIsCheckingMenu] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleBack = () => {
    setSelectedQuestion(null);
    setCustomAnswer('');
    setShowFallback(false);
    setSubmittedQuery('');
  };

  const handleSelectQuestion = (item, typedQuery = '', directAnswer = '') => {
    setSelectedQuestion(item);
    setCustomAnswer(directAnswer);
    setShowFallback(false);
    setSubmittedQuery(typedQuery);
  };

  const handleOpenFallback = (queryText = '') => {
    setSelectedQuestion(null);
    setCustomAnswer('');
    setSubmittedQuery(queryText);
    setShowFallback(true);
  };

  const handleAskSubmit = async (event) => {
    event.preventDefault();
    const trimmed = customQuery.trim();
    if (!trimmed || isCheckingMenu) return;

    setCustomQuery('');
    const faqResolution = resolveChatbotQuery(trimmed, settings);
    if (faqResolution && !faqResolution.isFoodLookup && !faqResolution.isFallback) {
      handleSelectQuestion(faqResolution.question, faqResolution.userText, faqResolution.answer);
      return;
    }

    const foodQuery = extractFoodQuery(trimmed);

    if (foodQuery) {
      setIsCheckingMenu(true);
      let products = null;
      let catalogError = false;
      try {
        products = await fetchCatalogProducts();
      } catch {
        catalogError = true;
      } finally {
        setIsCheckingMenu(false);
      }

      const resolved = resolveChatbotQuery(trimmed, settings, {
        products,
        catalogError,
      });
      if (resolved) {
        handleSelectQuestion(resolved.question, resolved.userText, resolved.answer);
      }
      return;
    }

    const resolved = resolveChatbotQuery(trimmed, settings);
    if (!resolved) return;
    if (resolved.isFallback) {
      handleOpenFallback(resolved.userText);
    } else {
      handleSelectQuestion(resolved.question, resolved.userText, resolved.answer);
    }
  };

  const handleNavigate = () => {
    setIsOpen(false);
  };

  const fallback = getFallbackResponse(settings);
  const activeAnswer = customAnswer || (
    selectedQuestion ? getFaqAnswer(selectedQuestion.id, settings) : null
  );
  const isDetailView = Boolean(selectedQuestion || showFallback);

  return (
    <div className="faq-chatbot-root">
      {isOpen && (
        <section
          className="faq-chatbot-panel"
          aria-label="Homey Bowl FAQ Assistant"
          role="dialog"
        >
          <header className="faq-chatbot-header">
            <div className="faq-chatbot-header-left">
              {isDetailView && (
                <button
                  type="button"
                  className="faq-chatbot-icon-btn"
                  onClick={handleBack}
                  aria-label="Back to all questions"
                  title="Back"
                >
                  <ArrowLeft size={18} />
                </button>
              )}
              <div>
                <span className="faq-chatbot-eyebrow">
                  {settings.business_name} · FAQ
                </span>
                <h3>Quick Help Assistant</h3>
              </div>
            </div>

            <button
              type="button"
              className="faq-chatbot-icon-btn"
              onClick={() => setIsOpen(false)}
              aria-label="Close FAQ assistant"
              title="Close"
            >
              <X size={18} />
            </button>
          </header>

          <div className="faq-chatbot-body">
            {!isDetailView && (
              <>
                <div className="faq-bubble bot">
                  Hi! Welcome to {settings.business_name}. Pick a question below
                  for an instant answer.
                </div>

                <div className="faq-question-list" role="list">
                  {FAQ_QUESTIONS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className="faq-question-btn"
                      onClick={() => handleSelectQuestion(item)}
                    >
                      <span>{item.question}</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="faq-other-btn"
                  onClick={() => handleOpenFallback()}
                >
                  <HelpCircle size={16} aria-hidden="true" />
                  <span>Have another question? Talk to our team</span>
                </button>
              </>
            )}

            {selectedQuestion && activeAnswer && (
              <div className="faq-conversation">
                <div className="faq-bubble user">
                  {submittedQuery || selectedQuestion.question}
                </div>
                <div className="faq-bubble bot">
                  {activeAnswer}
                </div>

                <div className="faq-answer-actions">
                  {selectedQuestion.actionHref && (
                    <a
                      href={selectedQuestion.actionHref}
                      className="btn btn-primary btn-sm faq-action-link"
                      onClick={handleNavigate}
                    >
                      {selectedQuestion.actionLabel}
                    </a>
                  )}
                  <button
                    type="button"
                    className="faq-secondary-btn"
                    onClick={handleBack}
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    Back to questions
                  </button>
                </div>
              </div>
            )}

            {showFallback && (
              <div className="faq-conversation">
                {submittedQuery && (
                  <div className="faq-bubble user">
                    {submittedQuery}
                  </div>
                )}
                <div className="faq-bubble bot">
                  <strong>{fallback.title}</strong>
                  <p>{fallback.message}</p>
                </div>

                <div className="faq-answer-actions">
                  <a
                    href={fallback.actionHref}
                    className="btn btn-primary btn-sm faq-action-link"
                    onClick={handleNavigate}
                  >
                    <PhoneCall size={14} aria-hidden="true" />
                    {fallback.actionLabel}
                  </a>
                  <button
                    type="button"
                    className="faq-secondary-btn"
                    onClick={handleBack}
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    Back to questions
                  </button>
                </div>
              </div>
            )}
          </div>

          <form className="faq-chatbot-input-bar" onSubmit={handleAskSubmit}>
            <input
              type="text"
              value={customQuery}
              onChange={(event) => setCustomQuery(event.target.value)}
              placeholder={
                isCheckingMenu
                  ? 'Checking live menu…'
                  : 'Ask a question (e.g. Is biriyani available?)…'
              }
              aria-label="Ask a question"
              maxLength={160}
              disabled={isCheckingMenu}
            />
            <button
              type="submit"
              className="faq-send-btn"
              aria-label="Send question"
              disabled={!customQuery.trim() || isCheckingMenu}
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}

      <button
        type="button"
        className={`faq-chatbot-trigger ${isOpen ? 'open' : ''}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-label={isOpen ? 'Close FAQ assistant' : 'Open FAQ assistant'}
      >
        {isOpen ? <X size={20} /> : <MessageSquare size={20} />}
        <span>Help &amp; FAQ</span>
      </button>
    </div>
  );
};

export default FaqChatbot;
