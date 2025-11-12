/**
 * Type definitions for the Translation Application
 */

// Base types
export interface ApiKey {
  id: string;
  service: 'gemini' | 'openai' | 'anthropic';
  name: string;
  key: string;
  createdAt: string;
  lastUsed?: string;
}

export interface StoredApiKey {
  id: string;
  service: 'gemini' | 'openai' | 'anthropic';
  name: string;
  encryptedKey: string;
  createdAt: string;
  lastUsed?: string;
}

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// Translation types
export interface TranslationProgress {
  stage: 'starting' | 'extraction' | 'translation' | 'generation' | 'complete' | 'error';
  progress: number; // 0-100
  message: string;
}

export interface TranslationResult {
  success: boolean;
  originalText?: string;
  translatedText?: string;
  filename?: string;
  blob?: Blob;
  pdfUrl?: string;
  error?: string;
}

export interface TranslationRequest {
  file: File;
  sourceLang?: string;
  targetLang: string;
  apiKey: ApiKey;
}

// Language support
export interface Language {
  code: string;
  name: string;
  nativeName?: string;
}

// AI Service Configuration
export interface AIServiceConfig {
  endpoint: string;
  headers: (key: string) => Record<string, string>;
  buildRequest: (text: string, targetLang: string, sourceLang?: string) => any;
  extractResponse: (response: any) => string | undefined;
  testEndpoint?: string;
}

export type AIService = 'gemini' | 'openai' | 'anthropic';

// App State
export interface AppState {
  // UI State
  showApiModal: boolean;
  isLoading: boolean;
  
  // API Keys
  apiKeys: ApiKey[];
  currentService: AIService;
  
  // Translation
  isTranslating: boolean;
  translationProgress: TranslationProgress;
  translationResult: TranslationResult | null;
  translationError: string | null;
}

// Context Actions
export interface AppActions {
  // UI Actions
  showApiModal: () => void;
  hideApiModal: () => void;
  setLoading: (loading: boolean) => void;

  // API Key Actions
  saveApiKey: (service: AIService, key: string, name?: string) => Promise<ApiResponse>;
  testApiKey: (apiKey: string, service: AIService) => Promise<ApiResponse>;
  removeApiKey: (keyId: string) => void;
  setCurrentService: (service: AIService) => void;

  // Translation Actions
  translatePDF: (file: File, sourceLang: string | undefined, targetLang: string, selectedApiKey: ApiKey) => Promise<TranslationResult>;
  downloadResult: (result: TranslationResult) => void;
  clearTranslation: () => void;
}

// Context Value
export interface AppContextValue {
  state: AppState;
  actions: AppActions;
}

// Component Props
export interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ComponentType<ErrorFallbackProps>;
}

export interface ErrorFallbackProps {
  error: Error;
  onRetry: () => void;
  onReload: () => void;
}

export interface AsyncErrorBoundaryProps {
  children: React.ReactNode;
  onError?: (error: Error) => void;
}

// Custom Error Types
export class AppError extends Error {
  constructor(
    message: string,
    public code: string,
    public context: Record<string, any> = {},
    public timestamp: string = new Date().toISOString()
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, public field: string, public value: any) {
    super(message, 'VALIDATION_ERROR', { field, value });
    this.name = 'ValidationError';
  }
}

export class APIError extends AppError {
  constructor(message: string, public status: number, public service: AIService) {
    super(message, 'API_ERROR', { status, service });
    this.name = 'APIError';
  }
}

export class ProcessingError extends AppError {
  constructor(message: string, public stage: string, public details: any) {
    super(message, 'PROCESSING_ERROR', { stage, details });
    this.name = 'ProcessingError';
  }
}

// Storage and Security
export interface StorageStats {
  totalKeys: number;
  totalSize: string;
  lastModified: string;
}

export interface EncryptionConfig {
  algorithm: string;
  keyLength: number;
  ivLength: number;
}

// PDF Processing
export interface PDFExtractionResult {
  success: boolean;
  text?: string;
  pages?: number;
  error?: string;
}

export interface PDFGenerationOptions {
  fontSize?: number;
  fontFamily?: string;
  lineHeight?: number;
  margin?: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
}

// Event Types for Custom Events
export interface ProgressEvent extends CustomEvent {
  detail: TranslationProgress;
}

// Utility Types
export type Nullable<T> = T | null;
export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;
export type RequireAtLeastOne<T, Keys extends keyof T = keyof T> = 
  Pick<T, Exclude<keyof T, Keys>> & 
  { [K in Keys]-?: Required<Pick<T, K>> & Partial<Pick<T, Exclude<Keys, K>>> }[Keys];

// Environment and Configuration
export interface AppConfig {
  development: boolean;
  apiTimeouts: {
    test: number;
    translate: number;
  };
  fileConstraints: {
    maxSize: number;
    allowedTypes: string[];
  };
  chunkSizes: {
    extraction: number;
    translation: number;
  };
  ui: {
    debounceDelay: number;
    progressUpdateInterval: number;
    autoHideDelay: number;
  };
}

// React Component Types
export type FC<P = {}> = React.FunctionComponent<P>;
export type PropsWithChildren<P = {}> = P & { children?: React.ReactNode };

// Form and Input Types
export interface FormState<T> {
  values: T;
  errors: Partial<Record<keyof T, string>>;
  touched: Partial<Record<keyof T, boolean>>;
  isSubmitting: boolean;
  isValid: boolean;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

// Hook Return Types
export interface UseApiKeysReturn {
  apiKeys: ApiKey[];
  currentService: AIService;
  isLoading: boolean;
  saveApiKey: AppActions['saveApiKey'];
  testApiKey: AppActions['testApiKey'];
  removeApiKey: AppActions['removeApiKey'];
  setCurrentService: AppActions['setCurrentService'];
}

export interface UseTranslationReturn {
  isTranslating: boolean;
  progress: TranslationProgress;
  result: TranslationResult | null;
  error: string | null;
  translatePDF: AppActions['translatePDF'];
  downloadResult: AppActions['downloadResult'];
  clearTranslation: AppActions['clearTranslation'];
}

// Global Type Augmentation
declare global {
  interface Window {
    pdfProgress: (event: ProgressEvent) => void;
    translationProgress: (event: ProgressEvent) => void;
  }
}

export {};