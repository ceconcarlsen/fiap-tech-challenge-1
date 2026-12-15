/**
 * Demo data for local runs and the presentation video. Idempotent: running it again
 * does not duplicate records. The admin credentials come from ADMIN_EMAIL/ADMIN_PASSWORD.
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function seed(): Promise<void> {
  const email = (process.env.ADMIN_EMAIL ?? 'admin@oficina.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? 'Admin@123';
  await prisma.user.upsert({
    where: { email },
    update: {},
    create: { name: 'Administrador', email, passwordHash: await bcrypt.hash(password, 10) },
  });

  const maria = await prisma.customer.upsert({
    where: { document: '52998224725' },
    update: {},
    create: {
      name: 'Maria Souza',
      document: '52998224725',
      documentType: 'CPF',
      email: 'maria.souza@email.com',
      phone: '+55 11 91234-5678',
    },
  });
  await prisma.customer.upsert({
    where: { document: '11222333000181' },
    update: {},
    create: {
      name: 'Transportes Rápidos Ltda',
      document: '11222333000181',
      documentType: 'CNPJ',
      email: 'frota@transportesrapidos.com.br',
    },
  });

  await prisma.vehicle.upsert({
    where: { licensePlate: 'BRA2E19' },
    update: {},
    create: {
      licensePlate: 'BRA2E19',
      brand: 'Volkswagen',
      model: 'Gol 1.0',
      year: 2019,
      customerId: maria.id,
    },
  });

  const services = [
    {
      name: 'Troca de óleo',
      description: 'Troca do óleo do motor e do filtro',
      priceCents: 12000,
      estimatedMinutes: 40,
    },
    {
      name: 'Alinhamento',
      description: 'Alinhamento de direção',
      priceCents: 8000,
      estimatedMinutes: 30,
    },
    {
      name: 'Balanceamento',
      description: 'Balanceamento das 4 rodas',
      priceCents: 6000,
      estimatedMinutes: 30,
    },
    {
      name: 'Revisão de freios',
      description: 'Inspeção e troca de pastilhas',
      priceCents: 15000,
      estimatedMinutes: 90,
    },
    {
      name: 'Diagnóstico eletrônico',
      description: 'Leitura de falhas via scanner',
      priceCents: 10000,
      estimatedMinutes: 30,
    },
  ];
  for (const service of services) {
    await prisma.repairService.upsert({
      where: { name: service.name },
      update: {},
      create: service,
    });
  }

  const parts = [
    {
      sku: 'OLEO-5W30-1L',
      name: 'Óleo 5W30 sintético (1L)',
      type: 'SUPPLY' as const,
      priceCents: 4590,
      stockQuantity: 40,
      minimumStock: 10,
    },
    {
      sku: 'FILTRO-OLEO',
      name: 'Filtro de óleo',
      type: 'PART' as const,
      priceCents: 3500,
      stockQuantity: 15,
      minimumStock: 5,
    },
    {
      sku: 'PASTILHA-DIANT',
      name: 'Pastilha de freio dianteira (jogo)',
      type: 'PART' as const,
      priceCents: 18900,
      stockQuantity: 6,
      minimumStock: 2,
    },
    {
      sku: 'FLUIDO-FREIO',
      name: 'Fluido de freio DOT4 (500ml)',
      type: 'SUPPLY' as const,
      priceCents: 3200,
      stockQuantity: 3,
      minimumStock: 3,
    },
  ];
  for (const part of parts) {
    await prisma.part.upsert({ where: { sku: part.sku }, update: {}, create: part });
  }

  console.log(`Seed completed. Admin user: ${email}`);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
