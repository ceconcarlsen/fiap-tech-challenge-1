import { UnauthorizedError } from '../../../shared/domain/errors';
import { User } from '../domain/user';
import { UserRepository } from '../domain/user.repository';
import { LoginUseCase } from './login.use-case';
import { AccessTokenPayload, PasswordHasher, TokenService } from './ports';

class InMemoryUserRepository extends UserRepository {
  constructor(private readonly users: User[]) {
    super();
  }
  async findByEmail(email: string): Promise<User | null> {
    return this.users.find((u) => u.email === email) ?? null;
  }
}

class FakeHasher extends PasswordHasher {
  async hash(plain: string): Promise<string> {
    return `hashed:${plain}`;
  }
  async compare(plain: string, hash: string): Promise<boolean> {
    return hash === `hashed:${plain}`;
  }
}

class FakeTokenService extends TokenService {
  signed: AccessTokenPayload[] = [];
  async sign(payload: AccessTokenPayload): Promise<string> {
    this.signed.push(payload);
    return 'token';
  }
}

describe('LoginUseCase', () => {
  const user = new User({
    id: 'u1',
    name: 'Admin',
    email: 'admin@oficina.com',
    passwordHash: 'hashed:secret',
  });
  let tokens: FakeTokenService;
  let useCase: LoginUseCase;

  beforeEach(() => {
    tokens = new FakeTokenService();
    useCase = new LoginUseCase(new InMemoryUserRepository([user]), new FakeHasher(), tokens);
  });

  it('issues a bearer token for valid credentials (e-mail is normalized)', async () => {
    const result = await useCase.execute({ email: ' Admin@Oficina.com ', password: 'secret' });
    expect(result).toEqual({ accessToken: 'token', tokenType: 'Bearer' });
    expect(tokens.signed).toEqual([{ sub: 'u1', email: 'admin@oficina.com' }]);
    expect(user.name).toBe('Admin');
  });

  it('rejects a wrong password', async () => {
    await expect(
      useCase.execute({ email: 'admin@oficina.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it('rejects an unknown e-mail with the same error', async () => {
    await expect(
      useCase.execute({ email: 'nobody@oficina.com', password: 'secret' }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });
});
