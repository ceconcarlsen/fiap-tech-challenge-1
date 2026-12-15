import { BusinessRuleError, ConflictError, NotFoundError } from '../../../shared/domain/errors';
import {
  InMemoryCustomerRepository,
  InMemoryVehicleRepository,
} from '../testing/in-memory-registry.repositories';
import { CustomerService } from './customer.service';
import { VehicleService } from './vehicle.service';

describe('Registry application services', () => {
  let customerRepo: InMemoryCustomerRepository;
  let vehicleRepo: InMemoryVehicleRepository;
  let customers: CustomerService;
  let vehicles: VehicleService;

  beforeEach(() => {
    customerRepo = new InMemoryCustomerRepository();
    vehicleRepo = new InMemoryVehicleRepository();
    customers = new CustomerService(customerRepo);
    vehicles = new VehicleService(vehicleRepo, customerRepo);
  });

  describe('CustomerService', () => {
    it('creates, finds, lists, updates and deletes a customer', async () => {
      const created = await customers.create({ name: 'Maria', document: '529.982.247-25' });

      expect((await customers.get(created.id)).name).toBe('Maria');
      expect((await customers.getByDocument('52998224725')).id).toBe(created.id);
      expect(await customers.list()).toHaveLength(1);

      const updated = await customers.update(created.id, { name: 'Maria Souza' });
      expect(updated.name).toBe('Maria Souza');

      await customers.delete(created.id);
      expect(await customers.list()).toHaveLength(0);
    });

    it('does not allow two customers with the same document', async () => {
      await customers.create({ name: 'Maria', document: '529.982.247-25' });
      await expect(
        customers.create({ name: 'Outra', document: '52998224725' }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('throws NotFound for unknown ids and documents', async () => {
      await expect(customers.get('x')).rejects.toBeInstanceOf(NotFoundError);
      await expect(customers.getByDocument('529.982.247-25')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('propagates the conflict when a referenced customer is deleted', async () => {
      const created = await customers.create({ name: 'Maria', document: '529.982.247-25' });
      customerRepo.referenced.add(created.id);
      await expect(customers.delete(created.id)).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('VehicleService', () => {
    let customerId: string;
    const data = { licensePlate: 'BRA2E19', brand: 'VW', model: 'Gol', year: 2019 };

    beforeEach(async () => {
      customerId = (await customers.create({ name: 'Maria', document: '529.982.247-25' })).id;
    });

    it('creates, lists, updates and deletes a vehicle', async () => {
      const vehicle = await vehicles.create({ ...data, customerId });
      expect(await vehicles.list({ customerId })).toHaveLength(1);
      expect(await vehicles.list({ customerId: 'other' })).toHaveLength(0);

      const updated = await vehicles.update(vehicle.id, { brand: 'VW', model: 'Polo', year: 2020 });
      expect(updated.model).toBe('Polo');

      await vehicles.delete(vehicle.id);
      await expect(vehicles.get(vehicle.id)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('requires an existing customer', async () => {
      await expect(vehicles.create({ ...data, customerId: 'missing' })).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });

    it('does not allow duplicated license plates', async () => {
      await vehicles.create({ ...data, customerId });
      await expect(vehicles.create({ ...data, customerId })).rejects.toBeInstanceOf(ConflictError);
    });

    describe('findOrRegister', () => {
      it('registers a new vehicle', async () => {
        const vehicle = await vehicles.findOrRegister({ ...data, customerId });
        expect(vehicleRepo.items.has(vehicle.id)).toBe(true);
      });

      it('reuses the vehicle of the same customer', async () => {
        const first = await vehicles.findOrRegister({ ...data, customerId });
        const second = await vehicles.findOrRegister({
          ...data,
          licensePlate: 'bra-2e19',
          customerId,
        });
        expect(second.id).toBe(first.id);
      });

      it('refuses a plate registered to another customer', async () => {
        await vehicles.findOrRegister({ ...data, customerId });
        const other = await customers.create({ name: 'João', document: '11.222.333/0001-81' });
        await expect(
          vehicles.findOrRegister({ ...data, customerId: other.id }),
        ).rejects.toBeInstanceOf(BusinessRuleError);
      });
    });
  });
});
