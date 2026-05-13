import * as cheerio from 'cheerio';
import { config } from './config.js';

function cleanText(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function parseYen(value) {
  const match = cleanText(value).match(/([\d,]+)\s*円/);
  return match ? Number.parseInt(match[1].replaceAll(',', ''), 10) : null;
}

export async function fetchLowestPriceDeals() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    const response = await fetch(config.sourceUrl, {
      signal: controller.signal,
      headers: {
        'accept': 'text/html,application/xhtml+xml',
        'accept-language': 'ja,en;q=0.8',
        'user-agent': 'CheapBusAlert/1.0 (+personal notification app; low-frequency polling)'
      }
    });

    if (!response.ok) {
      throw new Error(`バス比較なびへのアクセスに失敗しました: HTTP ${response.status}`);
    }

    const html = await response.text();
    return parseLowestPriceDeals(html);
  } finally {
    clearTimeout(timeout);
  }
}

export function parseLowestPriceDeals(html) {
  const $ = cheerio.load(html);
  const table = $('.components-lowest-price-table__table').first();
  const monthLabels = table
    .find('thead th')
    .slice(1)
    .map((_, element) => cleanText($(element).text()))
    .get();

  const deals = new Map();

  table.find('tbody tr.js-lowest-price-table-tab__body').each((_, row) => {
    const cells = $(row).find('td');
    const routeLink = cells.eq(0).find('a').first();
    const route = cleanText(routeLink.text());
    const areaGroup = $(row).attr('data-body') ?? '';

    if (!route) return;

    cells.slice(1).each((priceIndex, cell) => {
      const priceLink = $(cell).find('a').first();
      const priceYen = parseYen(priceLink.text());

      if (!priceYen || priceYen <= 0) return;

      const href = priceLink.attr('href') ?? routeLink.attr('href') ?? '/';
      const url = new URL(href, config.sourceUrl).toString();
      const month = monthLabels[priceIndex] ?? `${priceIndex + 1}か月目`;
      const id = `${route}|${month}|${url}`;

      const deal = {
        id,
        route,
        month,
        priceYen,
        url,
        areaGroup,
        source: 'バス比較なび 最安値情報',
        observedAt: new Date().toISOString()
      };

      const previous = deals.get(id);
      if (!previous || deal.priceYen < previous.priceYen) {
        deals.set(id, deal);
      }
    });
  });

  return [...deals.values()].sort((a, b) => a.priceYen - b.priceYen || a.route.localeCompare(b.route, 'ja'));
}

export function findEligibleDeals(deals, thresholdYen) {
  return deals.filter((deal) => deal.priceYen <= thresholdYen);
}

export function getDeparture(route) {
  return cleanText(route).split('→')[0]?.trim() ?? '';
}

export function filterByDeparture(deals, departureFilter) {
  const normalized = cleanText(departureFilter ?? '');
  if (!normalized) return deals;
  return deals.filter((deal) => getDeparture(deal.route).includes(normalized));
}
