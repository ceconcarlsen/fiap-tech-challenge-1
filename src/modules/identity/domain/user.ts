export interface UserProps {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
}

/** Back-office user (attendant/manager) allowed to use the administrative APIs. */
export class User {
  constructor(private readonly props: UserProps) {}

  get id(): string {
    return this.props.id;
  }

  get name(): string {
    return this.props.name;
  }

  get email(): string {
    return this.props.email;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }
}
