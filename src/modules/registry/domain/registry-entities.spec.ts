import { ValidationError } from '../../../shared/domain/errors';
import { Customer } from './customer';
import { Vehicle } from './vehicle';

describe('Customer', () => {
  it('creates a customer with a validated document and normalized contact data', () => {
    const customer = Customer.create({
      name: '  Maria Souza ',
      document: '529.982.247-25',
      email: ' Maria@Email.com ',
      phone: '',
    });
    expect(customer.id).toBeDefined();
    expect(customer.name).toBe('Maria Souza');
    expect(customer.document.value).toBe('52998224725');
    expect(customer.email).toBe('maria@email.com');
    expect(customer.phone).toBeNull();
  });

  it('requires a name', () => {
    expect(() => Customer.create({ name: ' ', document: '529.982.247-25' })).toThrow(
      ValidationError,
    );
  });

  it('rejects an invalid document', () => {
    expect(() => Customer.create({ name: 'Maria', document: '123' })).toThrow(ValidationError);
  });

  it('updates contact data but keeps the document', () => {
    const customer = Customer.create({ name: 'Maria', document: '529.982.247-25' });
    customer.update({ name: 'Maria S.', phone: '11 99999-0000' });
    expect(customer.name).toBe('Maria S.');
    expect(customer.phone).toBe('11 99999-0000');
    expect(customer.document.value).toBe('52998224725');
  });
});

describe('Vehicle', () => {
  const base = {
    licensePlate: 'bra-2e19',
    brand: 'VW',
    model: 'Gol',
    year: 2019,
    customerId: 'c1',
  };

  it('creates a vehicle with a normalized license plate', () => {
    const vehicle = Vehicle.create(base);
    expect(vehicle.licensePlate.value).toBe('BRA2E19');
    expect(vehicle.belongsTo('c1')).toBe(true);
    expect(vehicle.belongsTo('c2')).toBe(false);
    expect([vehicle.brand, vehicle.model, vehicle.year]).toEqual(['VW', 'Gol', 2019]);
  });

  it.each([1800, new Date().getFullYear() + 2, 2019.5])('rejects year %p', (year) => {
    expect(() => Vehicle.create({ ...base, year })).toThrow(ValidationError);
  });

  it('requires brand and model', () => {
    expect(() => Vehicle.create({ ...base, brand: '' })).toThrow(ValidationError);
  });

  it('updates brand, model and year', () => {
    const vehicle = Vehicle.create(base);
    vehicle.update({ brand: 'Fiat', model: 'Uno', year: 2010 });
    expect([vehicle.brand, vehicle.model, vehicle.year]).toEqual(['Fiat', 'Uno', 2010]);
  });
});
