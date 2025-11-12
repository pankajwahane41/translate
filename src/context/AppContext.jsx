/**
 * Global Application Context
 * Eliminates prop drilling and centralizes state management
 */

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import secureStorage from '../services/secureStorage';
import translationService from '../services/translationService';

// Action types
const ActionTypes = {
  // UI State
  SHOW_API_MODAL: 'SHOW_API_MODAL',
  HIDE_API_MODAL: 'HIDE_API_MODAL',
  SET_LOADING: 'SET_LOADING',
  
  // API Keys
  LOAD_API_KEYS: 'LOAD_API_KEYS',
  ADD_API_KEY: 'ADD_API_KEY',
  REMOVE_API_KEY: 'REMOVE_API_KEY',
  SET_CURRENT_SERVICE: 'SET_CURRENT_SERVICE',
  
  // Translation
  START_TRANSLATION: 'START_TRANSLATION',
  SET_TRANSLATION_PROGRESS: 'SET_TRANSLATION_PROGRESS',
  SET_TRANSLATION_RESULT: 'SET_TRANSLATION_RESULT',
  SET_TRANSLATION_ERROR: 'SET_TRANSLATION_ERROR',
  CLEAR_TRANSLATION: 'CLEAR_TRANSLATION'
};

// Initial state
const initialState = {
  // UI State
  showApiModal: false,
  isLoading: false,
  
  // API Keys
  apiKeys: [],
  currentService: 'gemini',
  
  // Translation
  isTranslating: false,
  translationProgress: {
    stage: '',
    progress: 0,
    message: ''
  },
  translationResult: null,
  translationError: null
};

// Reducer
function appReducer(state, action) {
  switch (action.type) {
    case ActionTypes.SHOW_API_MODAL:
      return { ...state, showApiModal: true };
    
    case ActionTypes.HIDE_API_MODAL:
      return { ...state, showApiModal: false };
    
    case ActionTypes.SET_LOADING:
      return { ...state, isLoading: action.payload };
    
    case ActionTypes.LOAD_API_KEYS:
      return { ...state, apiKeys: action.payload };
    
    case ActionTypes.ADD_API_KEY:
      return { ...state, apiKeys: [...state.apiKeys, action.payload] };
    
    case ActionTypes.REMOVE_API_KEY:
      return { 
        ...state, 
        apiKeys: state.apiKeys.filter(key => key.id !== action.payload) 
      };
    
    case ActionTypes.SET_CURRENT_SERVICE:
      return { ...state, currentService: action.payload };
    
    case ActionTypes.START_TRANSLATION:
      return {
        ...state,
        isTranslating: true,
        translationProgress: { stage: 'starting', progress: 0, message: 'Initializing...' },
        translationResult: null,
        translationError: null
      };
    
    case ActionTypes.SET_TRANSLATION_PROGRESS:
      return {
        ...state,
        translationProgress: action.payload
      };
    
    case ActionTypes.SET_TRANSLATION_RESULT:
      return {
        ...state,
        isTranslating: false,
        translationResult: action.payload,
        translationProgress: { stage: 'complete', progress: 100, message: 'Translation complete!' }
      };
    
    case ActionTypes.SET_TRANSLATION_ERROR:
      return {
        ...state,
        isTranslating: false,
        translationError: action.payload,
        translationProgress: { stage: 'error', progress: 0, message: 'Translation failed' }
      };
    
    case ActionTypes.CLEAR_TRANSLATION:
      return {
        ...state,
        isTranslating: false,
        translationProgress: { stage: '', progress: 0, message: '' },
        translationResult: null,
        translationError: null
      };
    
    default:
      return state;
  }
}

// Context
const AppContext = createContext();

