/**
 * Optimized PDF Translation Service with Worker Support
 * Handles PDF text extraction, AI translation, and PDF generation
 * Uses web workers for performance and lazy loading for optimization
 */

import type { 
  TranslationResult, 
  AIService, 
  ApiKey, 
  ApiResponse,
  AIServiceConfig 
} from '@/types';
import workerManager from './workerManager';
import literaryFormatter from './literaryFormatter';

// Lazy load heavy dependencies
const loadPDFLib = () => import('pdf-lib');

class OptimizedTranslationService {
  private supportedServices: Record<AIService, AIServiceConfig> = {
    gemini: {
      endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
      headers: (key: string) => ({ 
        'Content-Type': 'application/json',
        'x-goog-api-key': key 
      }),
      buildRequest: (text: string, targetLang: string, sourceLang?: string) => ({
        contents: [{
          parts: [{
            text: `Translate the following text from ${sourceLang || 'auto-detected language'} to ${targetLang}. Return ONLY the translated text without any additional explanation or formatting:\n\n${text}`
          }]
        }]
      }),
      extractResponse: (response: any) => response.candidates?.[0]?.content?.parts?.[0]?.text,
      testEndpoint: 'https://generativelanguage.googleapis.com/v1beta/models'
    },
    openai: {
      endpoint: 'https://api.openai.com/v1/chat/completions',
      headers: (key: string) => ({ 
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      }),
      buildRequest: (text: string, targetLang: string, sourceLang?: string) => ({
        model: 'gpt-4o-mini', // Use cheaper, faster model for translation
        messages: [{
          role: 'user',
          content: `Translate the following text from ${sourceLang || 'auto-detected language'} to ${targetLang}. Return ONLY the translated text without any additional explanation:\n\n${text}`
        }],
        temperature: 0.1, // Lower temperature for more consistent translations
        max_tokens: Math.min(4000, text.length * 2) // Estimate output length
      }),
      extractResponse: (response: any) => response.choices?.[0]?.message?.content,
      testEndpoint: 'https://api.openai.com/v1/models'
    },
    anthropic: {
      endpoint: 'https://api.anthropic.com/v1/messages',
      headers: (key: string) => ({ 
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01'
      }),
      buildRequest: (text: string, targetLang: string, sourceLang?: string) => ({
        model: 'claude-3-haiku-20240307', // Fastest Claude model
        max_tokens: Math.min(4000, text.length * 2),
        messages: [{
          role: 'user',
          content: `Translate the following text from ${sourceLang || 'auto-detected language'} to ${targetLang}. Return ONLY the translated text:\n\n${text}`
        }]
      }),
      extractResponse: (response: any) => response.content?.[0]?.text,
      testEndpoint: 'https://api.anthropic.com/v1/messages'
    }
  };

  /**
   * Extract text from PDF using proper local setup
   */
  async extractTextFromPDF(file: File): Promise<{ success: boolean; text?: string; pages?: number; error?: string }> {
    try {
      // Emit progress event
      this.emitProgress('extraction', 0, 'Starting PDF text extraction...');

      // Use main thread with proper worker setup
      const result = await this.extractTextMainThread(file);

      this.emitProgress('extraction', 100, 'Text extraction complete');
      return { success: true, text: result.text, pages: result.pages };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown extraction error';
      console.error('PDF extraction error:', error);
      return { success: false, error: 'Failed to extract text from PDF: ' + errorMessage };
    }
  }

