// services/codReconciliationService.js
//
// Reconciles cash-collected vs cash-remitted per courier, and flags
// statistical anomalies using a z-score against each courier's historical
// variance pattern — not just "any mismatch" but "unusually large mismatch".

const { db } = require('../db/store');

function getReconciliationSummary() {
  const txns = db.cod_transactions;

  const totalCollected = txns.reduce((sum, t) => sum + t.amount_collected, 0);
  const totalRemitted = txns.reduce((sum, t) => sum + t.amount_remitted, 0);
  const variance = totalCollected - totalRemitted;

  // Group variances by courier to compute mean/stddev per courier
  const byCourier = {};
  txns.forEach(t => {
    const shipment = db.shipments.find(s => s.id === t.shipment_id);
    const courier = shipment ? shipment.courier_name : 'Unknown';
    if (!byCourier[courier]) byCourier[courier] = [];
    byCourier[courier].push(t.amount_collected - t.amount_remitted);
  });

  const anomalies = [];
  Object.entries(byCourier).forEach(([courier, diffs]) => {
    const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
    const variance2 = diffs.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / diffs.length;
    const stdDev = Math.sqrt(variance2) || 1;

    diffs.forEach(diff => {
      const z = (diff - mean) / stdDev;
      if (Math.abs(z) > 1.5 && diff > 0) {
        anomalies.push({
          courier,
          variance: diff,
          z_score: Number(z.toFixed(2)),
        });
      }
    });
  });

  // Dedup anomalies per courier (keep the worst one) for a clean UI
  const worstPerCourier = {};
  anomalies.forEach(a => {
    if (!worstPerCourier[a.courier] || a.z_score > worstPerCourier[a.courier].z_score) {
      worstPerCourier[a.courier] = a;
    }
  });

  return {
    totalCollected,
    totalRemitted,
    variance,
    anomalies: Object.values(worstPerCourier),
  };
}

module.exports = { getReconciliationSummary };
