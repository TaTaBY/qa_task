# BI Analytics Dashboard — API Tests

Playwright (TypeScript) тесты для [omg-qa-task.vercel.app](https://omg-qa-task.vercel.app/).

## Требования

- Node.js 18+
- npm

## Установка

```bash
npm install
npx playwright install --with-deps chromium
```

## Запуск

```bash
# Все тесты
npm test

# С отчётом в браузере
npm test -- --reporter=html && npx playwright show-report
```

## Структура

```
tests/
  api.spec.ts   # 25 API тестов: /api/kpis, /api/orders, /api/revenue-chart
playwright.config.ts
```