  /**
   * Extract text from PDF with proper local worker setup
   */
  private async extractTextMainThread(file: File): Promise<{ text: string; pages: number }> {
    // Lazy load PDF.js
    const pdfjsLib = await import('pdfjs-dist');
    
    // Set up worker with local path
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
    const numPages = pdf.numPages;
    let fullText = '';

    for (let i = 1; i <= numPages; i++) {
      this.emitProgress('extraction', Math.round((i / numPages) * 100), `Extracting text from page ${i} of ${numPages}`);

      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      
      // Use the same formatting-aware extraction as the worker
      const pageText = this.extractFormattedTextFromItems(textContent.items);
      
      fullText += pageText + '\n\n';

      // Yield control to prevent UI blocking
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    return { text: fullText.trim(), pages: numPages };
  }

  /**
   * Translate text using AI service with intelligent chunking
   */
  async translateText(
    text: string, 
    targetLang: string, 
    apiKey: ApiKey,
    sourceLang?: string
  ): Promise<{ success: boolean; translatedText?: string; error?: string }> {
    try {
      const service = this.supportedServices[apiKey.service];
      if (!service) {
        return { success: false, error: `Unsupported service: ${apiKey.service}` };
      }

      // Calculate optimal chunk size based on service
      const maxChunkSize = this.getOptimalChunkSize(apiKey.service, text.length);
      
      // Chunk text using worker if needed
      let chunks: string[];
      if (text.length > maxChunkSize) {
        this.emitProgress('translation', 0, 'Preparing text for translation...');
        chunks = await workerManager.chunkText(text, maxChunkSize);
      } else {
        chunks = [text];
      }

      const translatedChunks: string[] = [];
      const totalChunks = chunks.length;

      for (let i = 0; i < totalChunks; i++) {
        const chunk = chunks[i];
        const progress = Math.round(((i + 1) / totalChunks) * 100);
        
        this.emitProgress('translation', progress, `Translating chunk ${i + 1} of ${totalChunks}...`);

        const translatedChunk = await this.translateChunk(chunk, targetLang, apiKey, sourceLang ?? 'auto');
        if (!translatedChunk.success) {
          return { success: false, error: translatedChunk.error || 'Translation chunk failed' };
        }

        translatedChunks.push(translatedChunk.text || '');

        // Add delay between chunks to respect rate limits
        if (i < totalChunks - 1) {
          await this.delay(this.getRateLimitDelay(apiKey.service));
        }
      }

      const finalTranslatedText = translatedChunks.join('\n\n');
      this.emitProgress('translation', 100, 'Translation complete');
      
      return { success: true, translatedText: finalTranslatedText };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown translation error';
      console.error('Translation error:', error);
      return { success: false, error: 'Translation failed: ' + errorMessage };
    }
  }

  /**
   * Translate a single chunk of text
   */
  private async translateChunk(
    text: string,
    targetLang: string, 
    apiKey: ApiKey,
    sourceLang?: string
  ): Promise<{ success: boolean; text?: string; error?: string }> {
    const service = this.supportedServices[apiKey.service];
    const requestBody = service.buildRequest(text, targetLang, sourceLang);
    
    try {
      const response = await fetch(service.endpoint, {
        method: 'POST',
        headers: service.headers(apiKey.key),
        body: JSON.stringify(requestBody)
      });

      if (!response.ok) {
        const errorText = await response.text();
        return { 
          success: false, 
          error: `API error (${response.status}): ${errorText}` 
        };
      }

      const data = await response.json();
      const translatedText = service.extractResponse(data);

      if (!translatedText) {
        return { 
          success: false, 
          error: 'No translated text received from API' 
        };
      }

      return { success: true, text: translatedText.trim() };

    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Network error' 
      };
    }
  }

