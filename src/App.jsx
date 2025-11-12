import React, { useEffect } from 'react';
import Navigation from './components/Navigation';
import HeroSection from './components/HeroSection';
import StorySection from './components/StorySection';
import TranslationSection from './components/TranslationSection';
import SecuritySection from './components/SecuritySection';
import ApiKeyModal from './components/ApiKeyModal';
import LoadingOverlay from './components/LoadingOverlay';
import ErrorBoundary, { AsyncErrorBoundary, ProcessingError } from './components/ErrorBoundary';
import { AppProvider, useAppContext } from './context/AppContext';

function AppContent() {
  const { state, actions } = useAppContext();

  // Add cinematic animations on mount
  useEffect(() => {
    // Add letterbox effect
    document.body.style.overflow = 'hidden';
    
    // Cleanup on unmount
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, []);

  return (
    <AsyncErrorBoundary onError={(error) => console.error('Async Error:', error)}>
      <div className="App">
        {/* Letterbox Layout */}
        <div className="letterbox-container">
          <div className="letterbox-top"></div>
          <div className="letterbox-content">
            
            {/* Navigation */}
            <Navigation />

            {/* Hero Section */}
            <HeroSection />

            {/* Story Section */}
            <StorySection />

            {/* Translation Section */}
            <TranslationSection />

            {/* Security Section */}
            <SecuritySection />

          </div>
          <div className="letterbox-bottom"></div>
        </div>

        {/* API Key Modal */}
        <ApiKeyModal 
          isOpen={state.showApiModal} 
          onClose={actions.hideApiModal} 
        />

        {/* Loading Overlays */}
        <LoadingOverlay isVisible={state.isLoading} />
        
        {/* Translation Progress Overlay */}
        <LoadingOverlay 
          isVisible={state.isTranslating}
          text="Translating Document"
          subText={state.translationProgress.message || "Processing your PDF..."}
          stage={state.translationProgress.stage}
          progress={state.translationProgress.progress}
        />
      </div>
    </AsyncErrorBoundary>
  );
}

// Main App component with providers and error boundaries
function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  );
}

export default App;