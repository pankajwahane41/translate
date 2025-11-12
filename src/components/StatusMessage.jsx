import React from 'react';

const StatusMessage = ({ 
  isVisible, 
  type = 'info', 
  title, 
  message, 
  showSpinner = false 
}) => {
  if (!isVisible) return null;

  const getIcon = () => {
    switch (type) {
      case 'success': return '✅';
      case 'error': return '❌';
      case 'warning': return '⚠️';
      case 'info': 
      default: return 'ℹ️';
    }
  };

  const getClassName = () => {
    return `status-message status-${type}`;
  };

  return (
    <div className={getClassName()}>
      <div className="status-content">
        {showSpinner ? (
          <div className="status-spinner">
            <div className="spinner"></div>
          </div>
        ) : (
          <div className="status-icon">{getIcon()}</div>
        )}
        
        <div className="status-text">
          {title && <h4 className="status-title">{title}</h4>}
          <p className="status-message">{message}</p>
        </div>
      </div>
    </div>
  );
};

export default StatusMessage;