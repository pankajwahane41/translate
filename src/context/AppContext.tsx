/**
 * Global Application Context with TypeScript
 * Eliminates prop drilling and centralizes state management
 */

import React, { createContext, useContext, useReducer, useEffect } from 'react';
import type { 
  AppState, 
  AppActions, 
  AppContextValue, 
  AIService, 
  ApiKey, 
  TranslationResult,
  TranslationProgress,
  ApiResponse
} from '@/types';
import secureStorage from '@/services/secureStorage';
import translationService from '@/services/translationService';

// Action types with TypeScript enums
enum ActionType {
  // UI State
  SHOW_API_MODAL = 'SHOW_API_MODAL',
  HIDE_API_MODAL = 'HIDE_API_MODAL',
  SET_LOADING = 'SET_LOADING',
  
  // API Keys
  LOAD_API_KEYS = 'LOAD_API_KEYS',
  ADD_API_KEY = 'ADD_API_KEY',
  REMOVE_API_KEY = 'REMOVE_API_KEY',
  SET_CURRENT_SERVICE = 'SET_CURRENT_SERVICE',
  
  // Translation
  START_TRANSLATION = 'START_TRANSLATION',
  SET_TRANSLATION_PROGRESS = 'SET_TRANSLATION_PROGRESS',
  SET_TRANSLATION_RESULT = 'SET_TRANSLATION_RESULT',
  SET_TRANSLATION_ERROR = 'SET_TRANSLATION_ERROR',
  CLEAR_TRANSLATION = 'CLEAR_TRANSLATION'
}

// Action interfaces for type safety
interface ShowApiModalAction {
  type: ActionType.SHOW_API_MODAL;
}

interface HideApiModalAction {
  type: ActionType.HIDE_API_MODAL;
}

interface SetLoadingAction {
  type: ActionType.SET_LOADING;
  payload: boolean;
}

interface LoadApiKeysAction {
  type: ActionType.LOAD_API_KEYS;
  payload: ApiKey[];
}

interface AddApiKeyAction {
  type: ActionType.ADD_API_KEY;
  payload: ApiKey;
}

interface RemoveApiKeyAction {
  type: ActionType.REMOVE_API_KEY;
  payload: string;
}

interface SetCurrentServiceAction {
  type: ActionType.SET_CURRENT_SERVICE;
  payload: AIService;
}

interface StartTranslationAction {
  type: ActionType.START_TRANSLATION;
}

interface SetTranslationProgressAction {
  type: ActionType.SET_TRANSLATION_PROGRESS;
  payload: TranslationProgress;
}

interface SetTranslationResultAction {
  type: ActionType.SET_TRANSLATION_RESULT;
  payload: TranslationResult;
}

interface SetTranslationErrorAction {
  type: ActionType.SET_TRANSLATION_ERROR;
  payload: string;
}

interface ClearTranslationAction {
  type: ActionType.CLEAR_TRANSLATION;
}

// Union type for all actions
type AppAction = 
  | ShowApiModalAction
  | HideApiModalAction
  | SetLoadingAction
  | LoadApiKeysAction
  | AddApiKeyAction
  | RemoveApiKeyAction
  | SetCurrentServiceAction
  | StartTranslationAction
  | SetTranslationProgressAction
  | SetTranslationResultAction
  | SetTranslationErrorAction
  | ClearTranslationAction;

// Initial state with proper typing
const initialState: AppState = {
  // UI State
  showApiModal: false,
  isLoading: false,
  
  // API Keys
  apiKeys: [],
  currentService: 'gemini',
  
  // Translation
  isTranslating: false,
  translationProgress: {
    stage: 'starting',
    progress: 0,
    message: ''
  },
  translationResult: null,
  translationError: null
};

// Reducer with strict typing
function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case ActionType.SHOW_API_MODAL:
      return { ...state, showApiModal: true };
    
    case ActionType.HIDE_API_MODAL:
      return { ...state, showApiModal: false };
    
    case ActionType.SET_LOADING:
      return { ...state, isLoading: action.payload };
    
    case ActionType.LOAD_API_KEYS:
      return { ...state, apiKeys: action.payload };
    
    case ActionType.ADD_API_KEY:
      return { ...state, apiKeys: [...state.apiKeys, action.payload] };
    
    case ActionType.REMOVE_API_KEY:
      return { 
        ...state, 
        apiKeys: state.apiKeys.filter(key => key.id !== action.payload) 
      };
    
    case ActionType.SET_CURRENT_SERVICE:
      return { ...state, currentService: action.payload };
    
    case ActionType.START_TRANSLATION:
      return {
        ...state,
        isTranslating: true,
        translationProgress: { stage: 'starting', progress: 0, message: 'Initializing...' },
        translationResult: null,
        translationError: null
      };
    
    case ActionType.SET_TRANSLATION_PROGRESS:
      return {
        ...state,
        translationProgress: action.payload
      };
    
    case ActionType.SET_TRANSLATION_RESULT:
      return {
        ...state,
        isTranslating: false,
        translationResult: action.payload,
        translationProgress: { stage: 'complete', progress: 100, message: 'Translation complete!' }
      };
    
    case ActionType.SET_TRANSLATION_ERROR:
      return {
        ...state,
        isTranslating: false,
        translationError: action.payload,
        translationProgress: { stage: 'error', progress: 0, message: 'Translation failed' }
      };
    
    case ActionType.CLEAR_TRANSLATION:
      return {
        ...state,
        isTranslating: false,
        translationProgress: { stage: 'starting', progress: 0, message: '' },
        translationResult: null,
        translationError: null
      };
    
    default:
      return state;
  }
}

