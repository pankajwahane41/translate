/**
 * Worker Manager - Handles web worker communication and lifecycle
 * Provides clean API for PDF processing with automatic cleanup
 */

interface WorkerMessage {
  id: string;
  type: string;
  payload: any;
}

interface WorkerResponse {
  id: string;
  type: 'SUCCESS' | 'ERROR' | 'PROGRESS';
  payload: any;
}

type ProgressCallback = (progress: number, stage: string, details?: any) => void;
type SuccessCallback = (result: any) => void;
type ErrorCallback = (error: string) => void;

class WorkerManager {
  private worker: Worker | null = null;
  private messageHandlers = new Map<string, {
    onProgress?: ProgressCallback;
    onSuccess?: SuccessCallback;
    onError?: ErrorCallback;
  }>();
  private messageIdCounter = 0;

  constructor() {
    this.initializeWorker();
  }

  /**
   * Initialize the PDF worker
   */
  private initializeWorker(): void {
    try {
      // Create worker from TypeScript file (Vite will handle compilation)
      this.worker = new Worker(
        new URL('../workers/pdfWorker.ts', import.meta.url),
        { type: 'module' }
      );

      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        this.handleWorkerMessage(event.data);
      };

      this.worker.onerror = (error) => {
        console.error('Worker error:', error);
        this.cleanup();
      };

    } catch (error) {
      console.error('Failed to initialize worker:', error);
      // Fallback: we'll handle processing on main thread
      this.worker = null;
    }
  }

  /**
   * Handle messages from worker
   */
  private handleWorkerMessage(response: WorkerResponse): void {
    const handlers = this.messageHandlers.get(response.id);
    if (!handlers) return;

    switch (response.type) {
      case 'PROGRESS':
        handlers.onProgress?.(
          response.payload.progress || 0,
          response.payload.stage || 'processing',
          response.payload
        );
        break;

      case 'SUCCESS':
        handlers.onSuccess?.(response.payload);
        this.messageHandlers.delete(response.id);
        break;

      case 'ERROR':
        handlers.onError?.(response.payload.error || 'Unknown error');
        this.messageHandlers.delete(response.id);
        break;
    }
  }

  /**
   * Generate unique message ID
   */
  private generateMessageId(): string {
    return `msg_${++this.messageIdCounter}_${Date.now()}`;
  }

  /**
   * Send message to worker with callbacks
   */
  private sendMessage(
    type: string,
    payload: any,
    callbacks: {
      onProgress?: ProgressCallback;
      onSuccess?: SuccessCallback;
      onError?: ErrorCallback;
    }
  ): string {
    const messageId = this.generateMessageId();
    
    if (!this.worker) {
      // Fallback: handle on main thread
      callbacks.onError?.('Worker not available - processing on main thread');
      return messageId;
    }

    // Store callbacks
    this.messageHandlers.set(messageId, callbacks);

    // Send message to worker
    this.worker.postMessage({
      id: messageId,
      type,
      payload
    } as WorkerMessage);

    // Set timeout for cleanup
    setTimeout(() => {
      if (this.messageHandlers.has(messageId)) {
        callbacks.onError?.('Worker operation timed out');
        this.messageHandlers.delete(messageId);
      }
    }, 300000); // 5 minute timeout

    return messageId;
  }

  /**
   * Extract text from PDF file using worker
   */
  extractTextFromPDF(
    file: File,
    onProgress?: ProgressCallback,
    onSuccess?: SuccessCallback,
    onError?: ErrorCallback
  ): Promise<{ text: string; pages: number }> {
    return new Promise((resolve, reject) => {
      const handleSuccess = (result: any) => {
        onSuccess?.(result);
        resolve(result);
      };

      const handleError = (error: string) => {
        onError?.(error);
        reject(new Error(error));
      };

      if (!this.worker) {
        // Fallback to main thread processing
        this.extractTextMainThread(file, onProgress)
          .then(handleSuccess)
          .catch(err => handleError(err.message));
        return;
      }

      file.arrayBuffer().then(arrayBuffer => {
        this.sendMessage('EXTRACT_TEXT', { arrayBuffer }, {
          ...(onProgress && { onProgress }),
          onSuccess: handleSuccess,
          onError: handleError
        });
      }).catch(err => handleError(err.message));
    });
  }

  /**
   * Chunk text for translation using worker
   */
  chunkText(
    text: string,
    chunkSize: number = 1000,
    onSuccess?: SuccessCallback,
    onError?: ErrorCallback
  ): Promise<string[]> {
    return new Promise((resolve, reject) => {
      const handleSuccess = (result: any) => {
        onSuccess?.(result);
        resolve(result.chunks || []);
      };

      const handleError = (error: string) => {
        onError?.(error);
        reject(new Error(error));
      };

      if (!this.worker) {
        // Fallback to main thread processing
        const chunks = this.chunkTextMainThread(text, chunkSize);
        handleSuccess({ chunks });
        return;
      }

      this.sendMessage('CHUNK_TEXT', { text, chunkSize }, {
        onSuccess: handleSuccess,
        onError: handleError
      });
    });
  }

  /**
   * Validate PDF file using worker
   */
  validatePDF(
    file: File,
    onSuccess?: SuccessCallback,
    onError?: ErrorCallback
  ): Promise<{ pages: number }> {
    return new Promise((resolve, reject) => {
      const handleSuccess = (result: any) => {
        onSuccess?.(result);
        resolve(result);
      };

      const handleError = (error: string) => {
        onError?.(error);
        reject(new Error(error));
      };

      if (!this.worker) {
        // Simple validation on main thread
        this.validatePDFMainThread(file)
          .then(handleSuccess)
          .catch(err => handleError(err.message));
        return;
      }

      file.arrayBuffer().then(arrayBuffer => {
        this.sendMessage('VALIDATE_PDF', { arrayBuffer }, {
          onSuccess: handleSuccess,
          onError: handleError
        });
      }).catch(err => handleError(err.message));
    });
  }

  /**
   * Fallback: Extract text on main thread with proper worker setup
   */
  private async extractTextMainThread(
    file: File,
    onProgress?: ProgressCallback
  ): Promise<{ text: string; pages: number }> {
    // Import PDF.js dynamically to avoid blocking
    const pdfjsLib = await import('pdfjs-dist');
    
    // Use local worker file
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.js';

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument(arrayBuffer).promise;
    const numPages = pdf.numPages;
    let fullText = '';

    for (let i = 1; i <= numPages; i++) {
      onProgress?.(Math.round((i / numPages) * 100), 'extraction', { pages: numPages });

      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items
        .filter((item: any) => 'str' in item)
        .map((item: any) => item.str)
        .join(' ');
      
      fullText += pageText + '\n\n';

      // Yield control to prevent UI blocking
      await new Promise(resolve => setTimeout(resolve, 10));
    }

    return { text: fullText.trim(), pages: numPages };
  }

  /**
   * Fallback: Chunk text on main thread
   */
  private chunkTextMainThread(text: string, chunkSize: number): string[] {
    // First, split by double line breaks to preserve paragraph structure
    const paragraphs = text.split('\n\n').filter(p => p.trim().length > 0);
    const chunks: string[] = [];
    let currentChunk = '';

    for (const paragraph of paragraphs) {
      const trimmedParagraph = paragraph.trim();
      
      // Check if this paragraph is a chapter/section heading (preserve these)
      const isStructural = /^(#|Chapter|CHAPTER|\*\*.*\*\*$)/i.test(trimmedParagraph);
      
      // If adding this paragraph would exceed chunk size and we have content
      // Always start new chunk for structural elements to preserve boundaries
      if ((currentChunk.length + trimmedParagraph.length > chunkSize || isStructural) && currentChunk) {
        // If current paragraph is structural, finish current chunk and start new one
        chunks.push(currentChunk.trim());
        currentChunk = trimmedParagraph;
      } else {
        // Add to current chunk with proper spacing
        currentChunk += (currentChunk ? '\n\n' : '') + trimmedParagraph;
      }
      
      // If this is a very long paragraph, split it by sentences as fallback
      if (currentChunk.length > chunkSize * 1.5) {
        const sentences = currentChunk.split(/(?<=[.!?।॥])\s+/);
        let tempChunk = '';
        
        for (const sentence of sentences) {
          if (tempChunk.length + sentence.length > chunkSize && tempChunk) {
            chunks.push(tempChunk.trim());
            tempChunk = sentence;
          } else {
            tempChunk += (tempChunk ? ' ' : '') + sentence;
          }
        }
        currentChunk = tempChunk;
      }
    }

    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    return chunks.filter(chunk => chunk.length > 0);
  }

  /**
   * Fallback: Validate PDF on main thread
   */
  private async validatePDFMainThread(file: File): Promise<{ pages: number }> {
    const arrayBuffer = await file.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);
    
    if (uint8Array.length < 4 || 
        String.fromCharCode(...uint8Array.slice(0, 4)) !== '%PDF') {
      throw new Error('Invalid PDF file: Missing PDF header');
    }

    // Basic validation - try to count pages
    const text = new TextDecoder().decode(uint8Array);
    const pageMatches = text.match(/\/Type\s*\/Page[^s]/g);
    const pages = pageMatches ? pageMatches.length : 1;

    return { pages };
  }

  /**
   * Cancel a specific operation
   */
  cancelOperation(messageId: string): void {
    this.messageHandlers.delete(messageId);
  }

  /**
   * Cancel all operations and cleanup
   */
  cleanup(): void {
    this.messageHandlers.clear();
    
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  /**
   * Check if workers are supported
   */
  isWorkerSupported(): boolean {
    return typeof Worker !== 'undefined' && this.worker !== null;
  }
}

// Export singleton instance
export default new WorkerManager();