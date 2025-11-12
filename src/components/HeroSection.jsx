import React, { useEffect, useRef } from 'react';
import { useAppContext } from '../context/AppContext';

const HeroSection = () => {
  const { actions } = useAppContext();
  const titleRef = useRef(null);
  const particlesRef = useRef(null);

  const scrollToSection = (sectionId) => {
    const element = document.getElementById(sectionId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    // Create floating particles
    if (particlesRef.current) {
      const container = particlesRef.current;
      
      // Clear existing particles
      container.innerHTML = '';
      
      for (let i = 0; i < 20; i++) {
        const particle = document.createElement('div');
        particle.className = 'floating-particle';
        particle.style.cssText = `
          position: absolute;
          width: ${Math.random() * 4 + 1}px;
          height: ${Math.random() * 4 + 1}px;
          background: rgba(212, 175, 55, ${Math.random() * 0.5 + 0.2});
          border-radius: 50%;
          left: ${Math.random() * 100}%;
          top: ${Math.random() * 100}%;
          animation: float ${Math.random() * 20 + 10}s linear infinite;
        `;
        container.appendChild(particle);
      }
    }

    // Add mouse parallax effect
    const handleMouseMove = (e) => {
      if (titleRef.current) {
        const rect = titleRef.current.getBoundingClientRect();
        const x = e.clientX - rect.left - rect.width / 2;
        const y = e.clientY - rect.top - rect.height / 2;
        
        const moveX = (x / rect.width) * 10;
        const moveY = (y / rect.height) * 10;
        
        titleRef.current.style.transform = `translate(${moveX}px, ${moveY}px)`;
      }
    };

    document.addEventListener('mousemove', handleMouseMove);
    
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
    };
  }, []);

  return (
    <section id="experience" className="hero-section">
      <div className="hero-glow"></div>
      <div className="hero-particles" ref={particlesRef}></div>
      <div className="hero-content" ref={titleRef}>
        <h1 className="hero-title">AI LANGUAGE<br/>TRANSLATION<br/>AGENT</h1>
        <p className="hero-subtitle">Intelligent multilingual document processing powered by AI</p>
        <div className="hero-cta">
          <button 
            className="ai-btn primary" 
            onClick={() => scrollToSection('translation')}
          >
            <span className="btn-text">BEGIN EXPERIENCE</span>
            <span className="btn-shimmer"></span>
          </button>
          <button 
            className="ai-btn secondary" 
            onClick={actions.showApiModal}
          >
            <span className="btn-text">SECURE SETUP</span>
          </button>
        </div>
      </div>
      <div className="scroll-indicator">
        <div className="scroll-text">DISCOVER</div>
        <div className="scroll-arrow"></div>
      </div>
    </section>
  );
};

export default HeroSection;
