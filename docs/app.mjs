import {AWARDED, selectRecords, summarize, groupAwarded, timeline, averages, groupAverages} from './metrics.mjs';

const $ = id => document.getElementById(id);
const number = value => new Intl.NumberFormat('en-US', {maximumFractionDigits:0}).format(value);
const usd = (value, decimals = 0) => new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', minimumFractionDigits:decimals, maximumFractionDigits:decimals}).format(value);
const shortUsd = value => value >= 1000 ? `$${(value / 1000).toFixed(1)}k` : usd(value);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dateLabel = (month, long = false) => new Intl.DateTimeFormat('en-US', {month:long ? 'long' : 'short',year:'numeric',timeZone:'UTC'}).format(new Date(month + '-01T00:00:00Z'));
const regionColors = {'Asia':'#e6007a','Latin America':'#7f5af0','Africa':'#1aa392','North America':'#e9a05b','Europe':'#6e93df'};
const state = {year:'', region:'', campaign:'', trend:'count', countryMetric:'count', allCountries:false, averageGroup:'region', averageSort:'count', allAverageGroups:false, page:1};
let dataset, currentRecords = [], tableRecords = [], toastTimer;

function notify(message) {
  clearTimeout(toastTimer);
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 2800);
}

function syncUrl() {
  const url = new URL(location.href);
  for (const key of ['year','region','campaign']) state[key] ? url.searchParams.set(key, state[key]) : url.searchParams.delete(key);
  history.replaceState(null, '', url);
}

function render() {
  currentRecords = selectRecords(dataset.records, state);
  const s = summarize(currentRecords);
  $('stat-awarded').textContent = number(s.awarded);
  $('stat-attendance').textContent = number(s.attendance);
  $('stat-countries').textContent = number(s.countries);
  $('stat-funding').textContent = shortUsd(s.funding);
  $('stat-funding').title = usd(s.funding, 2);
  $('stat-awarded-note').textContent = `of ${number(s.submissions)} submitted records`;
  $('stat-attendance-note').textContent = `across ${number(s.reported)} awarded ${s.reported===1 ? 'proposal' : 'proposals'}`;
  $('stat-countries-note').textContent = `across ${s.regions} ${s.regions === 1 ? 'region' : 'regions'}`;
  const period = state.year === '2024' ? 'May – December 2024' : state.year === '2025' ? 'January – November 2025' : 'May 2024 – November 2025';
  $('filter-summary').textContent = [state.region || 'All regions', state.campaign || 'All campaigns', period].join(' · ');
  renderTrend();
  renderRegions(s);
  renderCountries();
  renderFunding(s);
  renderAverages();
  renderAverageGroups();
  renderOutcomes(s);
  renderTable();
  syncUrl();
}

function niceStep(max) {
  if (max <= 4) return 1;
  const raw = max / 4, power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 2.5, 5, 10].find(n => n * power >= raw) * power;
}