  /**
   * Generate translated PDF with optimized memory usage
   */
  async generateTranslatedPDF(
    originalFileName: string,
    translatedText: string
  ): Promise<{ success: boolean; blob?: Blob; filename?: string; error?: string }> {
    try {
      this.emitProgress('generation', 0, 'Creating translated PDF...');

      // Lazy load PDF-lib and fontkit
      const { PDFDocument, rgb } = await loadPDFLib();
      const fontkit = await import('@pdf-lib/fontkit');

      const pdfDoc = await PDFDocument.create();
      pdfDoc.registerFontkit(fontkit.default);
      
      // Use a web font that supports Unicode characters
      let font;
      try {
        // Try to fetch and embed Noto Sans font for Unicode support
        const fontResponse = await fetch('https://fonts.gstatic.com/s/notosans/v36/o-0IIpQlx3QUlC5A4PNb4j5Ba_2c7A.ttf');
        if (fontResponse.ok) {
          const fontBytes = await fontResponse.arrayBuffer();
          font = await pdfDoc.embedFont(fontBytes);
        } else {
          throw new Error('Font fetch failed');
        }
      } catch (fontError) {
        // Fallback: Create a simple text representation that handles Unicode
        console.warn('Unicode font loading failed, using text fallback:', fontError);
        return this.generateSimpleTextPDF(originalFileName, translatedText);
      }
      
      const fontSize = 12;
      const lineHeight = fontSize * 1.2;
      const margin = 50;
      const pageWidth = 595.28; // A4 width in points
      const pageHeight = 841.89; // A4 height in points
      const maxWidth = pageWidth - 2 * margin;
      const maxLinesPerPage = Math.floor((pageHeight - 2 * margin) / lineHeight);

      // Parse formatted text and create styled content
      const formattedContent = this.parseFormattedText(translatedText, font, maxWidth, fontSize);

      // Create pages and add formatted text
      const totalLines = formattedContent.length;
      let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
      let yPosition = pageHeight - margin;
      let lineCount = 0;

      for (let i = 0; i < totalLines; i++) {
        const lineItem = formattedContent[i];
        if (!lineItem || !lineItem.text.trim()) {
          // Handle empty lines (spacing)
          yPosition -= lineItem ? lineItem.fontSize : fontSize;
          continue;
        }
        
        const progress = Math.round(((i + 1) / totalLines) * 100);
        
        if (i % 10 === 0) { // Update progress every 10 lines
          this.emitProgress('generation', progress, `Writing line ${i + 1} of ${totalLines}...`);
        }

        // Calculate dynamic line height based on font size
        const dynamicLineHeight = lineItem.fontSize * 1.2;

        // Check if we need a new page
        if (yPosition - dynamicLineHeight < margin) {
          currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
          yPosition = pageHeight - margin;
          lineCount = 0;
        }

        // Draw text with appropriate formatting
        try {
          currentPage.drawText(lineItem.text, {
            x: margin,
            y: yPosition,
            size: lineItem.fontSize,
            font, // Note: PDF-lib doesn't support bold/italic with embedded fonts easily
            color: rgb(0, 0, 0)
          });

          // Add visual indicators for formatting that can't be rendered
          if (lineItem.isBold || lineItem.isHeading > 0) {
            // Draw text again slightly offset to simulate bold
            currentPage.drawText(lineItem.text, {
              x: margin + 0.3,
              y: yPosition,
              size: lineItem.fontSize,
              font,
              color: rgb(0, 0, 0)
            });
          }
        } catch (fontError) {
          console.warn('Font rendering error:', fontError);
          // Fallback to simple text
          currentPage.drawText(lineItem.text, {
            x: margin,
            y: yPosition,
            size: fontSize,
            font,
            color: rgb(0, 0, 0)
          });
        }

        yPosition -= dynamicLineHeight;
        lineCount++;
      }

      this.emitProgress('generation', 90, 'Finalizing PDF...');

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      
      const filename = originalFileName.replace(/\.pdf$/i, '_translated.pdf');

      this.emitProgress('generation', 100, 'PDF generation complete');
      
      return { success: true, blob, filename };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown PDF generation error';
      console.error('PDF generation error:', error);
      return { success: false, error: 'Failed to generate PDF: ' + errorMessage };
    }
  }

