import React from 'react';
import { useAppContext } from '../context/AppContext';

const Navigation = () => {
  const { actions } = useAppContext();
  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <nav className="nav-bar">
      <div className="nav-container">
        <div className="nav-brand">AI TRANSLATION AGENT</div>
        <div className="nav-menu">
          <button 
            className="nav-link" 
            onClick={() => scrollToSection('experience')}
          >
            Experience
          </button>
          <button 
            className="nav-link" 
            onClick={() => scrollToSection('translation')}
          >
            Translation
          </button>
          <button 
            className="nav-link" 
            onClick={() => scrollToSection('security')}
          >
            Security
          </button>
          <button 
            className="nav-api-btn" 
            onClick={actions.showApiModal}
          >
            API Keys
          </button>
        </div>
      </div>
    </nav>
  );
};

export default Navigation;
