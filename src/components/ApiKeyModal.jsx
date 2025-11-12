import React, { useState, useEffect } from 'react';
import { useAppContext } from '../context/AppContext';
import secureStorage from '../services/secureStorage';

const ApiKeyModal = ({ isOpen, onClose }) => {
  const { state, actions } = useAppContext();
  const [currentService, setCurrentService] = useState('gemini');
  const [apiKey, setApiKey] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [isValidating, setIsValidating] = useState(false);

  const { apiKeys, currentService: contextCurrentService } = state;

  const services = {
    gemini: {
      name: 'Gemini',
      placeholder: 'AIza...',
      description: 'Google\'s Gemini AI API key'
    },
    openai: {
      name: 'OpenAI',
      placeholder: 'sk-...',
      description: 'OpenAI API key for GPT models'
    },
    anthropic: {
      name: 'Anthropic',
      placeholder: 'sk-ant-...',
      description: 'Anthropic API key for Claude models'
    }
  };

  // Clear form when modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setApiKey('');
      setServiceName('');
      setMessage({ text: '', type: '' });
    }
  }, [isOpen]);

  // Validate API key as user types
  useEffect(() => {
    if (apiKey.trim()) {
      const validation = secureStorage.validateApiKey(apiKey, currentService);
      if (validation.valid) {
        setMessage({ text: 'Valid API key format', type: 'success' });
      } else {
        setMessage({ text: 'Invalid API key format', type: 'error' });
      }
    } else {
      setMessage({ text: '', type: '' });
    }
  }, [apiKey, currentService]);

  const handleSave = async () => {
    if (!apiKey.trim()) {
      setMessage({ text: 'Please enter an API key', type: 'error' });
      return;
    }

    const result = await actions.saveApiKey(currentService, apiKey, serviceName || null);
    
    if (result.success) {
      setMessage({ text: result.message, type: 'success' });
      setApiKey('');
      setServiceName('');
      setTimeout(() => setMessage({ text: '', type: '' }), 3000);
    } else {
      setMessage({ text: result.error, type: 'error' });
    }
  };

  const handleTest = async () => {
    if (!apiKey.trim()) {
      setMessage({ text: 'Please enter an API key to test', type: 'error' });
      return;
    }

    setIsValidating(true);
    setMessage({ text: 'Testing connection...', type: 'info' });

    const result = await actions.testApiKey(apiKey, currentService);
    
    if (result.success) {
      setMessage({ text: 'Connection successful!', type: 'success' });
    } else {
      setMessage({ text: `Connection failed: ${result.error || 'Please check your key'}`, type: 'error' });
    }
    
    setIsValidating(false);
  };

  const handleDelete = (keyId, keyName) => {
    if (window.confirm(`Are you sure you want to delete "${keyName}"?`)) {
      try {
        actions.removeApiKey(keyId);
        setMessage({ text: 'API key deleted', type: 'success' });
        setTimeout(() => setMessage({ text: '', type: '' }), 3000);
      } catch (error) {
        setMessage({ text: 'Failed to delete key: ' + error.message, type: 'error' });
      }
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'Enter' && apiKey.trim()) {
      handleSave();
    }
  };

  const stats = secureStorage.getStorageStats();

  if (!isOpen) return null;

  return (
    <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-container" onKeyDown={handleKeyDown}>
        <div className="modal-header">
          <h2 className="modal-title">Secure API Key Management</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>
        
        <div className="modal-content">
          {/* Service Tabs */}
          <div className="api-tabs">
            {Object.entries(services).map(([key, service]) => (
              <button
                key={key}
                className={`api-tab ${currentService === key ? 'active' : ''}`}
                onClick={() => setCurrentService(key)}
              >
                {service.name}
              </button>
            ))}
          </div>

          {/* API Key Form */}
          <div className="api-content">
            <div className="service-description">
              {services[currentService].description}
            </div>
            
            <div className="form-group">
              <label className="form-label">API Key</label>
              <div className="form-input-group">
                <input
                  type={showKey ? 'text' : 'password'}
                  className={`form-input ${message.type === 'success' ? 'valid' : message.type === 'error' ? 'invalid' : ''}`}
                  placeholder={services[currentService].placeholder}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  disabled={isValidating}
                />
                <button
                  className="form-toggle"
                  onClick={() => setShowKey(!showKey)}
                  type="button"
                >
                  {showKey ? '👁️‍🗨️' : '👁️'}
                </button>
              </div>
            </div>
            
            <div className="form-group">
              <label className="form-label">Service Name (Optional)</label>
              <input
                type="text"
                className="form-input"
                placeholder={`e.g., My ${services[currentService].name} Key`}
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                disabled={isValidating}
              />
            </div>

            <div className="form-actions">
              <button 
                className="ai-btn primary" 
                onClick={handleSave}
                disabled={!apiKey.trim() || isValidating}
              >
                <span className="btn-text">SECURE KEY</span>
              </button>
              <button 
                className="ai-btn secondary" 
                onClick={handleTest}
                disabled={!apiKey.trim() || isValidating}
              >
                <span className="btn-text">
                  {isValidating ? 'TESTING...' : 'TEST CONNECTION'}
                </span>
              </button>
            </div>
          </div>

          {/* Message Display */}
          {message.text && (
            <div className={`api-message ${message.type}`}>
              {message.text}
            </div>
          )}

          {/* Storage Stats */}
          <div className="api-status">
            <div className={`status-indicator ${stats.totalKeys > 0 ? 'active' : ''}`}></div>
            <span className="status-text">
              {stats.totalKeys > 0 ? `${stats.totalKeys} key${stats.totalKeys > 1 ? 's' : ''} secured` : 'No keys stored'}
            </span>
          </div>

          {/* Stored Keys List */}
          {apiKeys.length > 0 && (
            <div className="stored-keys">
              <h4>Stored Keys</h4>
              <div className="keys-list">
                {apiKeys.map((key) => (
                  <div key={key.id} className="key-item">
                    <div className="key-info">
                      <div className="key-name">{key.name}</div>
                      <div className="key-meta">
                        {services[key.service]?.name || key.service} • {new Date(key.created).toLocaleDateString()}
                      </div>
                    </div>
                    <div className="key-actions">
                      <button 
                        className="key-btn"
                        onClick={() => {
                          setCurrentService(key.service);
                          setApiKey(key.key);
                          setServiceName(key.name);
                        }}
                      >
                        Edit
                      </button>
                      <button 
                        className="key-btn danger"
                        onClick={() => handleDelete(key.id, key.name)}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default ApiKeyModal;
