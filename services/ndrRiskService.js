// services/ndrRiskService.js
//
// Today: a weighted rule-based classifier (transparent, explainable, fast).
// This is intentionally written so the SCORING FUNCTION is the only thing
// you'd swap out to call a real Python FastAPI/sklearn model later —
// the input features and output shape stay identical:
//
//   POST http://ml-service:8000/predict-ndr-risk  { pincode, attempt_count, order_value, payment_mode }
//   -> { risk_score: 0-100, risk_level: 'high'|'med'|'low' }

function scoreShipmentRisk(shipment, order) {
  let score = 0;
  const reasons = [];

  // Feature 1: prior failed attempts (strongest signal)
  if (order && shipment.attempt_count >= 2) {
    score += 40;
    reasons.push(`${shipment.attempt_count} prior failed attempts`);
  } else if (shipment.attempt_count === 1) {
    score += 20;
    reasons.push('1 prior failed attempt');
  }

  // Feature 2: COD orders have higher NDR risk (refusal at door)
  if (order && order.payment_mode === 'COD') {
    score += 15;
    reasons.push('COD order — refusal risk');
  }

  // Feature 3: pincode tier heuristic (last 2 digits as a stand-in for tier-3/remote)
  if (order) {
    const pinSuffix = order.pincode % 100;
    if (pinSuffix > 70) {
      score += 20;
      reasons.push('Remote/Tier-3 pincode pattern');
    }
  }

  // Feature 4: high order value -> customer more likely to inspect/reject COD
  if (order && order.order_value > 3000 && order.payment_mode === 'COD') {
    score += 10;
    reasons.push('High order value on COD');
  }

  // Feature 5: new vs repeat customer (mocked randomly here; in real data, query order history)
  const isNewCustomer = Math.random() > 0.5;
  if (isNewCustomer) {
    score += 10;
    reasons.push('No prior delivery history');
  } else {
    reasons.push('Repeat customer — clean history');
  }

  score = Math.min(score, 97);

  let level = 'low';
  if (score >= 65) level = 'high';
  else if (score >= 35) level = 'med';

  return {
    risk_score: score,
    risk_level: level,
    reason: reasons[0] || 'No major risk signals',
  };
}

module.exports = { scoreShipmentRisk };
