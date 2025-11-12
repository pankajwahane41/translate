import React from 'react';

const SecuritySection = () => {
  const securityFeatures = [
    {
      icon: "🔒",
      title: "Local Encryption",
      description: "Your API keys are encrypted using advanced algorithms and stored locally in your browser. No data is ever transmitted to our servers."
    },
    {
      icon: "🛡️",
      title: "Privacy First",
      description: "Complete privacy with client-side processing. Your documents and API keys remain on your device at all times."
    },
    {
      icon: "⚡",
      title: "Real Translation",
      description: "Powered by actual AI APIs from Gemini, OpenAI, and Anthropic. Extract text from PDFs, translate with AI, and generate new PDFs."
    }
  ];

  return (
    <section id="security" className="security-section">
      <div className="section-container">
        <h2 className="section-title">Security & Features</h2>
        <div className="security-grid">
          {securityFeatures.map((feature, index) => (
            <div key={index} className="security-card">
              <div className="security-icon">{feature.icon}</div>
              <h3 className="security-title">{feature.title}</h3>
              <p className="security-description">{feature.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default SecuritySection;
