/**
 * Custom hooks for API key management
 */

import { useState, useEffect, useCallback } from 'react';
import secureStorage from '../services/secureStorage';
import translationService from '../services/translationService';

export const useApiKeys = () => {
  const [apiKeys, setApiKeys] = useState([]);
  const [currentService, setCurrentService] = useState('gemini');
  const [isLoading, setIsLoading] = useState(false);

  // Load stored API keys
  const loadApiKeys = useCallback(() => {
    try {
      const keys = secureStorage.getAllApiKeys();
      setApiKeys(keys);
    } catch (error) {
      console.error('Failed to load API keys:', error);
    }
  }, []);

  // Save new API key
  const saveApiKey = useCallback(async (service, key, name) => {
    setIsLoading(true);
    try {
      const result = secureStorage.saveApiKey(service, key, name);
      if (result.success) {
        loadApiKeys();
        return { success: true, message: result.message };
      } else {
        return { success: false, error: result.error };
      }
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      setIsLoading(false);
    }
  }, [loadApiKeys]);

  // Test API key connection
  const testApiKey = useCallback(async (apiKey, service) => {
    setIsLoading(true);
    try {
      const result = await translationService.testApiKey(apiKey, service);
      return result;
    } catch (error) {
      return { success: false, error: error.message };
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Delete API key
  const deleteApiKey = useCallback((keyId) => {
    try {
      const result = secureStorage.removeApiKey(keyId);
      if (result.success) {
        loadApiKeys();
        return { success: true };
      } else {
        return { success: false, error: result.error };
      }
    } catch (error) {
      return { success: false, error: error.message };
    }
  }, [loadApiKeys]);

  // Validate API key format
  const validateApiKey = useCallback((key, service) => {
    return secureStorage.validateApiKey(key, service);
  }, []);

  // Get storage statistics
  const getStorageStats = useCallback(() => {
    return secureStorage.getStorageStats();
  }, []);

  // Load API keys on mount
  useEffect(() => {
    loadApiKeys();
  }, [loadApiKeys]);

  return {
    apiKeys,
    currentService,
    setCurrentService,
    isLoading,
    saveApiKey,
    testApiKey,
    deleteApiKey,
    validateApiKey,
    getStorageStats,
    loadApiKeys
  };
};

export const useTranslation = () => {
  const [isTranslating, setIsTranslating] = useState(false);
  const [progress, setProgress] = useState({ stage: '', progress: 0, message: '' });
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  // Listen to translation progress events
  useEffect(() => {
    const handleProgress = (event) => {
      setProgress(event.detail);
    };

    const handleStart = (event) => {
      setProgress({ ...event.detail, progress: 0 });
    };

    const handlePdfProgress = (event) => {
      setProgress(event.detail);
    };

    const handleTranslationProgress = (event) => {
      setProgress(event.detail);
    };

    const handlePdfGeneration = (event) => {
      setProgress(event.detail);
    };

    window.addEventListener('translationStart', handleStart);
    window.addEventListener('pdfProgress', handlePdfProgress);
    window.addEventListener('translationProgress', handleTranslationProgress);
    window.addEventListener('pdfGeneration', handlePdfGeneration);

    return () => {
      window.removeEventListener('translationStart', handleStart);
      window.removeEventListener('pdfProgress', handlePdfProgress);
      window.removeEventListener('translationProgress', handleTranslationProgress);
      window.removeEventListener('pdfGeneration', handlePdfGeneration);
    };
  }, []);

  // Start translation
  const translatePDF = useCallback(async (file, apiKey, service, targetLang, sourceLang = 'auto') => {
    setIsTranslating(true);
    setError(null);
    setResult(null);
    setProgress({ stage: 'starting', progress: 0, message: 'Preparing translation...' });

    try {
      const translationResult = await translationService.translatePDF(
        file, apiKey, service, targetLang, sourceLang
      );

      if (translationResult.success) {
        setResult(translationResult);
        setProgress({ stage: 'complete', progress: 100, message: 'Translation completed!' });
      } else {
        setError(translationResult.error);
      }
    } catch (error) {
      setError(error.message);
      console.error('Translation error:', error);
    } finally {
      setIsTranslating(false);
    }
  }, []);

  // Download result
  const downloadResult = useCallback(() => {
    if (result && result.pdfUrl) {
      const a = document.createElement('a');
      a.href = result.pdfUrl;
      a.download = result.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }, [result]);

  // Clear results
  const clearResult = useCallback(() => {
    setResult(null);
    setError(null);
    setProgress({ stage: '', progress: 0, message: '' });
  }, []);

  return {
    isTranslating,
    progress,
    result,
    error,
    translatePDF,
    downloadResult,
    clearResult
  };
};