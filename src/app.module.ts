import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IdentityModule } from './modules/identity/identity.module';
import { RegistryModule } from './modules/registry/registry.module';
import { SharedModule } from './shared/infrastructure/shared.module';

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true }), SharedModule, IdentityModule, RegistryModule],
})
export class AppModule {}