// Provider component
export const AppProvider = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Load API keys on mount
  useEffect(() => {
    try {
      const keys = secureStorage.getAllApiKeys();
      dispatch({ type: ActionTypes.LOAD_API_KEYS, payload: keys });
    } catch (error) {
      console.error('Failed to load API keys:', error);
    }
  }, []);

  // Set up translation progress listener
  useEffect(() => {
    const handleProgress = (event) => {
      dispatch({ 
        type: ActionTypes.SET_TRANSLATION_PROGRESS, 
        payload: event.detail 
      });
    };

    window.addEventListener('pdfProgress', handleProgress);
    window.addEventListener('translationProgress', handleProgress);

    return () => {
      window.removeEventListener('pdfProgress', handleProgress);
      window.removeEventListener('translationProgress', handleProgress);
    };
  }, []);

  // Actions
  const actions = {
    // UI Actions
    showApiModal: () => dispatch({ type: ActionTypes.SHOW_API_MODAL }),
    hideApiModal: () => dispatch({ type: ActionTypes.HIDE_API_MODAL }),
    setLoading: (loading) => dispatch({ type: ActionTypes.SET_LOADING, payload: loading }),

    // API Key Actions
    async saveApiKey(service, key, name) {
      dispatch({ type: ActionTypes.SET_LOADING, payload: true });
      try {
        const result = secureStorage.saveApiKey(service, key, name);
        if (result.success) {
          const keys = secureStorage.getAllApiKeys();
          dispatch({ type: ActionTypes.LOAD_API_KEYS, payload: keys });
          return { success: true, message: result.message };
        } else {
          return { success: false, error: result.error };
        }
      } catch (error) {
        return { success: false, error: error.message };
      } finally {
        dispatch({ type: ActionTypes.SET_LOADING, payload: false });
      }
    },

    async testApiKey(apiKey, service) {
      dispatch({ type: ActionTypes.SET_LOADING, payload: true });
      try {
        const result = await translationService.testApiKey(apiKey, service);
        return result;
      } catch (error) {
        return { success: false, error: error.message };
      } finally {
        dispatch({ type: ActionTypes.SET_LOADING, payload: false });
      }
    },

    removeApiKey(keyId) {
      secureStorage.removeApiKey(keyId);
      dispatch({ type: ActionTypes.REMOVE_API_KEY, payload: keyId });
    },

    setCurrentService: (service) => dispatch({ type: ActionTypes.SET_CURRENT_SERVICE, payload: service }),

    // Translation Actions
    async translatePDF(file, sourceLang, targetLang, selectedApiKey) {
      dispatch({ type: ActionTypes.START_TRANSLATION });
      
      try {
        const result = await translationService.translatePDF(
          file, 
          sourceLang, 
          targetLang, 
          selectedApiKey
        );
        
        if (result.success) {
          dispatch({ type: ActionTypes.SET_TRANSLATION_RESULT, payload: result });
        } else {
          dispatch({ type: ActionTypes.SET_TRANSLATION_ERROR, payload: result.error });
        }
        
        return result;
      } catch (error) {
        const errorMessage = error.message || 'Translation failed unexpectedly';
        dispatch({ type: ActionTypes.SET_TRANSLATION_ERROR, payload: errorMessage });
        return { success: false, error: errorMessage };
      }
    },

    async createLiteraryMasterpiece(file, sourceLang, targetLang, selectedApiKey, bookMetadata) {
      dispatch({ type: ActionTypes.START_TRANSLATION });
      
      try {
        const result = await translationService.createLiteraryMasterpiece(
          file, 
          sourceLang, 
          targetLang, 
          selectedApiKey,
          bookMetadata
        );
        
        if (result.success) {
          dispatch({ type: ActionTypes.SET_TRANSLATION_RESULT, payload: result });
        } else {
          dispatch({ type: ActionTypes.SET_TRANSLATION_ERROR, payload: result.error });
        }
        
        return result;
      } catch (error) {
        const errorMessage = error.message || 'Literary masterpiece creation failed unexpectedly';
        dispatch({ type: ActionTypes.SET_TRANSLATION_ERROR, payload: errorMessage });
        return { success: false, error: errorMessage };
      }
    },

    downloadResult(result) {
      if (!result?.blob) {
        throw new Error('No translation result available for download');
      }
      
      const url = URL.createObjectURL(result.blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = result.filename || 'translated.pdf';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    },

    clearTranslation: () => dispatch({ type: ActionTypes.CLEAR_TRANSLATION })
  };

  return (
    <AppContext.Provider value={{ state, actions }}>
      {children}
    </AppContext.Provider>
  );
};

// Custom hook to use the context
export const useAppContext = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

export default AppContext;