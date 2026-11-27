import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  fetchWebsiteSettings,
  saveWebsiteSettings,
} from '../services/websiteSettingsApi';

const DEFAULT_WEBSITE_SETTINGS = {
  business_name: 'Homey Bowl',
  tagline: 'Authentic Malabar Flavours, Made with Love',
  address: 'Bengaluru, Karnataka – 560048, India.',
  phone: '+91 7510165163',
  whatsapp_number: '917510165163',
  email: 'orders@homeybowl.com',
  opening_hours: 'Monday – Sunday: 11:00 AM – 11:00 PM',
  delivery_timings: '',
  estimated_delivery_time: '',
  minimum_order_amount: '',
  delivery_policy: '',
  cancellation_policy: '',
  logo: null,
  instagram_url: '',
  facebook_url: '',
  updated_at: null,
};

const WebsiteSettingsContext = createContext(null);

export const WebsiteSettingsProvider = ({ children }) => {
  const [settings, setSettings] = useState(DEFAULT_WEBSITE_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const defaultFavicon = useRef(undefined);

  useEffect(() => {
    document.title = `${settings.business_name} | ${settings.tagline}`;
    const description = document.querySelector('meta[name="description"]');
    if (description) description.setAttribute('content', settings.tagline);
    const favicon = document.querySelector('link[rel="icon"]');
    if (favicon) {
      if (defaultFavicon.current === undefined) {
        defaultFavicon.current = favicon.getAttribute('href');
      }
      if (settings.logo) {
        favicon.setAttribute('href', settings.logo);
      } else if (defaultFavicon.current) {
        favicon.setAttribute('href', defaultFavicon.current);
      } else {
        favicon.removeAttribute('href');
      }
    }
  }, [settings.business_name, settings.tagline, settings.logo]);

  useEffect(() => {
    const controller = new AbortController();
    fetchWebsiteSettings({ signal: controller.signal })
      .then((result) => {
        setSettings(result);
        setError('');
      })
      .catch((loadError) => {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Website settings could not be loaded.',
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, []);

  const updateSettings = useCallback(async (access, fields) => {
    const result = await saveWebsiteSettings({ access, fields });
    setSettings(result);
    setError('');
    return result;
  }, []);

  const value = useMemo(
    () => ({ settings, isLoading, error, updateSettings }),
    [settings, isLoading, error, updateSettings],
  );

  return (
    <WebsiteSettingsContext.Provider value={value}>
      {children}
    </WebsiteSettingsContext.Provider>
  );
};

export const useWebsiteSettings = () => {
  const value = useContext(WebsiteSettingsContext);
  if (!value) {
    throw new Error(
      'useWebsiteSettings must be used within WebsiteSettingsProvider.',
    );
  }
  return value;
};
