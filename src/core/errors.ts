export class MemoryEngineError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MemoryEngineError';
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class IngestionError extends MemoryEngineError {
  constructor(message: string, public readonly details?: any) {
    super(message);
    this.name = 'IngestionError';
  }
}

export class EmbeddingError extends MemoryEngineError {
  constructor(message: string, public readonly provider: string, public readonly cause?: any) {
    super(`[EmbeddingProvider: ${provider}] ${message}`);
    this.name = 'EmbeddingError';
  }
}

export class StorageError extends MemoryEngineError {
  constructor(message: string, public readonly operation: string, public readonly cause?: any) {
    super(`[Storage: ${operation}] ${message}`);
    this.name = 'StorageError';
  }
}

export class ValidationError extends MemoryEngineError {
  constructor(message: string, public readonly field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}