  /**
   * Extract text with formatting information preserved (copied from worker)
   */
  private extractFormattedTextFromItems(items: any[]): string {
    if (!items || items.length === 0) return '';

    const textBlocks: Array<{
      text: string;
      fontSize: number;
      fontName: string;
      isBold: boolean;
      isItalic: boolean;
      x: number;
      y: number;
      width: number;
      height: number;
    }> = [];

    // Analyze each text item for formatting
    for (const item of items) {
      if (!item.str || item.str.trim() === '') continue;

      // Extract formatting information from PDF.js text item
      const fontSize = item.height || 12;
      const fontName = item.fontName || '';
      
      // Debug: Log font information for the first few items
      if (textBlocks.length < 5) {
        console.log('PDF Text Item Debug:', {
          text: item.str,
          fontSize: fontSize,
          fontName: fontName,
          height: item.height,
          transform: item.transform,
          hasFont: !!item.fontName
        });
      }
      
      const isBold = fontName.toLowerCase().includes('bold') || 
                     fontName.toLowerCase().includes('black') ||
                     fontName.toLowerCase().includes('heavy') ||
                     fontName.toLowerCase().includes('medium') ||
                     (item.fontName && item.fontName.includes('Bold'));
      const isItalic = fontName.toLowerCase().includes('italic') || 
                       fontName.toLowerCase().includes('oblique');

      textBlocks.push({
        text: item.str,
        fontSize: Math.round(fontSize),
        fontName: fontName,
        isBold: isBold,
        isItalic: isItalic,
        x: item.transform ? item.transform[4] : 0,
        y: item.transform ? item.transform[5] : 0,
        width: item.width || 0,
        height: item.height || 0
      });
    }

    // Sort by Y position (top to bottom), then X position (left to right)
    textBlocks.sort((a, b) => {
      const yDiff = Math.abs(a.y - b.y);
      if (yDiff > 5) { // Different lines (5pt tolerance)
        return b.y - a.y; // Higher Y first (PDF coordinates are bottom-up)
      }
      return a.x - b.x; // Same line, left to right
    });

    // Group text blocks into lines and apply formatting
    const lines: string[] = [];
    let currentLine: typeof textBlocks = [];
    let lastY = -1;

    for (const block of textBlocks) {
      const yDiff = lastY >= 0 ? Math.abs(block.y - lastY) : 0;
      
      if (yDiff > 5 && currentLine.length > 0) { // New line
        lines.push(this.formatTextLineFromBlocks(currentLine));
        currentLine = [block];
      } else {
        currentLine.push(block);
      }
      lastY = block.y;
    }

    // Don't forget the last line
    if (currentLine.length > 0) {
      lines.push(this.formatTextLineFromBlocks(currentLine));
    }

    // Post-process to combine lines into proper paragraphs
    const result = this.combineIntoProperParagraphs(lines);
    console.log('Formatted text result:', result.substring(0, 500) + (result.length > 500 ? '...' : ''));
    return result;
  }

  /**
   * Combine individual lines into proper paragraphs by analyzing content patterns
   */
  private combineIntoProperParagraphs(lines: string[]): string {
    if (lines.length === 0) return '';

    const paragraphs: string[] = [];
    let currentParagraph = '';
    let lastLineWasHeading = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]?.trim();
      if (!line) continue;

      // Check if this line is a heading
      const isHeading = line.startsWith('#') || line.startsWith('**') && line.endsWith('**');
      
      // Check if this line ends with punctuation (likely end of sentence/paragraph)
      const endsWithPunctuation = /[.!?।॥।]$/.test(line.replace(/\*+$/, ''));
      
      // Check if next line starts a new concept (capital letter, heading, or significant formatting)
      const nextLine = lines[i + 1]?.trim() || '';
      const nextIsNewConcept = nextLine.startsWith('#') || 
                               nextLine.startsWith('**') ||
                               /^[A-Z\u0900-\u097F]/.test(nextLine); // Capital letter or Devanagari

      // Determine if we should start a new paragraph
      const shouldStartNewParagraph = isHeading || 
                                      lastLineWasHeading ||
                                      (endsWithPunctuation && nextIsNewConcept) ||
                                      (currentParagraph.length > 200 && endsWithPunctuation);

      if (shouldStartNewParagraph && currentParagraph) {
        // Finish current paragraph
        paragraphs.push(currentParagraph.trim());
        currentParagraph = line;
      } else {
        // Continue current paragraph
        if (currentParagraph) {
          // Add space between lines unless the current line starts with formatting
          const needsSpace = !line.startsWith('**') || !currentParagraph.endsWith('**');
          currentParagraph += (needsSpace ? ' ' : '') + line;
        } else {
          currentParagraph = line;
        }
      }

