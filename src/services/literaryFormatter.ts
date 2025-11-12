/**
 * AI Literary Formatter - Transforms translated text into publication-quality books
 * Uses Gemini AI to identify literary elements and apply professional formatting
 */

interface LiteraryElement {
  type: 'title' | 'chapter' | 'section' | 'paragraph' | 'dialogue' | 'emphasis' | 'quote';
  text: string;
  level?: number; // For headings/chapters
  style?: string; // Additional styling hints
}

interface BookMetadata {
  title: string;
  author: string;
  translator: string;
  language: string;
  genre: string;
}

class LiteraryFormatterService {
  private geminiApiKey: string = '';

  /**
   * Set the Gemini API key for AI formatting
   */
  setApiKey(apiKey: string): void {
    this.geminiApiKey = apiKey;
  }

  /**
   * Transform translated text into a literary masterpiece
   */
  async formatAsLiteraryMasterpiece(
    translatedText: string, 
    metadata: BookMetadata,
    onProgress?: (progress: number, stage: string) => void
  ): Promise<{ success: boolean; html?: string; error?: string }> {
    try {
      if (!this.geminiApiKey) {
        throw new Error('Gemini API key required for AI literary formatting');
      }

      onProgress?.(10, 'Analyzing literary structure with AI...');
      
      // Step 1: Use Gemini to analyze and categorize text elements
      const literaryAnalysis = await this.analyzeWithGemini(translatedText);
      
      onProgress?.(40, 'Applying professional typography...');
      
      // Step 2: Parse the analysis and create structured elements
      const literaryElements = this.parseLiteraryAnalysis(literaryAnalysis);
      
      // Validate we haven't lost text
      this.validateTextPreservation(translatedText, literaryElements);
      
      onProgress?.(70, 'Generating publication-quality layout...');
      
      // Step 3: Generate beautiful HTML with professional styling
      const html = this.generatePublicationHTML(literaryElements, metadata);
      
      onProgress?.(100, 'Literary masterpiece complete!');
      
      return { success: true, html };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Literary formatting failed';
      console.error('Literary formatting error:', error);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Use Gemini AI to analyze text structure and identify literary elements
   */
  private async analyzeWithGemini(text: string): Promise<string> {
    const prompt = `You are a text formatter. Your ONLY job is to add structural tags to existing text.

RULES:
1. Return EVERY SINGLE WORD from the input text
2. Do NOT add any commentary, explanations, or new text
3. Do NOT mention AI, translation, or agents
4. Only add these structural tags:
   - [TITLE] before main titles
   - [CHAPTER:X] before chapter headings (where X is the chapter number)
   - [SECTION] before subheadings
   - [PARAGRAPH] before regular paragraphs
   - [DIALOGUE] before quoted speech
   - [EMPHASIS] before text that should be emphasized

EXAMPLE:
Input: "The Great Adventure Chapter 1 It was a dark night. 'Help me!' she cried."
Output: "[TITLE]The Great Adventure\n[CHAPTER:1]Chapter 1\n[PARAGRAPH]It was a dark night.\n[DIALOGUE]'Help me!' she cried."

Now format this text (return ALL the original text with only structural tags added):
${text}`;

    try {
      const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': this.geminiApiKey
        },
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: prompt
            }]
          }],
          generationConfig: {
            temperature: 0.1, // Very low temperature for precise formatting
            maxOutputTokens: Math.max(8000, text.length * 1.5), // Ensure enough tokens for full text
            candidateCount: 1
          }
        })
      });

      if (!response.ok) {
        throw new Error(`Gemini API error: ${response.status}`);
      }

      const result = await response.json();
      return result.candidates?.[0]?.content?.parts?.[0]?.text || text;
      
    } catch (error) {
      console.warn('Gemini analysis failed, using fallback formatting:', error);
      return this.applyFallbackFormatting(text);
    }
  }

  /**
   * Fallback formatting if AI analysis fails
   */
  private applyFallbackFormatting(text: string): string {
    // Split into paragraphs and format each one
    const paragraphs = text.split(/\n\s*\n/);
    let formatted = '';
    
    for (let i = 0; i < paragraphs.length; i++) {
      const paragraph = paragraphs[i]?.trim();
      if (!paragraph) continue;
      
      // Detect different types of content
      if (paragraph.match(/^(Chapter \d+|Chapter [IVX]+|CHAPTER \d+|第\d+章|Глава \d+|Capítulo \d+|Chapitre \d+)/i)) {
        formatted += `[CHAPTER:${paragraph}]${paragraph}\n\n`;
      } else if (paragraph.match(/^[A-Z][A-Z\s]{10,}$/) && i === 0) {
        formatted += `[TITLE]${paragraph}\n\n`;
      } else if (paragraph.match(/^["'«„"']/)) {
        formatted += `[DIALOGUE]${paragraph}\n\n`;
      } else if (paragraph.match(/^\s*\*.*\*\s*$|^\s*_.*_\s*$/)) {
        formatted += `[EMPHASIS]${paragraph}\n\n`;
      } else if (paragraph.length > 20) {
        formatted += `[PARAGRAPH]${paragraph}\n\n`;
      } else if (paragraph.trim()) {
        formatted += `[PARAGRAPH]${paragraph}\n\n`;
      }
    }
    
    return formatted;
  }

  /**
   * Validate that no text is lost during processing
   */
  private validateTextPreservation(original: string, processed: LiteraryElement[]): void {
    const processedText = processed.map(el => el.text).join(' ').replace(/\s+/g, ' ').trim();
    const originalText = original.replace(/\s+/g, ' ').trim();
    
    // If we've lost more than 10% of text, log a warning
    const textLossRatio = (originalText.length - processedText.length) / originalText.length;
    if (textLossRatio > 0.1) {
      console.warn(`Warning: ${Math.round(textLossRatio * 100)}% of text may have been lost during literary formatting`);
    }
  }

  /**
   * Parse AI analysis into structured literary elements
   */
  private parseLiteraryAnalysis(analysis: string): LiteraryElement[] {
    const elements: LiteraryElement[] = [];
    const lines = analysis.split('\n');
    
    for (const line of lines) {
      const trimmedLine = line.trim();
      if (!trimmedLine) continue;
      
      // Parse different element types
      if (trimmedLine.startsWith('[TITLE]')) {
        elements.push({
          type: 'title',
          text: trimmedLine.replace('[TITLE]', '').trim()
        });
      } else if (trimmedLine.startsWith('[CHAPTER:')) {
        const chapterMatch = trimmedLine.match(/\[CHAPTER:([^\]]+)\](.*)/);
        if (chapterMatch) {
          elements.push({
            type: 'chapter',
            text: (chapterMatch[2]?.trim() || chapterMatch[1] || '').trim(),
            level: 1
          });
        }
      } else if (trimmedLine.match(/^(Chapter \d+|Chapter [IVX]+|CHAPTER \d+)/i)) {
        // Also detect chapters that weren't tagged
        elements.push({
          type: 'chapter',
          text: trimmedLine,
          level: 1
        });
      } else if (trimmedLine.startsWith('[SECTION]')) {
        elements.push({
          type: 'section',
          text: trimmedLine.replace('[SECTION]', '').trim(),
          level: 2
        });
      } else if (trimmedLine.startsWith('[DIALOGUE]')) {
        elements.push({
          type: 'dialogue',
          text: trimmedLine.replace('[DIALOGUE]', '').trim()
        });
      } else if (trimmedLine.startsWith('[EMPHASIS]')) {
        elements.push({
          type: 'emphasis',
          text: trimmedLine.replace('[EMPHASIS]', '').trim()
        });
      } else if (trimmedLine.startsWith('[QUOTE]')) {
        elements.push({
          type: 'quote',
          text: trimmedLine.replace('[QUOTE]', '').trim()
        });
      } else if (trimmedLine.startsWith('[PARAGRAPH]')) {
        elements.push({
          type: 'paragraph',
          text: trimmedLine.replace('[PARAGRAPH]', '').trim()
        });
      } else if (trimmedLine.length > 10 && !trimmedLine.startsWith('[')) {
        // Regular text that wasn't tagged
        elements.push({
          type: 'paragraph',
          text: trimmedLine
        });
      }
    }
    
    return elements;
  }

  /**
   * Generate publication-quality HTML with professional typography
   */
  private generatePublicationHTML(elements: LiteraryElement[], metadata: BookMetadata): string {
    const bookCSS = this.generateBookCSS();
    
    // First pass to collect chapters for table of contents
    const chapters: { number: number; title: string }[] = [];
    let chapterNumber = 0;
    
    for (const element of elements) {
      if (element.type === 'chapter') {
        chapterNumber++;
        chapters.push({ number: chapterNumber, title: element.text });
      }
    }

    let htmlContent = `
<!DOCTYPE html>
<html lang="${metadata.language}">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${metadata.title}</title>
    <style>
        ${bookCSS}
    </style>
</head>
<body class="book-layout">
    <!-- Title Page -->
    <div class="title-page">
        <div class="title-content">
            <h1 class="book-title">${metadata.title}</h1>
            <h2 class="book-author">by Pankaj Whahane</h2>
        </div>
    </div>
    
    <!-- Table of Contents -->
    ${chapters.length > 1 ? `
    <div class="table-of-contents">
        <h2 class="toc-title">विषयसूची / Table of Contents</h2>
        <div class="toc-list">
            ${chapters.map(ch => `
                <div class="toc-item">
                    <span class="toc-number">अध्याय ${ch.number}</span>
                    <span class="toc-title-text">${ch.title}</span>
                </div>
            `).join('')}
        </div>
    </div>
    ` : ''}
    
    <!-- Book Content -->
    <div class="book-content">`;

    let chapterCount = 0;
    
    for (const element of elements) {
      switch (element.type) {
        case 'title':
          htmlContent += `<h1 class="content-title">${element.text}</h1>\n`;
          break;
          
        case 'chapter':
          chapterCount++;
          htmlContent += `
            <div class="chapter-break"></div>
            <div class="chapter">
                <div class="chapter-number">Chapter ${chapterCount}</div>
                <h2 class="chapter-title">${element.text}</h2>
            </div>\n`;
          break;
          
        case 'section':
          htmlContent += `<h3 class="section-title">${element.text}</h3>\n`;
          break;
          
        case 'dialogue':
          htmlContent += `<p class="dialogue">${element.text}</p>\n`;
          break;
          
        case 'emphasis':
          htmlContent += `<p class="emphasis">${element.text}</p>\n`;
          break;
          
        case 'quote':
          htmlContent += `<blockquote class="literary-quote">${element.text}</blockquote>\n`;
          break;
          
        case 'paragraph':
        default:
          if (element.text.trim()) {
            htmlContent += `<p class="body-text">${element.text}</p>\n`;
          }
          break;
      }
    }
    
    htmlContent += `
    </div>
</body>
</html>`;

    return htmlContent;
  }

  /**
   * Generate professional book CSS for print-quality output
   */
  private generateBookCSS(): string {
    return `
        /* Vivid Literary Styling */
        @import url('https://fonts.googleapis.com/css2?family=Crimson+Text:ital,wght@0,400;0,600;1,400&family=Playfair+Display:wght@400;700;900&family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400&display=swap');
        
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }
        
        body.book-layout {
            font-family: 'Crimson Text', Georgia, serif;
            font-size: 16pt;
            line-height: 1.6;
            color: #2c3e50;
            background: #ffffff;
            max-width: 210mm; /* A4 width */
            margin: 0 auto;
            padding: 0;
        }
        
        /* Title Page Styling */
        .title-page {
            height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            text-align: center;
            page-break-after: always;
            background: #f8f9fa;
            color: #2c3e50;
        }
        
        .book-title {
            font-family: 'Crimson Text', serif;
            font-size: 3rem;
            font-weight: 600;
            color: #2c3e50;
            margin-bottom: 2rem;
            letter-spacing: normal;
            line-height: 1.2;
        }
        
        .book-author {
            font-family: 'Crimson Text', serif;
            font-size: 1.5rem;
            font-weight: 400;
            color: #2c3e50;
            margin-bottom: 1rem;
            font-style: normal;
        }
        
        /* Table of Contents Styling */
        .table-of-contents {
            padding: 3rem 2rem;
            page-break-after: always;
            background: #ffffff;
            margin: 2rem auto;
            max-width: 180mm;
            border: 1px solid #e2e8f0;
        }
        
        .toc-title {
            font-family: 'Crimson Text', serif;
            font-size: 2rem;
            font-weight: 600;
            color: #2c3e50;
            text-align: center;
            margin-bottom: 2rem;
            padding-bottom: 1rem;
            border-bottom: 1px solid #e2e8f0;
        }
        
        .toc-list {
            display: flex;
            flex-direction: column;
            gap: 0.8rem;
        }
        
        .toc-item {
            display: flex;
            align-items: center;
            padding: 0.8rem 1rem;
            background: #ffffff;
            border-bottom: 1px dotted #e2e8f0;
        }
        
        .toc-number {
            font-family: 'Crimson Text', serif;
            font-size: 1rem;
            font-weight: 500;
            color: #2c3e50;
            min-width: 100px;
            margin-right: 1rem;
        }
        
        .toc-title-text {
            font-size: 1rem;
            color: #2c3e50;
            flex: 1;
            line-height: 1.4;
        }
        
        /* Book Content Layout */
        .book-content {
            padding: 3rem 2rem;
            max-width: 180mm;
            margin: 0 auto;
            background: #ffffff;
        }
        
        /* Chapter Styling */
        .chapter-break {
            page-break-before: always;
            height: 4rem;
        }
        
        .chapter {
            text-align: center;
            margin-bottom: 3rem;
            padding: 2rem 1rem;
            background: #ffffff;
            border-bottom: 2px solid #e2e8f0;
        }
        
        .chapter-number {
            font-family: 'Crimson Text', serif;
            font-size: 1rem;
            font-weight: 500;
            color: #2c3e50;
            text-transform: none;
            letter-spacing: normal;
            margin-bottom: 0.5rem;
        }
        
        .chapter-title {
            font-family: 'Crimson Text', serif;
            font-size: 1.5rem;
            font-weight: 600;
            color: #2c3e50;
            margin-bottom: 0;
            line-height: 1.3;
        }
        
        /* Content Typography */
        .content-title {
            font-family: 'Crimson Text', serif;
            font-size: 1.5rem;
            font-weight: 600;
            color: #2c3e50;
            text-align: center;
            margin: 2rem 0 1rem 0;
        }
        
        .section-title {
            font-family: 'Crimson Text', serif;
            font-size: 1.2rem;
            font-weight: 600;
            color: #2c3e50;
            margin: 1.5rem 0 1rem 0;
            text-align: left;
            padding: 0;
            background: none;
            border: none;
            box-shadow: none;
        }
        
        .body-text {
            margin-bottom: 1rem;
            text-align: justify;
            text-indent: 1.5rem;
            orphans: 3;
            widows: 3;
            font-size: 1rem;
            line-height: 1.6;
            color: #2c3e50;
            padding: 0;
            font-family: 'Crimson Text', serif;
        }
        
        .body-text:first-of-type,
        .chapter + .body-text,
        .section-title + .body-text {
            text-indent: 0;
            font-weight: 500;
        }
        
        /* Dialogue Styling */
        .dialogue {
            margin: 1rem 0;
            padding: 0.5rem 1rem;
            font-style: italic;
            position: relative;
            background: none;
            border: none;
            color: #2c3e50;
            font-weight: normal;
            font-size: 1rem;
            font-family: 'Crimson Text', serif;
            text-indent: 1.5rem;
        }
        
        .dialogue::before {
            content: '';
        }
        
        /* Emphasis and Quotes */
        .emphasis {
            font-weight: 600;
            margin: 1rem 0;
            text-align: justify;
            font-size: 1rem;
            color: #2c3e50;
            font-family: 'Crimson Text', serif;
            padding: 0;
            border: none;
            background: none;
            text-indent: 1.5rem;
        }
        
        .literary-quote {
            margin: 1rem 0;
            padding: 0.5rem 1rem;
            font-style: italic;
            font-size: 1rem;
            border-left: 2px solid #e2e8f0;
            background: none;
            position: relative;
            border-radius: 0;
            box-shadow: none;
            color: #2c3e50;
            font-family: 'Crimson Text', serif;
        }
        
        .literary-quote::before {
            content: '';
        }
        
        /* Footer */
        .book-footer {
            text-align: center;
            padding: 2rem;
            margin-top: 4rem;
            border-top: 1px solid #ecf0f1;
        }
        
        .translation-credit {
            font-size: 0.9rem;
            color: #7f8c8d;
            line-height: 1.4;
        }
        
        /* Print Optimization */
        @media print {
            body {
                font-size: 11pt;
                margin: 0;
            }
            
            .title-page {
                height: 100vh;
            }
            
            .chapter-break {
                page-break-before: always;
            }
            
            .book-content {
                padding: 2rem 1.5rem;
            }
            
            .body-text {
                orphans: 3;
                widows: 3;
            }
        }
        
        /* Mobile Optimization */
        @media (max-width: 768px) {
            body.book-layout {
                font-size: 18px; /* Larger base font for mobile */
                line-height: 1.6;
                padding: 0 1rem;
                max-width: 100%;
            }
            
            .book-title {
                font-size: 2.5rem;
                margin-bottom: 1.5rem;
            }
            
            .book-author {
                font-size: 1.3rem;
            }
            
            .book-content {
                padding: 2rem 1rem;
            }
            
            .chapter-title {
                font-size: 1.3rem;
                margin-bottom: 1rem;
            }
            
            .chapter-number {
                font-size: 0.9rem;
            }
            
            .content-title {
                font-size: 1.3rem;
            }
            
            .section-title {
                font-size: 1.1rem;
                padding: 0;
            }
            
            .body-text {
                font-size: 1.1rem;
                line-height: 1.6;
                margin-bottom: 1rem;
                text-indent: 1rem;
            }
            
            .dialogue {
                padding: 0.5rem;
                margin: 1rem 0;
                font-size: 1.1rem;
                text-indent: 1rem;
            }
            
            .emphasis {
                font-size: 1.1rem;
                padding: 0;
                text-indent: 1rem;
            }
            
            .literary-quote {
                padding: 0.5rem 1rem;
                margin: 1rem 0;
                font-size: 1.1rem;
            }
            
            .table-of-contents {
                padding: 1.5rem 1rem;
                margin: 1rem;
            }
            
            .toc-title {
                font-size: 1.5rem;
                margin-bottom: 1.5rem;
            }
            
            .toc-item {
                flex-direction: row;
                align-items: center;
                padding: 0.8rem;
            }
            
            .toc-number {
                font-size: 1rem;
                min-width: 80px;
                margin-right: 1rem;
            }
            
            .toc-title-text {
                font-size: 1rem;
            }
        }
        
        /* Print Styles */
        @media print {
            body.book-layout {
                background: white;
                color: black;
                max-width: 100%;
                margin: 0;
                padding: 0;
            }
            
            .title-page {
                background: white;
                color: black;
            }
            
            .book-title {
                color: black;
            }
            
            .chapter {
                background: white;
                color: black;
                box-shadow: none;
            }
            
            .chapter-title {
                color: black;
            }
            
            .dialogue {
                background: #f5f5f5;
                box-shadow: none;
            }
            
            .literary-quote {
                background: #f9f9f9;
                box-shadow: none;
            }
            
            .emphasis {
                color: black;
                background-color: #f0f0f0;
            }
            
            .table-of-contents {
                background: white;
                border: 1px solid black;
            }
            
            .toc-title {
                color: black;
                border-bottom-color: black;
            }
            
            .toc-item {
                background: white;
                border-bottom: 1px dotted black;
            }
            
            .toc-number, .toc-title-text {
                color: black;
            }
            
            .dialogue, .emphasis, .literary-quote {
                background: none;
                border: none;
                color: black;
            }
            
            .chapter {
                background: white;
                border-bottom: 1px solid black;
            }
        }
                text-transform: uppercase;
                letter-spacing: 0.05em;
                border-left: 4px solid #d4af37;
                padding-left: 1rem;
                background: rgba(212, 175, 55, 0.1);
                padding: 0.5rem 0 0.5rem 1rem;
                margin: 2rem 0 1.5rem 0;
            }
            
            .section-title {
                font-size: 1.3rem;
                margin: 1.5rem 0 1rem 0;
                color: #8B4513;
                font-weight: 600;
                border-bottom: 1px solid #d4af37;
                padding-bottom: 0.3rem;
            }
            
            .body-text {
                font-size: 16px;
                line-height: 1.6;
                margin-bottom: 1rem;
                text-align: left; /* Left align on mobile for better readability */
            }
            
            .chapter-break {
                height: 4rem; /* Smaller break on mobile */
            }
            
            .title-page {
                height: auto;
                min-height: 100vh;
                padding: 2rem 1rem;
            }
        }
        
        @media (max-width: 480px) {
            body.book-layout {
                font-size: 15px;
            }
            
            .book-title {
                font-size: 1.8rem;
            }
            
            .chapter-title {
                font-size: 1.5rem;
            }
            
            .book-content {
                padding: 1rem 0.5rem;
            }
        }
    `;
  }
}

export default new LiteraryFormatterService();