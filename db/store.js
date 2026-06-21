// db/store.js
// In-memory data store. Schema mirrors what you'd define in PostgreSQL.
// To move to real Postgres later: replace these arrays with `pg` queries —
// the table shapes below ARE your schema design.

const { v4: uuid } = require('uuid');

/*
  TABLE: orders
  id, customer_name, pincode, order_value, payment_mode, status, courier_id, created_at

  TABLE: shipments
  id, order_id, awb_number, courier_name, current_status, progress,
  origin_city, dest_city, attempt_count, edd, created_at, updated_at

  TABLE: ndr_events
  id, shipment_id, reason, attempt_count, risk_score, risk_level, created_at

  TABLE: cod_transactions
  id, shipment_id, amount_collected, amount_remitted, status, mismatch_flag, created_at

  TABLE: courier_partners
  id, name, success_rate, avg_delivery_days
*/

const db = {
  orders: [],
  shipments: [],
  ndr_events: [],
  cod_transactions: [],
  courier_partners: [
    { id: 'delhivery', name: 'Delhivery', success_rate: 96, avg_delivery_days: 2.3 },
    { id: 'bluedash', name: 'BlueDash', success_rate: 89, avg_delivery_days: 2.9 },
    { id: 'ekartlogix', name: 'EkartLogix', success_rate: 83, avg_delivery_days: 3.4 },
  ],
};

const cityPairs = [
  ['Mumbai', 'Pune'], ['Delhi', 'Jaipur'], ['Bengaluru', 'Chennai'],
  ['Kolkata', 'Patna'], ['Hyderabad', 'Vizag'], ['Surat', 'Ahmedabad'],
  ['Lucknow', 'Kanpur'], ['Chandigarh', 'Amritsar'],
];

function seed() {
  for (let i = 0; i < 14; i++) {
    const [origin_city, dest_city] = cityPairs[i % cityPairs.length];
    const courier = db.courier_partners[i % db.courier_partners.length];
    const order = {
      id: uuid(),
      customer_name: `Customer ${i + 1}`,
      pincode: 400000 + Math.floor(Math.random() * 99999),
      order_value: Math.floor(Math.random() * 4000) + 500,
      payment_mode: Math.random() > 0.4 ? 'COD' : 'PREPAID',
      status: 'SHIPPED',
      courier_id: courier.id,
      created_at: new Date(Date.now() - Math.random() * 86400000 * 3),
    };
    db.orders.push(order);

    const shipment = {
      id: uuid(),
      order_id: order.id,
      awb_number: 'AWB' + (73000000 + Math.floor(Math.random() * 99999)),
      courier_name: courier.name,
      current_status: i % 5 === 0 ? 'NDR_RAISED' : (i % 7 === 0 ? 'DELIVERED' : (Math.random() > 0.5 ? 'IN_TRANSIT' : 'OUT_FOR_DELIVERY')),
      progress: Math.floor(Math.random() * 70) + 10,
      origin_city, dest_city,
      attempt_count: i % 5 === 0 ? 2 : 0,
      edd: new Date(Date.now() + 86400000 * 2),
      created_at: order.created_at,
      updated_at: new Date(),
    };
    if (shipment.current_status === 'DELIVERED') shipment.progress = 100;
    db.shipments.push(shipment);

    if (order.payment_mode === 'COD') {
      const collected = order.order_value;
      const mismatch = Math.random() > 0.85;
      const remitted = mismatch ? collected - Math.floor(Math.random() * 800 + 200) : collected;
      db.cod_transactions.push({
        id: uuid(),
        shipment_id: shipment.id,
        amount_collected: collected,
        amount_remitted: remitted,
        status: mismatch ? 'MISMATCH' : 'RECONCILED',
        mismatch_flag: mismatch,
        created_at: new Date(),
      });
    }
  }
}

seed();

module.exports = { db, uuid };
