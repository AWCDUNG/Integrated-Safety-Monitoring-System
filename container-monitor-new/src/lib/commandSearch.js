// src/lib/commandSearch.js
// Tiện ích tìm kiếm tiếng Việt không dấu cho Command Palette (Ctrl+K)

export function normalizeSearchText(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function filterCommandItems(items = [], rawQuery = '') {
  const q = normalizeSearchText(rawQuery);
  if (!q) return items;

  const tokens = q.split(' ').filter(Boolean);
  return items.filter((item) => {
    const haystack = normalizeSearchText(
      [item.label, item.subtitle, item.group, ...(item.keywords || [])].filter(Boolean).join(' ')
    );
    return tokens.every((token) => haystack.includes(token));
  });
}