function renderTrend() {
  const rows = timeline(currentRecords, state.year);
  const key = state.trend;
  const labels = {count:'Awarded proposals',attendance:'Reported attendances',funding:'Recorded funding (USD)'};
  const titles = {count:'Meetups over time',attendance:'Attendance over time',funding:'Funding over time'};
  $('trend-title').textContent = titles[key];
  $('trend-legend').textContent = labels[key];
  const max = Math.max(0, ...rows.map(r => r[key]));
  const step = key === 'count' ? Math.ceil(niceStep(max)) : niceStep(max);
  const axisMax = Math.ceil(Math.max(max, 1) / step) * step;
  const W = 760, H = 258, left = 55, right = 12, top = 15, bottom = 42;
  const width = W - left - right, height = H - top - bottom;
  const slot = width / rows.length;
  const tick = value => key === 'funding' ? (value >= 1000 ? `$${number(value / 1000)}k` : usd(value)) : number(value);
  const fmt = value => key === 'funding' ? usd(value, 2) : number(value);
  const peak = rows.reduce((a, b) => b[key] > a[key] ? b : a, rows[0]);
  let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(labels[key])} by submission month. ${esc(rows.map(r => `${dateLabel(r.month)}: ${fmt(r[key])}`).join('; '))}"><title>${esc(titles[key])}</title>`;
  for (let v = 0; v <= axisMax + .001; v += step) {
    const y = top + height - (v / axisMax) * height;
    svg += `<line x1="${left}" x2="${W-right}" y1="${y}" y2="${y}" class="gridline"/><text x="${left-10}" y="${y+4}" text-anchor="end">${tick(v)}</text>`;
  }
  rows.forEach((r, i) => {
    const x = left + i * slot + slot * .19;
    const barHeight = r[key] / axisMax * height;
    if (r[key] > 0) svg += `<rect class="chart-bar${r.month === peak.month ? ' peak' : ''}" x="${x.toFixed(2)}" y="${(top+height-barHeight).toFixed(2)}" width="${(slot*.62).toFixed(2)}" height="${barHeight.toFixed(2)}" rx="3" tabindex="0" role="graphics-symbol" data-month="${r.month}" data-value="${r[key]}" aria-label="${esc(dateLabel(r.month))}: ${esc(fmt(r[key]))}"><title>${dateLabel(r.month)}: ${esc(fmt(r[key]))}</title></rect>`;
    if (rows.length <= 12 || i % 2 === 0 || i === rows.length-1) {
      const label = new Intl.DateTimeFormat('en-US',{month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(r.month+'-01T00:00:00Z'));
      svg += `<text x="${(left+(i+.5)*slot).toFixed(2)}" y="${top+height+26}" text-anchor="middle">${label}</text>`;
    }
  });
  svg += '</svg>';
  $('trend-chart').innerHTML = svg;
  $('trend-insight').textContent = max ? `Peak: ${dateLabel(peak.month)} · ${key==='funding' ? shortUsd(peak[key]) : number(peak[key])}` : 'No awarded proposals in this selection';
  $('trend-data').innerHTML = `<table><caption class="sr-only">Monthly data for the current selection</caption><thead><tr><th>Submission month</th><th>Proposals</th><th>Attendances</th><th>Funding (USD)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${dateLabel(r.month)}</td><td>${r.count}</td><td>${number(r.attendance)}</td><td>${usd(r.funding,2)}</td></tr>`).join('')}</tbody></table>`;
  const tooltip = $('chart-tooltip');
  $('trend-chart').querySelectorAll('.chart-bar').forEach(bar => {
    const show = () => {
      tooltip.innerHTML = `<strong>${dateLabel(bar.dataset.month, true)}</strong>${esc(fmt(Number(bar.dataset.value)))} ${key === 'funding' ? 'recorded funding' : key === 'attendance' ? 'reported attendances' : 'awarded proposals'}`;
      tooltip.hidden = false;
      const r = bar.getBoundingClientRect();
      tooltip.style.left = Math.min(Math.max(12,r.x+r.width/2-80),innerWidth-242) + 'px';
      tooltip.style.top = Math.max(12,r.top-82) + 'px';
    };
    bar.addEventListener('mouseenter',show);
    bar.addEventListener('focus',show);
    bar.addEventListener('mouseleave',()=>tooltip.hidden=true);
    bar.addEventListener('blur',()=>tooltip.hidden=true);
  });
}

function renderRegions(s) {
  const groups = groupAwarded(currentRecords,'region');
  let start = 0;
  const gradient = groups.map(g => {
    const end = start + g.count / s.awarded * 100;
    const segment = `${regionColors[g.name]} ${start.toFixed(3)}% ${end.toFixed(3)}%`;
    start = end;
    return segment;
  }).join(',');
  $('region-donut').innerHTML = `<div class="donut" style="background:${groups.length ? `conic-gradient(${gradient})` : '#ededf2'}" role="img" aria-label="${esc(groups.length ? groups.map(g=>`${g.name}: ${g.count} awarded proposals`).join('; ') : 'No awarded proposals')}"><div class="donut-center"><strong>${number(s.awarded)}</strong><span>awarded proposals</span></div></div>`;
  const visible = groups.length ? groups : Object.keys(regionColors).filter(name => !state.region || name===state.region).map(name=>({name,count:0}));
  $('region-legend').innerHTML = visible.map(g=>`<button type="button" class="region-row" data-region="${esc(g.name)}" title="${state.region===g.name ? 'Show all regions' : 'Filter to '+esc(g.name)}" aria-pressed="${state.region===g.name}"><i class="legend-dot" style="background:${regionColors[g.name]}" aria-hidden="true"></i><span>${esc(g.name)}</span><strong>${g.count}</strong><span>${s.awarded ? (g.count/s.awarded*100).toFixed(1) : '0.0'}%</span></button>`).join('');
  $('region-legend').querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{
    state.region = state.region===b.dataset.region ? '' : b.dataset.region;
    $('region').value=state.region;
    state.page=1;
    render();
  }));
}

function renderCountries() {
  const metric=state.countryMetric;
  const groups=groupAwarded(currentRecords,'country',metric);
  const shown=state.allCountries ? groups : groups.slice(0,10);
  const max=groups[0]?.[metric] || 1;
  const names={count:'PROPOSALS',attendance:'ATTENDANCES',funding:'FUNDING (USD)'};
  $('country-value-title').textContent=names[metric];
  $('countries-subtitle').textContent=`${state.allCountries ? 'All '+groups.length : 'Top '+Math.min(10,groups.length)} countries by ${metric==='count' ? 'awarded proposals' : metric==='attendance' ? 'reported attendance' : 'recorded funding'}`;
  $('country-chart').innerHTML=shown.length ? shown.map((g,i)=>`<div class="country-row"><span class="country-rank">${String(i+1).padStart(2,'0')}</span><span class="country-name">${esc(g.name)}</span><strong class="country-value">${metric==='funding' ? usd(g[metric]) : number(g[metric])}</strong><div class="country-track" aria-hidden="true"><div class="country-fill" style="width:${(g[metric]/max*100).toFixed(2)}%"></div></div></div>`).join('') : '<p class="empty-state">No countries in this selection.</p>';
  $('all-countries').hidden=groups.length<=10;
  $('all-countries').textContent=state.allCountries ? 'Show top 10 countries' : `View all ${groups.length} countries`;
  $('all-countries').setAttribute('aria-expanded',String(state.allCountries));
}

function renderFunding(s) {
  $('funding-total').textContent=usd(s.funding,2);
  $('funding-cost').textContent=usd(s.cost,2);
  $('funding-rewards').textContent=usd(s.rewards,2);
  const pc=s.funding ? s.cost/s.funding*100 : 0;
  const pr=s.funding ? s.rewards/s.funding*100 : 0;
  $('funding-cost-pct').textContent=pc.toFixed(1)+'%';
  $('funding-rewards-pct').textContent=pr.toFixed(1)+'%';
  $('funding-bar').innerHTML=`<span style="width:${pc}%"></span><span style="width:${pr}%"></span>`;
  $('funding-ratio').textContent=s.perAttendance===null ? '—' : usd(s.perAttendance,2);
  $('ratio-note').textContent=s.attendance ? `${usd(s.reportedFunding,2)} ÷ ${number(s.attendance)} attendances. ${s.unreported ? `${s.unreported} awarded ${s.unreported===1?'record without attendance is':'records without attendance are'} excluded.` : 'All selected awarded records report attendance.'}` : 'No positive attendance is recorded for this selection.';
}

const decimal = value => value === null ? '—' : new Intl.NumberFormat('en-US', {minimumFractionDigits:1, maximumFractionDigits:1}).format(value);
const averageUsd = value => value === null ? '—' : usd(value,2);

function renderAverages() {
  const monthCount = timeline(currentRecords, state.year).length;
  const a = averages(currentRecords, monthCount);
  $('average-cost').textContent = averageUsd(a.averageCost);
  $('average-funding').textContent = averageUsd(a.averageFunding);
  $('average-reward').textContent = averageUsd(a.averageReward);
  $('average-attendance').textContent = decimal(a.averageAttendance);
  $('average-cost-per-attendance').textContent = averageUsd(a.costPerAttendance);
  $('average-per-month').textContent = decimal(a.perMonth);
  $('average-scope').textContent = `${number(a.count)} awarded entries · ${monthCount} reporting months. Some entries cover a series or a collaboration.`;
  $('average-attendance-note').textContent = `${number(a.reported)} entries with reported attendance`;
  $('average-month-note').textContent = `Across all ${monthCount} months in the selected period`;
}

function renderAverageGroups() {
  const key = state.averageGroup;
  const groups = groupAverages(currentRecords, key, state.averageSort);
  const shown = state.allAverageGroups ? groups : groups.slice(0,10);
  const names = {region:'Region',country:'Country',campaign:'Campaign',month:'Submission month'};
  $('average-group-heading').textContent = names[key];
  $('average-group-rows').innerHTML = shown.map(g => `<tr><th scope="row">${esc(key === 'month' ? dateLabel(g.name) : g.name)}</th><td>${number(g.count)}</td><td>${averageUsd(g.averageCost)}</td><td>${averageUsd(g.averageFunding)}</td><td>${decimal(g.averageAttendance)}</td><td>${averageUsd(g.costPerAttendance)}</td></tr>`).join('');
  $('average-group-empty').hidden = groups.length > 0;
  $('average-group-count').textContent = `${shown.length} of ${groups.length} ${key==='country' ? 'countries' : key==='region' ? 'regions' : key==='campaign' ? 'campaigns' : 'months'}`;
  $('average-show-all').hidden = groups.length <= 10;
  $('average-show-all').textContent = state.allAverageGroups ? 'Show top 10' : `Show all ${groups.length}`;
  $('average-show-all').setAttribute('aria-expanded', String(state.allAverageGroups));
  $('average-group-note').textContent = 'Cost excludes organizer rewards; funding includes them. Attendance averages use entries with positive reported attendance.' + (key==='country' ? ' Regional collaborations are excluded from country breakdowns.' : '');
}

function renderOutcomes(s) {
  $('outcomes-title').textContent=number(s.submissions)+' submitted records';
  $('outcome-items').innerHTML=[[s.awarded,'Awarded'],[s.rejected,'Rejected'],[s.resubmitted,'Resubmitted / to resubmit'],[s.cancelled,'Cancelled']].map(([n,label])=>`<div class="outcome"><strong>${number(n)}</strong><span>${label}</span></div>`).join('');
}

function getTableRecords() {
  const status=$('status').value, query=$('search').value.trim().toLocaleLowerCase();
  const rows=currentRecords.filter(r=>(!status || (status==='resubmitted' ? /resubmitted/i.test(r.status) : r.status===status)) && (!query || [r.name,r.country,r.city,r.campaign,r.region].some(s=>s.toLocaleLowerCase().includes(query))));
  const sort=$('sort').value;
  return rows.sort((a,b)=>sort==='attendance' ? (b.attendance||0)-(a.attendance||0) || b.month.localeCompare(a.month) : sort==='funding' ? (b.funding||0)-(a.funding||0) || b.month.localeCompare(a.month) : b.month.localeCompare(a.month) || a.sourceRow-b.sourceRow);
}

function renderTable() {
  tableRecords=getTableRecords();
  const pageSize=8,totalPages=Math.max(1,Math.ceil(tableRecords.length/pageSize));
  state.page=Math.min(Math.max(1,state.page),totalPages);
  const first=(state.page-1)*pageSize, rows=tableRecords.slice(first,first+pageSize);
  $('record-rows').innerHTML=rows.map(r=>{
    const awarded=r.status===AWARDED;
    const label=awarded ? 'Awarded' : r.status==='Will be resubmitted' ? 'To resubmit' : r.status;
    return `<tr><td><span class="record-title">${esc(r.name)}</span>${r.campaign==='Road to Sub0' ? '<span class="record-campaign">Road to Sub0</span>' : ''}</td><td><span class="record-location">${esc(r.country)}</span><span class="location-city">${esc(r.city)}</span></td><td>${dateLabel(r.month)}</td><td class="numeric">${r.attendance>0 ? number(r.attendance) : '—'}</td><td class="numeric"${!awarded ? ' title="Source field only; excluded from awarded funding totals"' : ''}>${r.funding===null ? '—' : usd(r.funding,2)}</td><td><span class="record-status${awarded ? ' awarded' : ''}">${esc(label)}</span></td><td>${r.bountyUrl ? `<a class="source-link" href="${esc(r.bountyUrl)}" target="_blank" rel="noopener noreferrer" aria-label="On-chain record for ${esc(r.name)}">Record</a>` : '<span title="No on-chain link provided">—</span>'}</td></tr>`;
  }).join('');
  $('empty-records').hidden=tableRecords.length>0;
  $('table-count').textContent=tableRecords.length ? `${first+1}–${Math.min(first+pageSize,tableRecords.length)} of ${number(tableRecords.length)} ${tableRecords.length===1 ? 'record' : 'records'}` : '0 matching records';
  $('page-count').textContent=`Page ${state.page} of ${totalPages}`;
  $('previous').disabled=state.page<=1;
  $('next').disabled=state.page>=totalPages;
}

function downloadCsv() {
  const columns=[['Source spreadsheet row','sourceRow'],['Event / proposal','name'],['Status','status'],['Submission month','month'],['Region','region'],['Country / region','country'],['City / source location','city'],['Campaign','campaign'],['Reported attendance','attendance'],['Event cost USD','cost'],['Organizer reward USD','reward'],['Recorded amount USD (non-awarded rows excluded from headline totals)','funding'],['On-chain source URL','bountyUrl']];
  const cell=v=>{
    let text=String(v??'');
    if (/^[=+@\-\t\r]/.test(text)) text="'"+text;
    return '"'+text.replace(/"/g,'""')+'"';
  };
  const csv='\ufeff'+[columns.map(c=>cell(c[0])).join(','),...tableRecords.map(r=>columns.map(c=>cell(r[c[1]])).join(','))].join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
  const link=document.createElement('a');link.href=url;link.download=`polkadot-meetups-${state.year||'2024-2025'}.csv`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  notify(`Downloaded ${number(tableRecords.length)} filtered records`);
}

async function init() {
  const response=await fetch('./data.json');
  if(!response.ok)throw new Error('Dataset could not be loaded');
  dataset=await response.json();
  const regions=Object.keys(regionColors);
  $('region').innerHTML='<option value="">All regions</option>'+regions.map(r=>`<option value="${esc(r)}">${esc(r)}</option>`).join('');
  const params=new URL(location.href).searchParams;
  for(const key of ['year','region','campaign']) {
    const value=params.get(key)||'';
    if([...$(key).options].some(o=>o.value===value)) {state[key]=value;$(key).value=value;}
    $(key).addEventListener('change',()=>{state[key]=$(key).value;state.page=1;render();});
  }
  $('reset').addEventListener('click',()=>{
    for(const key of ['year','region','campaign']){state[key]='';$(key).value='';}
    state.page=1;$('search').value='';$('status').value=AWARDED;$('sort').value='newest';render();
  });
  document.querySelectorAll('[data-trend]').forEach(b=>b.addEventListener('click',()=>{
    state.trend=b.dataset.trend;
    document.querySelectorAll('[data-trend]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));
    $('chart-tooltip').hidden=true;
    renderTrend();
  }));
  $('country-metric').addEventListener('change',()=>{state.countryMetric=$('country-metric').value;renderCountries();});
  $('all-countries').addEventListener('click',()=>{state.allCountries=!state.allCountries;renderCountries();});
  $('average-group').addEventListener('change',()=>{state.averageGroup=$('average-group').value;state.allAverageGroups=false;renderAverageGroups();});
  $('average-sort').addEventListener('change',()=>{state.averageSort=$('average-sort').value;renderAverageGroups();});
  $('average-show-all').addEventListener('click',()=>{state.allAverageGroups=!state.allAverageGroups;renderAverageGroups();});
  for(const id of ['status','sort'])$(id).addEventListener('change',()=>{state.page=1;renderTable();});
  $('search').addEventListener('input',()=>{state.page=1;renderTable();});
  $('previous').addEventListener('click',()=>{state.page--;renderTable();});
  $('next').addEventListener('click',()=>{state.page++;renderTable();});
  $('download').addEventListener('click',downloadCsv);
  $('trend-data-toggle').addEventListener('click',()=>{
    const open=$('trend-data').hidden;
    $('trend-data').hidden=!open;
    $('trend-data-toggle').setAttribute('aria-expanded',String(open));
    $('trend-data-toggle').textContent=open ? 'Hide chart data' : 'View chart data';
  });
  $('share').addEventListener('click',async()=>{
    try{await navigator.clipboard.writeText(location.href);notify('Link copied. Your current filters are included.');}
    catch{const input=document.createElement('input');input.value=location.href;input.style.position='fixed';input.style.opacity='0';document.body.append(input);input.select();const ok=document.execCommand('copy');input.remove();notify(ok?'Link copied':'Copy the page address from your browser to share.');}
  });
  document.addEventListener('keydown',e=>{if(e.key==='Escape')$('chart-tooltip').hidden=true;});
  window.addEventListener('scroll',()=>{$('chart-tooltip').hidden=true;},{passive:true});
  render();
}

init().catch(error=>{
  console.error(error);
  $('filter-summary').textContent='The interactive dataset could not load. Reload the page to try again.';
  $('filter-summary').style.color='#ba0063';
  notify('Could not load chart data. Please reload.');
});
