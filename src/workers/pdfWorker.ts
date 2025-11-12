/**
 * PDF Worker - Handles heavy PDF processing in a separate thread
 * Prevents UI blocking during large file processing
 */

import * as pdfjsLib from 'pdfjs-dist';

// Set up PDF.js worker with local path
pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';

interface PDFProcessingMessage {
  id: string;
  type: 'EXTRACT_TEXT' | 'CHUNK_TEXT' | 'VALIDATE_PDF';
  payload: {
    arrayBuffer?: ArrayBuffer;
    text?: string;
    chunkSize?: number;
  };
}

interface PDFProcessingResponse {
  id: string;
  type: 'SUCCESS' | 'ERROR' | 'PROGRESS';
  payload: {
    text?: string;
    chunks?: string[];
    pages?: number;
    error?: string;
    progress?: number;
    stage?: string;
  };
}

class PDFWorker {
  /**
   * Extract text with formatting information preserved
   * Analyzes font size, style, and positioning to maintain document structure
   */
  private extractFormattedText(items: any[]): string {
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
        lines.push(this.formatTextLine(currentLine));
        currentLine = [block];
      } else {
        currentLine.push(block);
      }
      lastY = block.y;
    }

    // Don't forget the last line
    if (currentLine.length > 0) {
      lines.push(this.formatTextLine(currentLine));
    }

    const result = lines.join('\n');
    console.log('Formatted text result:', result.substring(0, 500) + (result.length > 500 ? '...' : ''));
    return result;
  }

  /**
   * Format a line of text blocks, applying markdown-style formatting
   */
  private formatTextLine(blocks: Array<{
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
   * Extract text from PDF ArrayBuffer
   */
  private async extractText(arrayBuffer: ArrayBuffer, messageId: string): Promise<void> {
    try {
      const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
      const numPages = pdf.numPages;
      let fullText = '';

      for (let i = 1; i <= numPages; i++) {
        // Send progress updates
        self.postMessage({
          id: messageId,
          type: 'PROGRESS',
          payload: {
            progress: Math.round((i / numPages) * 100),
            stage: 'extraction',
            pages: numPages
          }
        } as PDFProcessingResponse);

        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        
        // Extract text with formatting information preserved
        const pageText = this.extractFormattedText(textContent.items);
        
        fullText += pageText + '\n\n';
      }

      // Send success response
      self.postMessage({
        id: messageId,
        type: 'SUCCESS',
        payload: {
          text: fullText.trim(),
          pages: numPages
        }
      } as PDFProcessingResponse);

    } catch (error) {
      self.postMessage({
        id: messageId,
        type: 'ERROR',
        payload: {
          error: error instanceof Error ? error.message : 'PDF extraction failed'
        }
      } as PDFProcessingResponse);
    }
  }

  /**
   * Chunk text for translation processing
   */
  private chunkText(text: string, chunkSize: number, messageId: string): void {
    try {
      const sentences = text.split(/[.!?]+/).filter(s => s.trim().length > 0);
      const chunks: string[] = [];
      let currentChunk = '';

      for (const sentence of sentences) {
        const trimmedSentence = sentence.trim();
        if (currentChunk.length + trimmedSentence.length > chunkSize && currentChunk) {
          chunks.push(currentChunk.trim());
          currentChunk = trimmedSentence;
        } else {
          currentChunk += (currentChunk ? '. ' : '') + trimmedSentence;
        }
      }

      if (currentChunk) {
        chunks.push(currentChunk.trim());
      }

      self.postMessage({
        id: messageId,
        type: 'SUCCESS',
        payload: {
          chunks
        }
      } as PDFProcessingResponse);

    } catch (error) {
      self.postMessage({
        id: messageId,
        type: 'ERROR',
        payload: {
          error: error instanceof Error ? error.message : 'Text chunking failed'
        }
      } as PDFProcessingResponse);
    }
  }

  /**
   * Validate PDF file structure
   */
  private async validatePDF(arrayBuffer: ArrayBuffer, messageId: string): Promise<void> {
    try {
      // Check PDF magic number
      const uint8Array = new Uint8Array(arrayBuffer);
      if (uint8Array.length < 4 || 
          String.fromCharCode(...uint8Array.slice(0, 4)) !== '%PDF') {
        throw new Error('Invalid PDF file: Missing PDF header');
      }

      // Try to load the PDF
      const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
      const numPages = pdf.numPages;

      if (numPages === 0) {
        throw new Error('Invalid PDF file: No pages found');
      }

      // Check if we can read at least the first page
      await pdf.getPage(1);

      self.postMessage({
        id: messageId,
        type: 'SUCCESS',
        payload: {
          pages: numPages
        }
      } as PDFProcessingResponse);

    } catch (error) {
      self.postMessage({
        id: messageId,
        type: 'ERROR',
        payload: {
          error: error instanceof Error ? error.message : 'PDF validation failed'
        }
      } as PDFProcessingResponse);
    }
  }
}

// Initialize worker
const worker = new PDFWorker();

// Listen for messages from main thread
self.addEventListener('message', async (event: MessageEvent<PDFProcessingMessage>) => {
  const { id, type, payload } = event.data;

  switch (type) {
    case 'EXTRACT_TEXT':
      if (payload.arrayBuffer) {
        await worker['extractText'](payload.arrayBuffer, id);
      }
      break;

    case 'CHUNK_TEXT':
      if (payload.text && payload.chunkSize) {
        worker['chunkText'](payload.text, payload.chunkSize, id);
      }
      break;

    case 'VALIDATE_PDF':
      if (payload.arrayBuffer) {
        await worker['validatePDF'](payload.arrayBuffer, id);
      }
      break;

    default:
      self.postMessage({
        id,
        type: 'ERROR',
        payload: {
          error: `Unknown message type: ${type}`
        }
      } as PDFProcessingResponse);
  }
});