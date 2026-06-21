// services/courierAdapters.js
//
// STRATEGY PATTERN: every courier has a different API shape in real life.
// This abstraction lets the rest of the app call ONE interface
// (createShipment, trackShipment, cancelShipment) regardless of carrier.
// This is the exact problem ClickPost / Shiprocket / Shipsy solve.

class CourierAdapter {
  async createShipment(orderData) { throw new Error('createShipment not implemented'); }
  async trackShipment(awb) { throw new Error('trackShipment not implemented'); }
  async cancelShipment(awb) { throw new Error('cancelShipment not implemented'); }
}

class DelhiveryAdapter extends CourierAdapter {
  async createShipment(orderData) {
    // In real life: call Delhivery's manifest API with their specific payload shape
    return { awb: 'DLV' + Date.now(), courier: 'Delhivery', status: 'MANIFESTED' };
  }
  async trackShipment(awb) {
    return { awb, status: 'IN_TRANSIT', lastUpdate: new Date().toISOString(), courier: 'Delhivery' };
  }
  async cancelShipment(awb) {
    return { awb, status: 'CANCELLED', courier: 'Delhivery' };
  }
}

class BlueDashAdapter extends CourierAdapter {
  async createShipment(orderData) {
    return { awb: 'BLD' + Date.now(), courier: 'BlueDash', status: 'PICKUP_SCHEDULED' };
  }
  async trackShipment(awb) {
    return { awb, status: 'OUT_FOR_DELIVERY', lastUpdate: new Date().toISOString(), courier: 'BlueDash' };
  }
  async cancelShipment(awb) {
    return { awb, status: 'CANCELLED', courier: 'BlueDash' };
  }
}

class EkartLogixAdapter extends CourierAdapter {
  async createShipment(orderData) {
    return { awb: 'EKL' + Date.now(), courier: 'EkartLogix', status: 'CREATED' };
  }
  async trackShipment(awb) {
    return { awb, status: 'IN_TRANSIT', lastUpdate: new Date().toISOString(), courier: 'EkartLogix' };
  }
  async cancelShipment(awb) {
    return { awb, status: 'CANCELLED', courier: 'EkartLogix' };
  }
}

// FACTORY: this is what makes the system extensible.
// Adding a new courier = one new class + one line here. Nothing else changes.
const adapters = {
  delhivery: DelhiveryAdapter,
  bluedash: BlueDashAdapter,
  ekartlogix: EkartLogixAdapter,
};

function getCourierAdapter(courierId) {
  const AdapterClass = adapters[courierId];
  if (!AdapterClass) throw new Error(`No adapter registered for courier: ${courierId}`);
  return new AdapterClass();
}

module.exports = { getCourierAdapter, CourierAdapter };