// Context with proper typing
const AppContext = createContext<AppContextValue | undefined>(undefined);

// Provider component props
interface AppProviderProps {
  children: React.ReactNode;
}

// Provider component
export const AppProvider: React.FC<AppProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(appReducer, initialState);

  // Load API keys on mount
  useEffect(() => {
    try {
      const keys = secureStorage.getAllApiKeys();
      dispatch({ type: ActionType.LOAD_API_KEYS, payload: keys });
    } catch (error) {
      console.error('Failed to load API keys:', error);
    }
  }, []);

  // Set up translation progress listener
  useEffect(() => {
    const handleProgress = (event: CustomEvent<TranslationProgress>) => {
      dispatch({ 
        type: ActionType.SET_TRANSLATION_PROGRESS, 
        payload: event.detail 
      });
    };

    window.addEventListener('pdfProgress', handleProgress as EventListener);
    window.addEventListener('translationProgress', handleProgress as EventListener);

    return () => {
      window.removeEventListener('pdfProgress', handleProgress as EventListener);
      window.removeEventListener('translationProgress', handleProgress as EventListener);
    };
  }, []);

  // Actions with proper typing and error handling
  const actions: AppActions = {
    // UI Actions
    showApiModal: () => dispatch({ type: ActionType.SHOW_API_MODAL }),
    hideApiModal: () => dispatch({ type: ActionType.HIDE_API_MODAL }),
    setLoading: (loading: boolean) => dispatch({ type: ActionType.SET_LOADING, payload: loading }),

    // API Key Actions
    async saveApiKey(service: AIService, key: string, name?: string): Promise<ApiResponse> {
      dispatch({ type: ActionType.SET_LOADING, payload: true });
      try {
        const result = secureStorage.saveApiKey(service, key, name);
        if (result.success) {
          const keys = secureStorage.getAllApiKeys();
          dispatch({ type: ActionType.LOAD_API_KEYS, payload: keys });
          return { success: true, message: result.message };
        } else {
          return { success: false, error: result.error };
        }
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return { success: false, error: errorMessage };
      } finally {
        dispatch({ type: ActionType.SET_LOADING, payload: false });
      }
    },

    async testApiKey(apiKey: string, service: AIService): Promise<ApiResponse> {
      dispatch({ type: ActionType.SET_LOADING, payload: true });
      try {
        const result = await translationService.testApiKey(apiKey, service);
        return result;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        return { success: false, error: errorMessage };
      } finally {
        dispatch({ type: ActionType.SET_LOADING, payload: false });
      }
    },

    removeApiKey(keyId: string): void {
      secureStorage.removeApiKey(keyId);
      dispatch({ type: ActionType.REMOVE_API_KEY, payload: keyId });
    },

    setCurrentService: (service: AIService) => dispatch({ type: ActionType.SET_CURRENT_SERVICE, payload: service }),

    // Translation Actions
    async translatePDF(file: File, sourceLang: string | undefined, targetLang: string, selectedApiKey: ApiKey): Promise<TranslationResult> {
      dispatch({ type: ActionType.START_TRANSLATION });
      
      try {
        const result = await translationService.translatePDF(
          file, 
          sourceLang, 
          targetLang, 
          selectedApiKey
        );
        
        if (result.success) {
          dispatch({ type: ActionType.SET_TRANSLATION_RESULT, payload: result });
        } else {
          dispatch({ type: ActionType.SET_TRANSLATION_ERROR, payload: result.error || 'Translation failed' });
        }
        
        return result;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Translation failed unexpectedly';
        dispatch({ type: ActionType.SET_TRANSLATION_ERROR, payload: errorMessage });
        return { success: false, error: errorMessage };
      }
    },

    downloadResult(result: TranslationResult): void {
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

    clearTranslation: () => dispatch({ type: ActionType.CLEAR_TRANSLATION })
  };

  return (
    <AppContext.Provider value={{ state, actions }}>
      {children}
    </AppContext.Provider>
  );
};

// Custom hook with proper error handling
export const useAppContext = (): AppContextValue => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useAppContext must be used within an AppProvider');
  }
  return context;
};

export default AppContext;