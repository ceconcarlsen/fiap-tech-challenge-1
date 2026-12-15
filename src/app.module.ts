import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogModule } from './modules/catalog/catalog.module';
import { IdentityModule } from './modules/identity/identity.module';
import { RegistryModule } from './modules/registry/registry.module';
import { ServiceOrderModule } from './modules/service-order/service-order.module';
import { SharedModule } from './shared/infrastructure/shared.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    SharedModule,
    IdentityModule,
    RegistryModule,
    CatalogModule,
    ServiceOrderModule,
  ],
})
export class AppModule {}
