import { test, expect } from '@playwright/test';

const BASE = '/api';

// ─── /api/kpis ───────────────────────────────────────────────────────────────

test.describe('/api/kpis', () => {
  test('returns HTTP 200', async ({ request }) => {
    const res = await request.get(`${BASE}/kpis`);
    expect(res.status()).toBe(200);
  });

  test('response shape: total_revenue, total_orders, avg_order_value', async ({ request }) => {
    const data = await request.get(`${BASE}/kpis`).then(r => r.json());
    expect(data).toHaveProperty('total_revenue');
    expect(data).toHaveProperty('total_orders');
    expect(data).toHaveProperty('avg_order_value');
  });

  test('all values are positive', async ({ request }) => {
    const data = await request.get(`${BASE}/kpis`).then(r => r.json());
    expect(data.total_revenue).toBeGreaterThan(0);
    expect(data.total_orders).toBeGreaterThan(0);
    expect(data.avg_order_value).toBeGreaterThan(0);
  });

  test('avg_order_value = round(total_revenue / total_orders, 2)', async ({ request }) => {
    const data = await request.get(`${BASE}/kpis`).then(r => r.json());
    const expected = Math.round((data.total_revenue / data.total_orders) * 100) / 100;
    expect(Math.abs(data.avg_order_value - expected)).toBeLessThan(0.01);
  });

  test('date filter reduces totals', async ({ request }) => {
    const [all, filtered] = await Promise.all([
      request.get(`${BASE}/kpis`).then(r => r.json()),
      request.get(`${BASE}/kpis`, { params: { start_date: '2024-01-01', end_date: '2024-06-30' } }).then(r => r.json()),
    ]);
    expect(filtered.total_orders).toBeLessThan(all.total_orders);
    expect(filtered.total_revenue).toBeLessThan(all.total_revenue);
  });

  test('status=completed filter reduces totals', async ({ request }) => {
    const [all, filtered] = await Promise.all([
      request.get(`${BASE}/kpis`).then(r => r.json()),
      request.get(`${BASE}/kpis`, { params: { status: 'completed' } }).then(r => r.json()),
    ]);
    expect(
      filtered.total_orders,
      `BUG-001: expected total_orders < ${all.total_orders}, got ${filtered.total_orders}`,
    ).toBeLessThan(all.total_orders);
  });

  test('search=Alice filter reduces totals', async ({ request }) => {
    const [all, filtered] = await Promise.all([
      request.get(`${BASE}/kpis`).then(r => r.json()),
      request.get(`${BASE}/kpis`, { params: { search: 'Alice' } }).then(r => r.json()),
    ]);
    expect(
      filtered.total_orders,
      `expected total_orders < ${all.total_orders}, got ${filtered.total_orders}`,
    ).toBeLessThan(all.total_orders);
  });
});

// ─── /api/orders ─────────────────────────────────────────────────────────────

