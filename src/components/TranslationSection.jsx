import React, { useState, useRef, useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import { ValidationError } from './ErrorBoundary';
import StatusMessage from './StatusMessage';

const TranslationSection = () => {
  const { state, actions } = useAppContext();
  const [selectedFile, setSelectedFile] = useState(null);
  const [sourceLang, setSourceLang] = useState('auto');
  const [targetLang, setTargetLang] = useState('en');
  const [selectedApiKeyId, setSelectedApiKeyId] = useState('');
  const [statusMessage, setStatusMessage] = useState({ show: false, type: 'info', title: '', message: '' });
  const fileInputRef = useRef(null);
  
  const { 
    apiKeys, 
    isTranslating, 
    translationProgress, 
    translationResult, 
    translationError 
  } = state;

  const languages = [
    { code: 'auto', name: 'Auto Detect' },
    { code: 'en', name: 'English' },
    { code: 'hi', name: 'Hindi (हिन्दी)' },
    { code: 'mr', name: 'Marathi (मराठी)' },
    { code: 'zh', name: 'Chinese (中文)' },
    { code: 'es', name: 'Spanish (Español)' },
    { code: 'fr', name: 'French (Français)' },
    { code: 'de', name: 'German (Deutsch)' },
    { code: 'ja', name: 'Japanese (日本語)' },
    { code: 'ko', name: 'Korean (한국어)' },
    { code: 'pt', name: 'Portuguese (Português)' },
    { code: 'it', name: 'Italian (Italiano)' },
    { code: 'ru', name: 'Russian (Русский)' },
    { code: 'ar', name: 'Arabic (العربية)' }
  ];

  // Update status based on translation state changes
  useEffect(() => {
    if (translationResult) {
      setStatusMessage({
        show: true,
        type: 'success',
        title: 'Translation Complete!',
        message: `Your document has been successfully translated. You can now download or preview the result.`
      });
    } else if (translationError) {
      setStatusMessage({
        show: true,
        type: 'error',
        title: 'Translation Failed',
        message: translationError
      });
    }
  }, [translationResult, translationError]);

  const [isValidatingFile, setIsValidatingFile] = useState(false);

  const handleFileSelect = async (file) => {
    if (!file) return;

    setIsValidatingFile(true);
    
    try {
      // Comprehensive file validation
      const maxSize = 50 * 1024 * 1024; // 50MB
      
      if (file.type !== 'application/pdf') {
        throw new ValidationError('Invalid file type. Please select a PDF file only.', 'fileType', file.type);
      }
      
      if (file.size > maxSize) {
        throw new ValidationError('File too large. Maximum size is 50MB.', 'fileSize', `${Math.round(file.size / (1024 * 1024))}MB`);
      }
      
      if (file.size === 0) {
        throw new ValidationError('File appears to be empty.', 'fileSize', '0 bytes');
      }

      // Additional security check - verify it's actually a PDF
      await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const arrayBuffer = e.target.result;
            const uint8Array = new Uint8Array(arrayBuffer);
            
            // Check PDF magic number
            if (uint8Array.length < 4 || 
                String.fromCharCode(...uint8Array.slice(0, 4)) !== '%PDF') {
              throw new ValidationError('File is not a valid PDF document.', 'fileFormat', 'Invalid PDF header');
            }
            resolve();
          } catch (error) {
            reject(error);
          }
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsArrayBuffer(file.slice(0, 4)); // Just read first 4 bytes for validation
      });
      
      setSelectedFile(file);
      actions.clearTranslation();
      
      // Show success message
      setStatusMessage({
        show: true,
        type: 'success',
        title: 'File Ready',
        message: `${file.name} has been validated and is ready for translation.`
      });
      
    } catch (error) {
      setStatusMessage({
        show: true,
        type: 'error',
        title: 'File Validation Failed',
        message: error instanceof ValidationError ? error.message : 'Failed to process file: ' + error.message
      });
    } finally {
      setIsValidatingFile(false);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleFileSelect(files[0]);
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const startTranslation = async () => {
    try {
      // Clear any previous status
      setStatusMessage({ show: false, type: 'info', title: '', message: '' });
      
      // Comprehensive validation
      if (!selectedFile) {
        throw new ValidationError('Please select a PDF file first.', 'file', null);
      }

      if (apiKeys.length === 0) {
        actions.showApiModal();
        throw new ValidationError('Please add an API key first.', 'apiKey', null);
      }

      if (!selectedApiKeyId) {
        throw new ValidationError('Please select an API key to use for translation.', 'selectedApiKey', null);
      }

      if (sourceLang === targetLang && sourceLang !== 'auto') {
        throw new ValidationError('Source and target languages cannot be the same.', 'languages', { sourceLang, targetLang });
      }

      const selectedApiKey = apiKeys.find(key => key.id === selectedApiKeyId);
      if (!selectedApiKey) {
        throw new ValidationError('Selected API key not found.', 'apiKey', selectedApiKeyId);
      }

      // Show starting status
      setStatusMessage({
        show: true,
        type: 'info',
        title: 'Starting Translation',
        message: `Preparing to translate ${selectedFile.name} to ${languages.find(l => l.code === targetLang)?.name || targetLang}...`
      });

      // Check translation mode
      const translationMode = document.querySelector('input[name="translationMode"]:checked')?.value;
      
      if (translationMode === 'literary') {
        // Ensure we have Gemini for literary formatting
        if (selectedApiKey.service !== 'gemini') {
          throw new ValidationError('Literary Masterpiece mode requires Gemini API for AI enhancement.', 'apiKey');
        }
        
        setStatusMessage({
          show: true,
          type: 'info',
          title: 'Creating Literary Masterpiece',
          message: 'This may take several minutes as we enhance your translation with AI artistry...'
        });
        
        // Start literary masterpiece creation
        await actions.createLiteraryMasterpiece(
          selectedFile,
          sourceLang === 'auto' ? undefined : sourceLang,
          targetLang,
          selectedApiKey
        );
      } else {
        // Start standard translation
        await actions.translatePDF(
          selectedFile,
          sourceLang === 'auto' ? undefined : sourceLang,
          targetLang,
          selectedApiKey
        );
      }
      
    } catch (error) {
      setStatusMessage({
        show: true,
        type: 'error',
        title: 'Translation Failed',
        message: error instanceof ValidationError ? error.message : 'An unexpected error occurred. Please try again.'
      });
      
      console.error('Translation error:', error);
    }
  };

  const resetUpload = () => {
    setSelectedFile(null);
    setSelectedApiKeyId('');
    setStatusMessage({ show: false, type: 'info', title: '', message: '' });
    actions.clearTranslation();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownload = () => {
    try {
      actions.downloadResult(translationResult);
    } catch (error) {
      alert('Download failed: ' + error.message);
    }
  };

  const formatFileSize = (bytes) => {
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  return (
    <section id="translation" className="translation-section">
      <div className="section-container">
        <h2 className="section-title">Translation Studio</h2>
        
        {/* Status Message */}
        <StatusMessage
          isVisible={statusMessage.show}
          type={statusMessage.type}
          title={statusMessage.title}
          message={statusMessage.message}
          showSpinner={isTranslating && statusMessage.type === 'info'}
        />
        
        <div className="translation-workspace">
          
          {/* Upload Zone */}
          <div 
            className={`upload-zone ${selectedFile ? 'has-file' : ''} ${isValidatingFile ? 'validating' : ''}`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onClick={() => !isValidatingFile && fileInputRef.current?.click()}
          >
            <div className="upload-content">
              {isValidatingFile ? (
                <>
                  <div className="upload-spinner">
                    <div className="spinner"></div>
                  </div>
                  <h3 className="upload-title">Validating File...</h3>
                  <p className="upload-text">
                    Checking file format and security
                  </p>
                </>
              ) : selectedFile ? (
                <>
                  <div className="upload-icon" style={{ color: '#D4AF37' }}>✅</div>
                  <h3 className="upload-title" style={{ color: '#D4AF37' }}>
                    {selectedFile.name}
                  </h3>
                  <p className="upload-text">
                    Size: {formatFileSize(selectedFile.size)} • Ready for translation
                  </p>
                  <button 
                    className="ai-btn secondary"
                    onClick={(e) => {
                      e.stopPropagation();
                      resetUpload();
                    }}
                    style={{ marginTop: '10px' }}
                  >
                    Select Different File
                  </button>
                </>
              ) : (
                <>
                  <div className="upload-icon">📄</div>
                  <h3 className="upload-title">Drop PDF Here</h3>
                  <p className="upload-text">or click to select file</p>
                </>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              style={{ display: 'none' }}
              onChange={(e) => handleFileSelect(e.target.files[0])}
            />
          </div>

          {/* Translation Controls */}
          <div className="translation-controls">
            <div className="control-group">
              <label className="control-label">Source Language</label>
              <select 
                className="control-select" 
                value={sourceLang}
                onChange={(e) => setSourceLang(e.target.value)}
                disabled={isTranslating}
              >
                {languages.map(lang => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="control-group">
              <label className="control-label">Target Language</label>
              <select 
                className="control-select" 
                value={targetLang}
                onChange={(e) => setTargetLang(e.target.value)}
                disabled={isTranslating}
              >
                {languages.filter(lang => lang.code !== 'auto').map(lang => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="control-group">
              <label className="control-label">API Key</label>
              {apiKeys.length > 0 ? (
                <select 
                  className="control-select" 
                  value={selectedApiKeyId}
                  onChange={(e) => setSelectedApiKeyId(e.target.value)}
                  disabled={isTranslating}
                >
                  <option value="">Select API Key</option>
                  {apiKeys.map(key => (
                    <option key={key.id} value={key.id}>
                      {key.name} ({key.service})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="no-api-keys">
                  <p>No API keys available</p>
                  <button 
                    className="ai-btn secondary small"
                    onClick={actions.showApiModal}
                  >
                    Add API Key
                  </button>
                </div>
              )}
            </div>

            <div className="translation-mode-selector">
              <label className="mode-label">
                <input 
                  type="radio" 
                  name="translationMode" 
                  value="standard"
                  defaultChecked
                />
                <span>Standard Translation</span>
              </label>
              <label className="mode-label">
                <input 
                  type="radio" 
                  name="translationMode" 
                  value="literary"
                />
                <span>Literary Masterpiece 📚</span>
              </label>
            </div>
            
            <button 
              className="ai-btn primary full-width" 
              onClick={startTranslation}
              disabled={!selectedFile || !selectedApiKeyId || isTranslating}
              style={{ 
                opacity: (!selectedFile || !selectedApiKeyId || isTranslating) ? '0.5' : '1',
                cursor: (!selectedFile || !selectedApiKeyId || isTranslating) ? 'not-allowed' : 'pointer'
              }}
            >
              <span className="btn-text">
                {isTranslating 
                  ? `TRANSLATING... ${Math.round(translationProgress.progress || 0)}%`
                  : selectedFile 
                    ? `TRANSLATE ${selectedFile.name.slice(0, 20)}${selectedFile.name.length > 20 ? '...' : ''}`
                    : 'TRANSLATE PDF'
                }
              </span>
              <span className="btn-shimmer"></span>
            </button>
          </div>

          {/* Progress Container */}
          {(isTranslating || translationProgress.progress > 0) && (
            <div className="progress-container">
              <div className="progress-header">
                <h3 className="progress-title">
                  {isTranslating ? 'Translation in Progress' : 'Processing Complete'}
                </h3>
                <div className="progress-status">
                  {translationProgress.stage && (
                    <span className="progress-stage-badge">
                      {translationProgress.stage}
                    </span>
                  )}
                  <span className="progress-percentage">
                    {Math.round(translationProgress.progress || 0)}%
                  </span>
                </div>
              </div>
              
              <div className="progress-bar">
                <div 
                  className="progress-fill" 
                  style={{ width: `${translationProgress.progress || 0}%` }}
                ></div>
              </div>
              
              <div className="progress-message">
                {translationProgress.message || 'Processing your document...'}
              </div>
              
              {isTranslating && (
                <div className="progress-details">
                  <div className="progress-animation">
                    <span></span>
                    <span></span>
                    <span></span>
                  </div>
                  <p className="progress-note">
                    Please keep this tab open while we process your document. 
                    This may take a few minutes depending on file size.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Error Display */}
          {translationError && (
            <div className="error-container">
              <h3 className="error-title">Translation Failed</h3>
              <p className="error-message">{translationError}</p>
              <button 
                className="ai-btn secondary"
                onClick={actions.clearTranslation}
              >
                Try Again
              </button>
            </div>
          )}

          {/* Results Container */}
          {translationResult && (
            <div className="results-container">
              <h3 className="results-title">Translation Complete!</h3>
              <div className="results-stats">
                <p>Original text: {translationResult.originalText?.length || 0} characters</p>
                <p>Translated text: {translationResult.translatedText?.length || 0} characters</p>
              </div>
              <div className="results-actions">
                <button 
                  className="ai-btn primary" 
                  onClick={handleDownload}
                >
                  <span className="btn-text">DOWNLOAD PDF</span>
                </button>
                <button 
                  className="ai-btn secondary" 
                  onClick={() => {
                    if (translationResult.pdfUrl) {
                      window.open(translationResult.pdfUrl, '_blank');
                    }
                  }}
                >
                  <span className="btn-text">PREVIEW</span>
                </button>
                <button 
                  className="ai-btn secondary" 
                  onClick={resetUpload}
                >
                  <span className="btn-text">NEW TRANSLATION</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default TranslationSection;
