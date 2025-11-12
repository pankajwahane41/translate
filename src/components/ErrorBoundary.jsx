/**
 * Error Boundary Components
 * Provides comprehensive error handling and recovery
 */

import React from 'react';

// Error types for better error handling
export class AppError extends Error {
  constructor(message, code, context = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.context = context;
    this.timestamp = new Date().toISOString();
  }
}

export class ValidationError extends AppError {
  constructor(message, field, value) {
    super(message, 'VALIDATION_ERROR', { field, value });
    this.name = 'ValidationError';
  }
}

export class APIError extends AppError {
  constructor(message, status, service) {
    super(message, 'API_ERROR', { status, service });
    this.name = 'APIError';
  }
}

export class ProcessingError extends AppError {
  constructor(message, stage, details) {
    super(message, 'PROCESSING_ERROR', { stage, details });
    this.name = 'ProcessingError';
  }
}

// Main Error Boundary
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null, 
      errorInfo: null 
    };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({
      error,
      errorInfo
    });

    // Log error for monitoring
    this.logError(error, errorInfo);
  }

  logError = (error, errorInfo) => {
    const errorReport = {
      timestamp: new Date().toISOString(),
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
        code: error.code || 'UNKNOWN_ERROR',
        context: error.context || {}
      },
      errorInfo: {
        componentStack: errorInfo.componentStack
      },
      userAgent: navigator.userAgent,
      url: window.location.href
    };

    console.error('Error Boundary Caught Error:', errorReport);
    
    // In production, send to error monitoring service
    if (process.env.NODE_ENV === 'production') {
      // Example: Sentry, LogRocket, etc.
      // this.sendErrorReport(errorReport);
    }
  };

  handleRetry = () => {
    this.setState({ 
      hasError: false, 
      error: null, 
      errorInfo: null 
    });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const { error } = this.state;
      const { fallback: FallbackComponent } = this.props;

      if (FallbackComponent) {
        return (
          <FallbackComponent 
            error={error}
            onRetry={this.handleRetry}
            onReload={this.handleReload}
          />
        );
      }

      return <DefaultErrorFallback 
        error={error}
        onRetry={this.handleRetry}
        onReload={this.handleReload}
      />;
    }

    return this.props.children;
  }
}

// Default error fallback component
const DefaultErrorFallback = ({ error, onRetry, onReload }) => {
  const getErrorMessage = (error) => {
    if (error instanceof ValidationError) {
      return `Invalid ${error.context.field}: ${error.message}`;
    }
    if (error instanceof APIError) {
      return `${error.context.service} API Error: ${error.message}`;
    }
    if (error instanceof ProcessingError) {
      return `Processing failed at ${error.context.stage}: ${error.message}`;
    }
    return error.message || 'An unexpected error occurred';
  };

  const getErrorSuggestions = (error) => {
    if (error instanceof ValidationError) {
      return 'Please check your input and try again.';
    }
    if (error instanceof APIError) {
      if (error.context.status === 401) {
        return 'Please check your API key and try again.';
      }
      if (error.context.status >= 500) {
        return 'The service is temporarily unavailable. Please try again later.';
      }
      return 'Please check your internet connection and API configuration.';
    }
    if (error instanceof ProcessingError) {
      return 'Please try with a different file or check the file format.';
    }
    return 'Please try refreshing the page or contact support if the problem persists.';
  };

  return (
    <div className="error-boundary">
      <div className="error-container">
        <div className="error-icon">⚠️</div>
        <h2>Something went wrong</h2>
        <div className="error-details">
          <p className="error-message">{getErrorMessage(error)}</p>
          <p className="error-suggestion">{getErrorSuggestions(error)}</p>
        </div>
        <div className="error-actions">
          <button 
            className="ai-btn ai-btn-primary" 
            onClick={onRetry}
          >
            Try Again
          </button>
          <button 
            className="ai-btn ai-btn-secondary" 
            onClick={onReload}
          >
            Reload Page
          </button>
        </div>
        {process.env.NODE_ENV === 'development' && (
          <details className="error-debug">
            <summary>Debug Information</summary>
            <pre>{error.stack}</pre>
          </details>
        )}
      </div>
      
      <style jsx>{`
        .error-boundary {
          position: fixed;
          top: 0;
          left: 0;
          width: 100vw;
          height: 100vh;
          background: linear-gradient(135deg, #1a1a2e 0%, #16213e 50%, #0f3460 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
        }
        
        .error-container {
          background: rgba(0, 0, 0, 0.8);
          border: 2px solid var(--primary-gold, #D4AF37);
          border-radius: 12px;
          padding: 2rem;
          max-width: 500px;
          text-align: center;
          color: white;
        }
        
        .error-icon {
          font-size: 3rem;
          margin-bottom: 1rem;
        }
        
        .error-details {
          margin: 1.5rem 0;
        }
        
        .error-message {
          color: #ff6b6b;
          font-weight: bold;
          margin-bottom: 0.5rem;
        }
        
        .error-suggestion {
          color: #a0a0a0;
          font-size: 0.9rem;
        }
        
        .error-actions {
          display: flex;
          gap: 1rem;
          justify-content: center;
          margin-top: 1.5rem;
        }
        
        .error-debug {
          margin-top: 1rem;
          text-align: left;
        }
        
        .error-debug pre {
          background: rgba(0, 0, 0, 0.5);
          padding: 1rem;
          border-radius: 4px;
          font-size: 0.8rem;
          overflow: auto;
          max-height: 200px;
        }
      `}</style>
    </div>
  );
};

// Async Error Boundary for handling promise rejections
export const AsyncErrorBoundary = ({ children, onError }) => {
  React.useEffect(() => {
    const handleUnhandledRejection = (event) => {
      console.error('Unhandled Promise Rejection:', event.reason);
      if (onError) {
        onError(new ProcessingError(
          event.reason?.message || 'Unhandled async error',
          'async_operation',
          { reason: event.reason }
        ));
      }
    };

    window.addEventListener('unhandledrejection', handleUnhandledRejection);
    
    return () => {
      window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    };
  }, [onError]);

  return children;
};

export default ErrorBoundary;
