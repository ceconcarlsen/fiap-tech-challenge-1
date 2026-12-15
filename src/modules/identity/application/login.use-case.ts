import { Injectable } from '@nestjs/common';
import { UnauthorizedError } from '../../../shared/domain/errors';
import { UserRepository } from '../domain/user.repository';
import { PasswordHasher, TokenService } from './ports';

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginOutput {
  accessToken: string;
  tokenType: 'Bearer';
}

@Injectable()
export class LoginUseCase {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async execute({ email, password }: LoginInput): Promise<LoginOutput> {
    const user = await this.users.findByEmail(email.trim().toLowerCase());
    // Same error for unknown e-mail and wrong password: do not reveal which one failed.
    if (!user || !(await this.hasher.compare(password, user.passwordHash))) {
      throw new UnauthorizedError();
    }
    const accessToken = await this.tokens.sign({ sub: user.id, email: user.email });
    return { accessToken, tokenType: 'Bearer' };
  }
}