      lastLineWasHeading = isHeading;
    }

    // Don't forget the last paragraph
    if (currentParagraph.trim()) {
      paragraphs.push(currentParagraph.trim());
    }

    // Join paragraphs with double line breaks for proper spacing
    return paragraphs.filter(p => p.length > 0).join('\n\n');
  }

  /**
   * Format a line of text blocks, applying markdown-style formatting
   */
  private formatTextLineFromBlocks(blocks: Array<{
    text: string;
    fontSize: number;
    fontName: string;
    isBold: boolean;
    isItalic: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
  }>): string {
    if (blocks.length === 0) return '';

    // Determine if this line is likely a heading based on font size
    const avgFontSize = blocks.reduce((sum, b) => sum + b.fontSize, 0) / blocks.length;
    const maxFontSize = Math.max(...blocks.map(b => b.fontSize));
    const hasLargeFonts = maxFontSize > 14 || avgFontSize > 13;
    const mostlyBold = blocks.filter(b => b.isBold).length > blocks.length / 2;

    let lineText = '';
    let currentFormatting = { bold: false, italic: false };

    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];
      if (!block) continue; // Skip if undefined
      const nextBlock = blocks[i + 1];

      // Apply formatting markers
      if (block.isBold !== currentFormatting.bold) {
        lineText += block.isBold ? '**' : '**';
        currentFormatting.bold = block.isBold;
      }
      if (block.isItalic !== currentFormatting.italic) {
        lineText += block.isItalic ? '*' : '*';
        currentFormatting.italic = block.isItalic;
      }

      // Add the text
      lineText += block.text;

      // Add space if needed (check gap to next block)
      if (nextBlock) {
        const gap = nextBlock.x - (block.x + block.width);
        if (gap > 3) { // Significant gap
          lineText += ' ';
        }
      }
    }

    // Close any open formatting
    if (currentFormatting.italic) lineText += '*';
    if (currentFormatting.bold) lineText += '**';

    // Apply heading markers for large/bold text
    if (hasLargeFonts && mostlyBold) {
      if (maxFontSize > 20) {
        lineText = '# ' + lineText; // H1
      } else if (maxFontSize > 16) {
        lineText = '## ' + lineText; // H2
      } else {
        lineText = '### ' + lineText; // H3
      }
    }

    return lineText;
  }

  /**
   * Parse markdown-formatted text and create styled content for PDF
   */
  private parseFormattedText(text: string, font: any, maxWidth: number, baseFontSize: number): Array<{
    text: string;
    fontSize: number;
    isBold: boolean;
    isItalic: boolean;
    isHeading: number; // 0 = normal, 1 = H1, 2 = H2, 3 = H3
  }> {
    const lines = text.split('\n');
    const formattedLines: Array<{
      text: string;
      fontSize: number;
      isBold: boolean;
      isItalic: boolean;
      isHeading: number;
    }> = [];

    for (const line of lines) {
      let cleanText = line;
      let isBold = false;
      let isItalic = false;
      let headingLevel = 0;

      // Parse heading markers
      if (cleanText.startsWith('# ')) {
        headingLevel = 1;
        cleanText = cleanText.substring(2);
      } else if (cleanText.startsWith('## ')) {
        headingLevel = 2;
        cleanText = cleanText.substring(3);
      } else if (cleanText.startsWith('### ')) {
        headingLevel = 3;
        cleanText = cleanText.substring(4);
      }

      // Parse bold markers (simplified - assumes consistent formatting per line)
      if (cleanText.includes('**')) {
        isBold = true;
        cleanText = cleanText.replace(/\*\*/g, '');
      }

      // Parse italic markers
      if (cleanText.includes('*')) {
        isItalic = true;
        cleanText = cleanText.replace(/\*/g, '');
      }

      // Calculate font size based on heading level
      let fontSize = baseFontSize;
      if (headingLevel === 1) fontSize = baseFontSize * 2;
      else if (headingLevel === 2) fontSize = baseFontSize * 1.5;
      else if (headingLevel === 3) fontSize = baseFontSize * 1.25;

      // Split long lines to fit page width
      const words = cleanText.split(' ');
      let currentLine = '';

      for (const word of words) {
        const testLine = currentLine + (currentLine ? ' ' : '') + word;
        const testWidth = font.widthOfTextAtSize(testLine, fontSize);
        
        if (testWidth > maxWidth && currentLine) {
          formattedLines.push({
            text: currentLine,
            fontSize,
            isBold,
            isItalic,
            isHeading: headingLevel
          });
          currentLine = word;
        } else {
          currentLine = testLine;
        }
      }
      
      if (currentLine) {
        formattedLines.push({
          text: currentLine,
          fontSize,
          isBold,
          isItalic,
          isHeading: headingLevel
        });
      }

      // Add extra spacing after headings
      if (headingLevel > 0) {
        formattedLines.push({
          text: '',
          fontSize: baseFontSize / 2,
          isBold: false,
          isItalic: false,
          isHeading: 0
        });
      }
    }

    return formattedLines;
  }

  /**
   * Fallback method for generating PDF with basic Unicode support
   * Creates a simple text-based PDF that can handle Unicode characters
   */
  private async generateSimpleTextPDF(
    originalFileName: string,
    translatedText: string
  ): Promise<{ success: boolean; blob?: Blob; filename?: string; error?: string }> {
    try {
      // Create a simple HTML-to-PDF approach using browser's print functionality
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="UTF-8">
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; padding: 20px; line-height: 1.5; }
            .content { max-width: 800px; margin: 0 auto; white-space: pre-wrap; }
          </style>
        </head>
        <body>
          <div class="content">${translatedText.replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
        </body>
        </html>
      `;
      
      const blob = new Blob([htmlContent], { type: 'text/html; charset=utf-8' });
      const filename = originalFileName.replace(/\.pdf$/i, '_translated.html');
      
      return { 
        success: true, 
        blob, 
        filename,
        error: 'Generated as HTML due to Unicode font limitations. Please print to PDF from your browser for best results.'
      };
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown fallback generation error';
      console.error('Fallback PDF generation error:', error);
      return { success: false, error: 'Failed to generate translated document: ' + errorMessage };
    }
  }

  /**
   * Create a literary masterpiece from translated PDF
   */
  async createLiteraryMasterpiece(
    file: File,
    sourceLang: string | undefined,
    targetLang: string,
    apiKey: ApiKey,
    bookMetadata?: {
      title?: string;
      author?: string;
      genre?: string;
    }
  ): Promise<TranslationResult & { literaryHtml?: string }> {
    try {
      // First, perform standard translation
      const translationResult = await this.translatePDF(file, sourceLang, targetLang, apiKey);
      
      if (!translationResult.success || !translationResult.translatedText) {
        return translationResult;
      }

      this.emitProgress('formatting', 0, 'Creating literary masterpiece...');

      // Set up the literary formatter with the API key
      if (apiKey.service === 'gemini') {
        literaryFormatter.setApiKey(apiKey.key);
      } else {
        return {
          ...translationResult,
          error: 'Literary formatting requires Gemini API for AI enhancement'
        };
      }

      // Extract book metadata from filename if not provided
      const metadata = {
        title: bookMetadata?.title || file.name.replace('.pdf', '').replace(/[-_]/g, ' '),
        author: 'Pankaj Whahane',
        translator: 'Pankaj Whahane',
        language: targetLang,
        genre: bookMetadata?.genre || 'Literature'
      };

      // Transform into literary masterpiece
      const formattingResult = await literaryFormatter.formatAsLiteraryMasterpiece(
        translationResult.translatedText,
        metadata,
        (progress, stage) => this.emitProgress('formatting', progress, stage)
      );

      if (!formattingResult.success) {
        return {
          ...translationResult,
          error: `Literary formatting failed: ${formattingResult.error}`
        };
      }

      // Create downloadable HTML file
      const htmlBlob = new Blob([formattingResult.html!], { type: 'text/html; charset=utf-8' });
      const filename = file.name.replace(/\.pdf$/i, '_literary_masterpiece.html');

      this.emitProgress('formatting', 100, 'Literary masterpiece complete!');

      return {
        ...translationResult,
        literaryHtml: formattingResult.html,
        blob: htmlBlob,
        filename: filename
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Literary masterpiece creation failed';
      console.error('Literary masterpiece error:', error);
      return {
        success: false,
        error: errorMessage
      };
    }
  }

  /**
   * Complete PDF translation workflow
   */
  async translatePDF(
    file: File,
    sourceLang: string | undefined,
    targetLang: string,
    apiKey: ApiKey
  ): Promise<TranslationResult> {
    try {
      // Step 1: Extract text
      const extractionResult = await this.extractTextFromPDF(file);
      if (!extractionResult.success) {
        return { success: false, error: extractionResult.error || 'Extraction failed' };
      }

      const originalText = extractionResult.text!;

      // Step 2: Translate text
      const translationResult = await this.translateText(
        originalText,
        targetLang,
        apiKey,
        sourceLang
      );

      if (!translationResult.success) {
        return { success: false, error: translationResult.error || 'Translation failed' };
      }

      const translatedText = translationResult.translatedText!;

      // Step 3: Generate PDF
      const pdfResult = await this.generateTranslatedPDF(file.name, translatedText);
      if (!pdfResult.success) {
        return { success: false, error: pdfResult.error || 'PDF generation failed' };
      }

      return {
        success: true,
        originalText,
        translatedText,
        ...(pdfResult.blob && { blob: pdfResult.blob }),
        ...(pdfResult.filename && { filename: pdfResult.filename }),
        ...(pdfResult.blob && { pdfUrl: URL.createObjectURL(pdfResult.blob) })
      };

    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Translation workflow failed';
      console.error('Translation workflow error:', error);
      return { success: false, error: errorMessage };
    }
  }

  /**
   * Test API key connectivity
   */
  async testApiKey(apiKey: string, service: AIService): Promise<ApiResponse> {
    try {
      const serviceConfig = this.supportedServices[service];
      if (!serviceConfig.testEndpoint) {
        return { success: false, error: 'Test endpoint not configured for this service' };
      }

      const response = await fetch(serviceConfig.testEndpoint, {
        method: 'GET',
        headers: serviceConfig.headers(apiKey)
      });

      if (response.status === 401 || response.status === 403) {
        return { success: false, error: 'Invalid API key or insufficient permissions' };
      }

      if (!response.ok) {
        return { success: false, error: `API test failed with status ${response.status}` };
      }

      return { success: true, message: 'API key is valid and working' };

    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Network error during API test' 
      };
    }
  }

  /**
   * Get optimal chunk size based on service limits
   */
  private getOptimalChunkSize(service: AIService, textLength: number): number {
    const baseLimits = {
      gemini: 30000,    // Gemini has higher context limits
      openai: 8000,     // GPT-4 context limit consideration
      anthropic: 8000   // Claude Haiku limit
    };

    const baseLimit = baseLimits[service];
    
    // Adjust based on text length to optimize for fewer chunks
    if (textLength < baseLimit * 2) {
      return baseLimit;
    }
    
    return Math.floor(baseLimit * 0.8); // Leave room for prompt overhead
  }

  /**
   * Get rate limit delay based on service
   */
  private getRateLimitDelay(service: AIService): number {
    const delays = {
      gemini: 100,     // Google is generally faster
      openai: 200,     // OpenAI has moderate rate limits
      anthropic: 500   // Anthropic is more conservative
    };

    return delays[service];
  }

  /**
   * Emit progress events for UI updates
   */
  private emitProgress(stage: string, progress: number, message: string): void {
    const event = new CustomEvent('translationProgress', {
      detail: { stage, progress, message }
    });
    window.dispatchEvent(event);
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    workerManager.cleanup();
  }
}

// Export singleton instance
export default new OptimizedTranslationService();