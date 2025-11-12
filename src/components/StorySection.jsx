import React from 'react';

const StorySection = () => {
  const storyCards = [
    {
      title: "Cinematic Interface",
      description: "Immersive film-inspired design with dramatic lighting, parallax effects, and smooth animations that transport you into a cinematic world."
    },
    {
      title: "Secure Translation",
      description: "Advanced AI translation powered by Gemini, OpenAI, and Anthropic, with your API keys encrypted and stored locally. Complete privacy with enterprise-grade security."
    },
    {
      title: "Seamless Workflow",
      description: "Upload PDFs, translate content with real AI processing, and download results with a fluid, intuitive interface designed for maximum productivity."
    }
  ];

  return (
    <section className="story-section">
      <div className="section-container">
        <h2 className="section-title">The Experience</h2>
        <div className="story-grid">
          {storyCards.map((card, index) => (
            <div 
              key={index}
              className="story-card" 
              data-aos="fade-up" 
              data-aos-delay={index * 200}
            >
              <div className="card-glow"></div>
              <h3 className="card-title">{card.title}</h3>
              <p className="card-description">{card.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default StorySection;
