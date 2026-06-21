// services/webhookSimulator.js
//
// In production, couriers POST status updates to your webhook endpoint.
// This cron simulates that — every few seconds it "advances" a random
// in-transit shipment and broadcasts the change over Socket.io,
// exactly how a real webhook handler would push to connected dashboards.

const cron = require('node-cron');
const { db } = require('../db/store');

const processedEvents = new Set(); // idempotency guard — never process the same event twice

function startWebhookSimulator(io) {
  cron.schedule('*/3 * * * * *', () => {
    const movable = db.shipments.filter(s =>
      s.current_status === 'IN_TRANSIT' || s.current_status === 'OUT_FOR_DELIVERY' || s.current_status === 'SHIPPED'
    );
    if (movable.length === 0) return;

    const shipment = movable[Math.floor(Math.random() * movable.length)];
    const eventId = `${shipment.id}-${shipment.progress}`;
    if (processedEvents.has(eventId)) return; // idempotency check
    processedEvents.add(eventId);

    shipment.progress = Math.min(shipment.progress + Math.floor(Math.random() * 15) + 5, 100);

    if (shipment.progress >= 100) {
      // small chance of NDR instead of clean delivery, like real life
      if (Math.random() < 0.12) {
        shipment.current_status = 'NDR_RAISED';
        shipment.attempt_count += 1;
        shipment.progress = 90;
        db.orders.find(o => o.id === shipment.order_id) &&
          (db.orders.find(o => o.id === shipment.order_id).status = 'NDR_RAISED');
      } else {
        shipment.current_status = 'DELIVERED';
        const order = db.orders.find(o => o.id === shipment.order_id);
        if (order) order.status = 'DELIVERED';
      }
    } else if (shipment.progress > 80) {
      shipment.current_status = 'OUT_FOR_DELIVERY';
    } else {
      shipment.current_status = 'IN_TRANSIT';
    }

    shipment.updated_at = new Date();

    // Push live update to all connected dashboards
    io.emit('shipment:update', shipment);
  });

  console.log('📡 Webhook simulator running — pushing live status every 3s');
}

module.exports = { startWebhookSimulator };
