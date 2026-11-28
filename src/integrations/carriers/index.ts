/**
 * Fuvarozói címkézés / követés interfész. Fejlesztésben mock: TESZT követőszámot ad,
 * semmilyen külső fuvarozói rendszert nem hív.
 */
export interface CarrierShipmentInput {
  orderNumber: string;
  methodCode: string;
  packages: Array<{ lengthMm: number; widthMm: number; heightMm: number; weightGrams: number }>;
}
export interface CarrierProvider {
  readonly key: string;
  createShipment(input: CarrierShipmentInput): Promise<{ trackingCode: string; labelUrl: string | null; isTest: boolean }>;
}
export class MockCarrierProvider implements CarrierProvider {
  readonly key = "mock";
  async createShipment(input: CarrierShipmentInput) {
    return { trackingCode: `TESZT-${input.methodCode.toUpperCase()}-${input.orderNumber}`, labelUrl: null, isTest: true };
  }
}
export function getCarrierProvider(): CarrierProvider {
  return new MockCarrierProvider();
}
