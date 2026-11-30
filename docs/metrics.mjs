export const AWARDED = 'Child bounty awarded';
export const sum = (rows, key) => Math.round(rows.reduce((n, r) => n + (Number(r[key]) || 0), 0) * 100) / 100;
export const isAwarded = row => row.status === AWARDED;

export function selectRecords(records, filters = {}) {
  return records.filter(r => (!filters.year || r.month.startsWith(filters.year)) &&
    (!filters.region || r.region === filters.region) &&
    (!filters.campaign || r.campaign === filters.campaign));
}

export function summarize(records) {
  const rows = records.filter(isAwarded);
  const reported = rows.filter(r => r.attendance > 0);
  const attendance = sum(rows, 'attendance');
  const reportedFunding = sum(reported, 'funding');
  return {
    awarded: rows.length,
    attendance,
    countries: new Set(rows.filter(r => r.isCountry).map(r => r.country)).size,
    regions: new Set(rows.map(r => r.region)).size,
    cost: sum(rows, 'cost'),
    rewards: sum(rows, 'reward'),
    funding: sum(rows, 'funding'),
    reported: reported.length,
    unreported: rows.length - reported.length,
    reportedFunding,
    perAttendance: attendance ? reportedFunding / attendance : null,
    submissions: records.length,
    rejected: records.filter(r => r.status === 'Rejected').length,
    resubmitted: records.filter(r => /resubmitted/i.test(r.status)).length,
    cancelled: records.filter(r => r.status === 'Cancelled').length,
  };
}

export function groupAwarded(records, key, metric = 'count') {
  const groups = new Map();
  for (const r of records.filter(isAwarded)) {
    const name = r[key];
    if (key === 'country' && !r.isCountry) continue;
    const g = groups.get(name) || {name, count: 0, attendance: 0, funding: 0};
    g.count++;
    g.attendance += r.attendance || 0;
    g.funding += r.funding || 0;
    groups.set(name, g);
  }
  return [...groups.values()].sort((a, b) => b[metric] - a[metric] || a.name.localeCompare(b.name));
}

export function timeline(records, year = '') {
  const start = year === '2025' ? '2025-01' : '2024-05';
  const end = year === '2024' ? '2024-12' : '2025-11';
  const groups = new Map();
  for (let date = new Date(start + '-01T00:00:00Z'); date.toISOString().slice(0, 7) <= end; date.setUTCMonth(date.getUTCMonth() + 1)) {
    const month = date.toISOString().slice(0, 7);
    groups.set(month, {month, count: 0, attendance: 0, funding: 0});
  }
  for (const r of records.filter(isAwarded)) {
    const g = groups.get(r.month);
    if (g) { g.count++; g.attendance += r.attendance || 0; g.funding += r.funding || 0; }
  }
  return [...groups.values()];
}

export function averages(records, monthCount = 19) {
  const s = summarize(records);
  const reported = records.filter(r => isAwarded(r) && r.attendance > 0);
  return {
    count: s.awarded,
    averageCost: s.awarded ? s.cost / s.awarded : null,
    averageReward: s.awarded ? s.rewards / s.awarded : null,
    averageFunding: s.awarded ? s.funding / s.awarded : null,
    averageAttendance: s.reported ? s.attendance / s.reported : null,
    costPerAttendance: s.attendance ? sum(reported, 'cost') / s.attendance : null,
    fundingPerAttendance: s.perAttendance,
    perMonth: monthCount > 0 ? s.awarded / monthCount : null,
    reported: s.reported,
  };
}

export function groupAverages(records, key = 'region', metric = 'count') {
  const groups = new Map();
  for (const record of records.filter(isAwarded)) {
    if (key === 'country' && !record.isCountry) continue;
    const name = record[key];
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(record);
  }
  return [...groups].map(([name, rows]) => ({name, ...averages(rows)})).sort((a, b) =>
    metric === 'month' ? b.name.localeCompare(a.name) :
      (b[metric] ?? -Infinity) - (a[metric] ?? -Infinity) || a.name.localeCompare(b.name));
}
