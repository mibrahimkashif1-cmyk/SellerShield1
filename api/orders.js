const { db, predictOrderRisk } = require('./_store');

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  if (req.method === 'POST') {
    const { customer = 'Walk-in Online Buyer', sku_id = 'SKU-101', payment_method = 'COD', prev_orders = 0, prev_cancellations = 0, prev_returns = 0, city_tier = 'Tier-1 Metro' } = req.body || {};
    const product = db.products.find(p => p.id === sku_id) || db.products[0];
    const risk = predictOrderRisk({
      order_value: product.selling_price,
      payment_method,
      prev_orders: Number(prev_orders),
      prev_cancellations: Number(prev_cancellations),
      prev_returns: Number(prev_returns),
      city_tier
    });

    const net_profit = product.selling_price - product.cost_price - product.packaging_cost - product.courier_cost - product.ad_cost;
    const order = {
      order_id: 'ORD-' + (1020 + db.orders.length),
      customer,
      sku_id: product.id,
      product_name: product.name,
      amount: product.selling_price,
      payment_method,
      status: risk.cancellation_probability >= 65 ? 'Pending Confirmation' : 'Confirmed',
      risk_score: risk.cancellation_probability,
      net_profit,
      created_at: new Date().toISOString()
    };
    if (product.stock > 0) product.stock -= 1;
    product.sold += 1;
    db.orders.unshift(order);
    return res.status(201).json({ order, risk });
  }

  if (req.method === 'PATCH') {
    const { order_id, status } = req.body || {};
    const order = db.orders.find(o => o.order_id === order_id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    order.status = status;
    const product = db.products.find(p => p.id === order.sku_id);
    if (status === 'Returned' && product) {
      order.net_profit = -(product.packaging_cost + product.courier_cost);
    } else if (status === 'Cancelled') {
      order.net_profit = 0;
    } else if (product) {
      order.net_profit = product.selling_price - product.cost_price - product.packaging_cost - product.courier_cost - product.ad_cost;
    }
    return res.status(200).json({ order });
  }

  return res.status(200).json({ orders: db.orders });
};
