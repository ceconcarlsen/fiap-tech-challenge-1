/**
 * Domain errors. They know nothing about HTTP: mapping to status codes is done
 * by the interface layer (DomainExceptionFilter).
 */
export abstract class DomainError extends Error {
  protected constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** Invalid input data (e.g. CPF with a wrong check digit, malformed license plate). */
export class ValidationError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

/** A business rule was violated (e.g. a status transition that is not allowed). */
export class BusinessRuleError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

/** The requested resource does not exist. */
export class NotFoundError extends DomainError {
  constructor(resource: string, identifier: string) {
    super(`${resource} not found: ${identifier}`);
  }
}

/** Conflict with the current state (e.g. duplicated document, concurrent stock update). */
export class ConflictError extends DomainError {
  constructor(message: string) {
    super(message);
  }
}

/** Missing or invalid credentials. */
export class UnauthorizedError extends DomainError {
  constructor(message = 'Invalid credentials') {
    super(message);
  }
}
