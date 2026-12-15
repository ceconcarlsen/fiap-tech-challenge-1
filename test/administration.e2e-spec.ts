import { ADMIN, startTestApp, TestContext } from './support/test-app';

describe('Authentication and administration (integration)', () => {
  let ctx: TestContext;
  let auth: { Authorization: string };

  beforeAll(async () => {
    ctx = await startTestApp();
    auth = { Authorization: `Bearer ${await ctx.token()}` };
  });

  afterAll(async () => {
    await ctx?.close();
  });

  describe('JWT', () => {
    it('rejects admin routes without a token', async () => {
      await ctx.http().get('/api/admin/customers').expect(401);
    });

    it('rejects an invalid token', async () => {
      await ctx
        .http()
        .get('/api/admin/customers')
        .set({ Authorization: 'Bearer not-a-jwt' })
        .expect(401);
    });

    it('rejects wrong credentials', async () => {
      await ctx
        .http()
        .post('/api/auth/login')
        .send({ email: ADMIN.email, password: 'wrong-password' })
        .expect(401);
    });

    it('keeps the health check public', async () => {
      const res = await ctx.http().get('/api/health').expect(200);
      expect(res.body).toEqual({ status: 'ok', database: 'up' });
    });
  });

  describe('customers and vehicles', () => {
    it('validates CPF/CNPJ', async () => {
      const res = await ctx
        .http()
        .post('/api/admin/customers')
        .set(auth)
        .send({ name: 'Inválido', document: '123.456.789-00' })
        .expect(400);
      expect(res.body.error).toBe('ValidationError');
    });

    it('creates customers, refuses duplicates and protects referenced records', async () => {
      const customer = await ctx
        .http()
        .post('/api/admin/customers')
        .set(auth)
        .send({ name: 'Empresa X', document: '11.222.333/0001-81', email: 'contato@x.com' })
        .expect(201);
      expect(customer.body.documentType).toBe('CNPJ');

      await ctx
        .http()
        .post('/api/admin/customers')
        .set(auth)
        .send({ name: 'Duplicada', document: '11222333000181' })
        .expect(409);

      await ctx
        .http()
        .post('/api/admin/vehicles')
        .set(auth)
        .send({
          customerId: customer.body.id,
          licensePlate: 'abc-1234',
          brand: 'Fiat',
          model: 'Uno',
          year: 2010,
        })
        .expect(201);

      await ctx
        .http()
        .post('/api/admin/vehicles')
        .set(auth)
        .send({
          customerId: customer.body.id,
          licensePlate: 'ABC12',
          brand: 'Fiat',
          model: 'Uno',
          year: 2010,
        })
        .expect(400);

      // customer still owns a vehicle: foreign key is translated to 409
      await ctx.http().delete(`/api/admin/customers/${customer.body.id}`).set(auth).expect(409);

      const vehicles = await ctx
        .http()
        .get(`/api/admin/vehicles?customerId=${customer.body.id}`)
        .set(auth)
        .expect(200);
      expect(vehicles.body).toHaveLength(1);
      expect(vehicles.body[0].licensePlate).toBe('ABC1234');
    });
  });

  describe('catalog and stock', () => {
    it('manages parts, stock entries and low stock alerts', async () => {
      const part = await ctx
        .http()
        .post('/api/admin/parts')
        .set(auth)
        .send({
          sku: 'filtro-ar',
          name: 'Filtro de ar',
          type: 'PART',
          price: 59.9,
          stockQuantity: 2,
          minimumStock: 2,
        })
        .expect(201);
      expect(part.body.sku).toBe('FILTRO-AR');
      expect(part.body.belowMinimum).toBe(true);

      const low = await ctx.http().get('/api/admin/parts?belowMinimum=true').set(auth).expect(200);
      expect(low.body.map((p: { sku: string }) => p.sku)).toContain('FILTRO-AR');

      const restocked = await ctx
        .http()
        .post(`/api/admin/parts/${part.body.id}/stock-entries`)
        .set(auth)
        .send({ quantity: 10 })
        .expect(200);
      expect(restocked.body.stockQuantity).toBe(12);
      expect(restocked.body.belowMinimum).toBe(false);
    });

    it('manages services', async () => {
      const service = await ctx
        .http()
        .post('/api/admin/services')
        .set(auth)
        .send({ name: 'Higienização do ar', price: 90, estimatedMinutes: 30 })
        .expect(201);
      await ctx
        .http()
        .put(`/api/admin/services/${service.body.id}`)
        .set(auth)
        .send({ name: 'Higienização do ar', price: 95, active: false })
        .expect(200);
      const active = await ctx
        .http()
        .get('/api/admin/services?onlyActive=true')
        .set(auth)
        .expect(200);
      expect(active.body.map((s: { id: string }) => s.id)).not.toContain(service.body.id);
    });
  });
});
