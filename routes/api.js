// routes/api.js
const express = require('express');
const router = express.Router();
const { db, uuid } = require('../db/store');
const { getCourierAdapter } = require('../services/courierAdapters');
const { scoreShipmentRisk } = require('../services/ndrRiskService');
const { getReconciliationSummary } = require('../services/codReconciliationService');

// ===== ORDERS =====
router.post('/orders', async (req, res) => {
  try {
    const { customer_name, pincode, order_value, payment_mode, courier_id } = req.body;
    if (!customer_name || !pincode || !courier_id) {
      return res.status(400).json({ error: 'customer_name, pincode, courier_id are required' });
    }

    const order = {
      id: uuid(),
      customer_name, pincode, order_value: order_value || 0,
      payment_mode: payment_mode || 'PREPAID',
      status: 'PLACED',
      courier_id,
      created_at: new Date(),
    };
    db.orders.push(order);

    // Use the courier abstraction layer — caller doesn't know/care which courier this is
    const adapter = getCourierAdapter(courier_id);
    const courierResp = await adapter.createShipment(order);

    const cityPairs = [['Mumbai', 'Pune'], ['Delhi', 'Jaipur'], ['Bengaluru', 'Chennai']];
    const [origin_city, dest_city] = cityPairs[Math.floor(Math.random() * cityPairs.length)];

    const shipment = {
      id: uuid(),
      order_id: order.id,
      awb_number: courierResp.awb,
      courier_name: courierResp.courier,
      current_status: 'SHIPPED',
      progress: 5,
      origin_city, dest_city,
      attempt_count: 0,
      edd: new Date(Date.now() + 86400000 * 2),
      created_at: new Date(),
      updated_at: new Date(),
    };
    db.shipments.push(shipment);
    order.status = 'SHIPPED';

    req.app.get('io').emit('order:created', { order, shipment });
    res.status(201).json({ order, shipment });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/orders', (req, res) => res.json(db.orders));

// ===== SHIPMENTS =====
router.get('/shipments', (req, res) => {
  const enriched = db.shipments.map(s => ({
    ...s,
    order: db.orders.find(o => o.id === s.order_id),
  }));
  res.json(enriched);
});

router.get('/shipments/:awb/track', async (req, res) => {
  const shipment = db.shipments.find(s => s.awb_number === req.params.awb);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

  // Real call through the abstraction layer — works the same regardless of courier
  const courierId = Object.keys({ delhivery: 1, bluedash: 1, ekartlogix: 1 })
    .find(id => shipment.courier_name.toLowerCase().includes(id.replace('logix', '')));
  try {
    const adapter = getCourierAdapter(courierId || 'delhivery');
    const liveStatus = await adapter.trackShipment(shipment.awb_number);
    res.json({ shipment, liveStatus });
  } catch {
    res.json({ shipment, liveStatus: { status: shipment.current_status } });
  }
});

// ===== NDR RISK PREDICTION =====
router.get('/ndr/risk', (req, res) => {
  const atRiskShipments = db.shipments
    .filter(s => s.current_status !== 'DELIVERED')
    .map(s => {
      const order = db.orders.find(o => o.id === s.order_id);
      const risk = scoreShipmentRisk(s, order);
      return {
        shipment_id: s.id,
        awb: s.awb_number,
        order_id: s.order_id,
        ...risk,
      };
    })
    .sort((a, b) => b.risk_score - a.risk_score)
    .slice(0, 8);

  res.json(atRiskShipments);
});

// ===== COD RECONCILIATION =====
router.get('/cod/reconciliation', (req, res) => {
  res.json(getReconciliationSummary());
});

// ===== COURIER PERFORMANCE =====
router.get('/couriers/performance', (req, res) => {
  res.json(db.courier_partners);
});

// ===== DASHBOARD SUMMARY (single call for top stat strip) =====
router.get('/dashboard/summary', (req, res) => {
  const total = db.shipments.length;
  const delivered = db.shipments.filter(s => s.current_status === 'DELIVERED').length;
  const ndr = db.shipments.filter(s => s.current_status === 'NDR_RAISED').length;
  const onTimeRate = total ? ((delivered / total) * 100).toFixed(1) : 0;
  const ndrRate = total ? ((ndr / total) * 100).toFixed(1) : 0;

  res.json({
    activeShipments: total,
    onTimeRate,
    ndrRate,
    avgDeliveryDays: 2.6,
  });
});

module.exports = router;
