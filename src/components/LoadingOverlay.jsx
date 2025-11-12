import React from 'react';

const LoadingOverlay = ({ 
  isVisible, 
  text = 'Loading...', 
  subText = '', 
  progress = null,
  stage = '',
  showSpinner = true 
}) => {
  if (!isVisible) return null;

  return (
    <div className="loading-overlay">
      <div className="loading-content">
        {showSpinner && <div className="loading-spinner"></div>}
        
        <div className="loading-text">{text}</div>
        
        {subText && (
          <div className="loading-subtext">{subText}</div>
        )}
        
        {stage && (
          <div className="loading-stage">
            <span className="stage-label">Current Stage:</span> {stage}
          </div>
        )}
        
        {progress !== null && (
          <div className="loading-progress">
            <div className="progress-bar-container">
              <div 
                className="progress-bar-fill" 
                style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
              />
            </div>
            <div className="progress-percentage">{Math.round(progress)}%</div>
          </div>
        )}
        
        <div className="loading-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  );
};

export default LoadingOverlay;