test.describe('/api/orders', () => {
  test('returns HTTP 200', async ({ request }) => {
    const res = await request.get(`${BASE}/orders`, { params: { page: 1, per_page: 20 } });
    expect(res.status()).toBe(200);
  });

  test('response shape: orders, total, page, per_page', async ({ request }) => {
    const data = await request.get(`${BASE}/orders`, { params: { page: 1, per_page: 20 } }).then(r => r.json());
    expect(data).toHaveProperty('orders');
    expect(Array.isArray(data.orders)).toBe(true);
    expect(data).toHaveProperty('total');
    expect(data).toHaveProperty('page');
    expect(data).toHaveProperty('per_page');
  });

  test('default pagination: total=1000, 20 orders, page=1', async ({ request }) => {
    const data = await request.get(`${BASE}/orders`, { params: { page: 1, per_page: 20 } }).then(r => r.json());
    expect(data.total).toBe(1000);
    expect(data.orders).toHaveLength(20);
    expect(data.page).toBe(1);
  });

  test('required fields in every order', async ({ request }) => {
    const { orders } = await request.get(`${BASE}/orders`, { params: { page: 1, per_page: 20 } }).then(r => r.json());
    const required = ['id', 'order_date', 'customer_name', 'product', 'quantity', 'revenue', 'status'];
    for (const order of orders) {
      for (const field of required) {
        expect(order, `Missing field "${field}" in order ${order.id}`).toHaveProperty(field);
      }
    }
  });

  test('status=completed: all orders match, total < 1000', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, { params: { status: 'completed', page: 1, per_page: 20 } })
      .then(r => r.json());
    expect(data.total).toBeLessThan(1000);
    expect(data.orders.every((o: any) => o.status === 'completed')).toBe(true);
  });

  test('status=pending: all orders match', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, { params: { status: 'pending', page: 1, per_page: 20 } })
      .then(r => r.json());
    expect(data.orders.every((o: any) => o.status === 'pending')).toBe(true);
  });

  test('status=refunded: all orders match', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, { params: { status: 'refunded', page: 1, per_page: 20 } })
      .then(r => r.json());
    expect(data.orders.every((o: any) => o.status === 'refunded')).toBe(true);
  });

  test('status=cancelled: all orders match', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, { params: { status: 'cancelled', page: 1, per_page: 20 } })
      .then(r => r.json());
    expect(data.orders.every((o: any) => o.status === 'cancelled')).toBe(true);
  });

  test('date filter: all returned order_dates within range', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, { params: { start_date: '2024-01-01', end_date: '2024-03-31', page: 1, per_page: 20 } })
      .then(r => r.json());
    for (const order of data.orders) {
      expect(
        order.order_date >= '2024-01-01' && order.order_date <= '2024-03-31',
        `Order ${order.id} date ${order.order_date} is outside range`,
      ).toBe(true);
    }
  });

  test('pages do not overlap', async ({ request }) => {
    const [p1, p2] = await Promise.all([
      request.get(`${BASE}/orders`, { params: { page: 1, per_page: 20 } }).then(r => r.json()),
      request.get(`${BASE}/orders`, { params: { page: 2, per_page: 20 } }).then(r => r.json()),
    ]);
    const ids1 = new Set(p1.orders.map((o: any) => o.id));
    const overlap = p2.orders.filter((o: any) => ids1.has(o.id));
    expect(overlap, 'Pages 1 and 2 share order IDs').toHaveLength(0);
  });

  test('combined status + date + search: 3 completed orders for Alice in March 2024', async ({ request }) => {
    const data = await request
      .get(`${BASE}/orders`, {
        params: {
          status: 'completed',
          start_date: '2024-03-01',
          end_date: '2024-03-31',
          search: 'Alice',
          page: 1,
          per_page: 20,
        },
      })
      .then(r => r.json());
    expect(data.total).toBe(3);
    for (const order of data.orders) {
      expect(order.status).toBe('completed');
      expect(order.customer_name).toContain('Alice');
      expect(order.order_date >= '2024-03-01' && order.order_date <= '2024-03-31').toBe(true);
    }
  });
});

// ─── /api/revenue-chart ──────────────────────────────────────────────────────

test.describe('/api/revenue-chart', () => {
  test('returns HTTP 200', async ({ request }) => {
    const res = await request.get(`${BASE}/revenue-chart`);
    expect(res.status()).toBe(200);
  });

  test('returns 12 months without filter', async ({ request }) => {
    const data = await request.get(`${BASE}/revenue-chart`).then(r => r.json());
    expect(data).toHaveLength(12);
  });

  test('month format is YYYY-MM', async ({ request }) => {
    const data = await request.get(`${BASE}/revenue-chart`).then(r => r.json());
    for (const entry of data) {
      expect(entry.month).toMatch(/^2024-(0[1-9]|1[0-2])$/);
    }
  });

  test('all revenues positive', async ({ request }) => {
    const data = await request.get(`${BASE}/revenue-chart`).then(r => r.json());
    for (const entry of data) {
      expect(entry.revenue, `Non-positive revenue in ${entry.month}`).toBeGreaterThan(0);
    }
  });

  test('sum of revenues matches KPI total_revenue', async ({ request }) => {
    const [chart, kpis] = await Promise.all([
      request.get(`${BASE}/revenue-chart`).then(r => r.json()),
      request.get(`${BASE}/kpis`).then(r => r.json()),
    ]);
    const chartTotal = Math.round(chart.reduce((sum: number, e: any) => sum + e.revenue, 0) * 100) / 100;
    expect(
      Math.abs(chartTotal - kpis.total_revenue),
      `chart sum ${chartTotal} ≠ KPI total_revenue ${kpis.total_revenue}`,
    ).toBeLessThan(1.0);
  });

  test('date filter returns 6 months, all ≤ 2024-06', async ({ request }) => {
    const data = await request
      .get(`${BASE}/revenue-chart`, { params: { start_date: '2024-01-01', end_date: '2024-06-30' } })
      .then(r => r.json());
    expect(data).toHaveLength(6);
    expect(data.every((e: any) => e.month <= '2024-06')).toBe(true);
  });

  test('status=completed filter reduces revenue sum', async ({ request }) => {
    const [all, filtered] = await Promise.all([
      request.get(`${BASE}/revenue-chart`).then(r => r.json()),
      request.get(`${BASE}/revenue-chart`, { params: { status: 'completed' } }).then(r => r.json()),
    ]);
    const allTotal = all.reduce((sum: number, e: any) => sum + e.revenue, 0);
    const filteredTotal = filtered.reduce((sum: number, e: any) => sum + e.revenue, 0);
    expect(
      filteredTotal,
      `revenue-chart ignores status filter — filtered total ${filteredTotal} should be < ${allTotal}`,
    ).toBeLessThan(allTotal);
  });
});
