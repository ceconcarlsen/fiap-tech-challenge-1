export abstract class PasswordHasher {
  abstract hash(plain: string): Promise<string>;
  abstract compare(plain: string, hash: string): Promise<boolean>;
}

export interface AccessTokenPayload {
  sub: string;
  email: string;
}

export abstract class TokenService {
  abstract sign(payload: AccessTokenPayload): Promise<string>;
}
