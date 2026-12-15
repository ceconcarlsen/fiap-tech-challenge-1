import { startTestApp, TestContext } from './support/test-app';

const CPF = '529.982.247-25';

describe('Service order flow (integration)', () => {
  let ctx: TestContext;
  let auth: { Authorization: string };
  let serviceId: string;
  let partId: string;

  beforeAll(async () => {
    ctx = await startTestApp();
    auth = { Authorization: `Bearer ${await ctx.token()}` };

    await ctx
      .http()
      .post('/api/admin/customers')
      .set(auth)
      .send({ name: 'Maria', document: CPF })
      .expect(201);
    await ctx
      .http()
      .post('/api/admin/customers')
      .set(auth)
      .send({ name: 'João', document: '390.533.447-05' })
      .expect(201);
    serviceId = (
      await ctx
        .http()
        .post('/api/admin/services')
        .set(auth)
        .send({ name: 'Troca de óleo', price: 120 })
        .expect(201)
    ).body.id;
    partId = (
      await ctx
        .http()
        .post('/api/admin/parts')
        .set(auth)
        .send({
          sku: 'OLEO-5W30',
          name: 'Óleo 5W30 1L',
          type: 'SUPPLY',
          price: 45.5,
          stockQuantity: 10,
          minimumStock: 2,
        })
        .expect(201)
    ).body.id;
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const openOrder = async (quantity = 4, licensePlate = 'BRA2E19') =>
    (
      await ctx
        .http()
        .post('/api/admin/service-orders')
        .set(auth)
        .send({
          customerDocument: CPF,
          vehicle: { licensePlate, brand: 'VW', model: 'Gol', year: 2019 },
          services: [{ serviceId }],
          parts: [{ partId, quantity }],
        })
        .expect(201)
    ).body;

  const post = (path: string) => ctx.http().post(`/api/admin/service-orders/${path}`).set(auth);
  const stock = async (): Promise<number> =>
    (await ctx.http().get(`/api/admin/parts/${partId}`).set(auth).expect(200)).body.stockQuantity;

  it('runs the complete flow from reception to delivery', async () => {
    const order = await openOrder();
    expect(order.status).toBe('RECEIVED');
    expect(order.estimatedTotal).toBe(302);

    await post(`${order.id}/diagnosis`).expect(200);
    const quoted = await post(`${order.id}/budget`).expect(200);
    expect(quoted.body.status).toBe('AWAITING_APPROVAL');
    expect(quoted.body.budget.total).toBe(302);

    // the customer tracks and approves the budget through the public API (no JWT)
    const tracked = await ctx
      .http()
      .get(`/api/public/service-orders/${order.id}?document=52998224725`)
      .expect(200);
    expect(tracked.body.customer.name).toBe('Maria');
    expect(tracked.body.vehicle.licensePlate).toBe('BRA2E19');

    const approved = await ctx
      .http()
      .post(`/api/public/service-orders/${order.id}/budget/approval`)
      .send({ document: CPF })
      .expect(200);
    expect(approved.body.status).toBe('IN_PROGRESS');
    expect(await stock()).toBe(6);

    await post(`${order.id}/completion`).expect(200);
    const delivered = await post(`${order.id}/delivery`).expect(200);
    expect(delivered.body.history.map((h: { status: string }) => h.status)).toEqual([
      'RECEIVED',
      'IN_DIAGNOSIS',
      'AWAITING_APPROVAL',
      'IN_PROGRESS',
      'COMPLETED',
      'DELIVERED',
    ]);

    const details = await ctx
      .http()
      .get(`/api/admin/service-orders/${order.id}`)
      .set(auth)
      .expect(200);
    expect(details.body.status).toBe('DELIVERED');

    const metrics = await ctx
      .http()
      .get('/api/admin/service-orders/metrics/execution-time')
      .set(auth)
      .expect(200);
    expect(metrics.body.executedOrders).toBe(1);
    expect(metrics.body.byService[0].name).toBe('Troca de óleo');
  });

  it('enforces the status transition rules', async () => {
    const order = await openOrder(1);
    const res = await post(`${order.id}/delivery`).expect(422);
    expect(res.body.error).toBe('BusinessRuleError');
    await post(`${order.id}/budget`).expect(422); // budget before diagnosis
  });

  it('hides orders from other customers', async () => {
    const order = await openOrder(1);
    await ctx
      .http()
      .get(`/api/public/service-orders/${order.id}?document=390.533.447-05`)
      .expect(404);
    await ctx
      .http()
      .post(`/api/public/service-orders/${order.id}/budget/approval`)
      .send({ document: '390.533.447-05' })
      .expect(404);
  });

  it('rolls back the approval when the stock is no longer available (transaction)', async () => {
    const before = await stock();
    const first = await openOrder(before);
    const second = await openOrder(before, 'BRA2E19');
    for (const order of [first, second]) {
      await post(`${order.id}/diagnosis`).expect(200);
      await post(`${order.id}/budget`).expect(200);
    }

    await post(`${first.id}/budget/approval`).expect(200);
    expect(await stock()).toBe(0);

    // the second approval needs parts that are gone: nothing may be persisted
    await post(`${second.id}/budget/approval`).expect(422);
    const unchanged = await ctx
      .http()
      .get(`/api/admin/service-orders/${second.id}`)
      .set(auth)
      .expect(200);
    expect(unchanged.body.status).toBe('AWAITING_APPROVAL');
    expect(await stock()).toBe(0);
  });

  it('closes the order without execution when the budget is rejected', async () => {
    await ctx
      .http()
      .post(`/api/admin/parts/${partId}/stock-entries`)
      .set(auth)
      .send({ quantity: 5 })
      .expect(200);
    const order = await openOrder(1);
    await post(`${order.id}/diagnosis`).expect(200);
    await post(`${order.id}/budget`).expect(200);
    const rejected = await ctx
      .http()
      .post(`/api/public/service-orders/${order.id}/budget/rejection`)
      .send({ document: CPF })
      .expect(200);
    expect(rejected.body.status).toBe('COMPLETED');
    expect(rejected.body.budget.decision).toBe('REJECTED');
    expect(await stock()).toBe(5);

    const list = await ctx
      .http()
      .get('/api/admin/service-orders?status=COMPLETED')
      .set(auth)
      .expect(200);
    expect(list.body.map((o: { id: string }) => o.id)).toContain(order.id);
  });
});
