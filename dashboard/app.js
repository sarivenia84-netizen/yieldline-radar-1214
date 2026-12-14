(() => {
  'use strict';

  const payload = window.RADAR || { rows: [] };
  const allRows = Array.isArray(payload.rows) ? payload.rows : [];
  const search = document.getElementById('search');
  const category = document.getElementById('category');
  const watchlist = document.getElementById('watchlist');
  const chainFilters = document.getElementById('chainFilters');
  const boardBody = document.getElementById('boardBody');
  const detailContent = document.getElementById('detailContent');
  const emptyState = document.getElementById('emptyState');
  const resultLabel = document.getElementById('resultLabel');
  const statCount = document.getElementById('statCount');
  const statMedian = document.getElementById('statMedian');
  const statChain = document.getElementById('statChain');

  const state = {
    query: '',
    category: '',
    chain: '',
    watchlist: false,
    selectedSlug: allRows[0] ? allRows[0].slug : null,
  };
  let chainsExpanded = false;

  const wholeUsd = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 0,
  });
  const preciseUsd = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: 'USD', maximumFractionDigits: 2,
  });
  const number = new Intl.NumberFormat('en-US');
  const maxLogValue = Math.max(1, ...allRows.map((row) => Math.log10(row.implied_value_usd + 1)));

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function compactUsd(value) {
    const absolute = Math.abs(value);
    if (absolute >= 1e9) return `$${(value / 1e9).toFixed(absolute >= 1e10 ? 1 : 2)}B`;
    if (absolute >= 1e6) return `$${(value / 1e6).toFixed(absolute >= 1e8 ? 1 : 2)}M`;
    if (absolute >= 1e3) return `$${(value / 1e3).toFixed(1)}K`;
    return wholeUsd.format(value);
  }

  function changeText(value) {
    if (value === null) return '—';
    return `${value > 0 ? '+' : ''}${value.toFixed(2)}%`;
  }

  function chainCounts(rows) {
    const counts = new Map();
    for (const row of rows) {
      for (const chain of row.chains) counts.set(chain, (counts.get(chain) || 0) + 1);
    }
    return counts;
  }

  const allChainCounts = chainCounts(allRows);
  const chainNames = [...allChainCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const categories = [...new Set(allRows.map((row) => row.category))].sort();
  for (const name of categories) category.add(new Option(name, name));

  function addChainButton(value, label, count) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chain-chip';
    button.dataset.chain = value;
    button.setAttribute('aria-pressed', String(state.chain === value));
    button.textContent = count === undefined ? label : `${label} ${count}`;
    chainFilters.append(button);
  }

  function renderChainFilters() {
    chainFilters.replaceChildren();
    addChainButton('', 'All chains');
    let visible = chainsExpanded ? chainNames : chainNames.slice(0, 10);
    if (state.chain && !visible.some(([name]) => name === state.chain)) {
      visible = [...visible, [state.chain, allChainCounts.get(state.chain)]];
    }
    for (const [name, count] of visible) addChainButton(name, name, count);
    if (chainNames.length > 10) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'chain-chip more-chains';
      more.dataset.more = 'true';
      more.setAttribute('aria-expanded', String(chainsExpanded));
      more.textContent = chainsExpanded ? 'Show fewer' : `More +${chainNames.length - 10}`;
      chainFilters.append(more);
    }
  }

  function filteredRows() {
    const query = state.query.trim().toLowerCase();
    return allRows.filter((row) => {
      const matchesQuery = !query || `${row.name} ${row.slug} ${row.category}`.toLowerCase().includes(query);
      const matchesCategory = !state.category || row.category === state.category;
      const matchesChain = !state.chain || row.chains.includes(state.chain);
      const matchesWatchlist = !state.watchlist || row.watchlist;
      return matchesQuery && matchesCategory && matchesChain && matchesWatchlist;
    });
  }

  function median(rows) {
    if (!rows.length) return 0;
    const values = rows.map((row) => row.implied_value_usd).sort((a, b) => a - b);
    const middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  }

  function renderStats(rows) {
    statCount.textContent = `${rows.length} / ${allRows.length}`;
    statMedian.textContent = rows.length ? compactUsd(median(rows)) : '—';
    const leader = [...chainCounts(rows)].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    statChain.textContent = leader ? `${leader[0]} · ${leader[1]}` : '—';
  }

  function rowChains(row) {
    const shown = row.chains.slice(0, 3).map((chain) => `<span class="row-chain">${escapeHtml(chain)}</span>`).join('');
    const remainder = row.chains.length > 3 ? `<span class="row-chain">+${row.chains.length - 3}</span>` : '';
    return shown + remainder;
  }

  function renderBoard(rows) {
    boardBody.innerHTML = rows.map((row) => {
      const selected = row.slug === state.selectedSlug;
      const changeClass = row.change_7d === null ? 'change-null' : row.change_7d >= 0 ? 'change-positive' : 'change-negative';
      const barWidth = Math.max(2, Math.log10(row.implied_value_usd + 1) / maxLogValue * 100).toFixed(1);
      return `<tr data-slug="${escapeHtml(row.slug)}" class="${selected ? 'selected' : ''}" tabindex="${selected ? '0' : '-1'}" aria-selected="${selected}">
        <td class="rank-cell">${String(row.rank).padStart(3, '0')}</td>
        <td>
          <div class="protocol-name"><strong title="${escapeHtml(row.name)}">${escapeHtml(row.name)}</strong>${row.watchlist ? '<span class="watch-star" title="Watchlist protocol">★</span>' : ''}</div>
          <div class="row-chains">${rowChains(row)}</div>
        </td>
        <td class="category-cell">${escapeHtml(row.category)}</td>
        <td class="money-cell" title="${escapeHtml(preciseUsd.format(row.tvl_usd))}">${compactUsd(row.tvl_usd)}</td>
        <td class="change-cell ${changeClass}">${changeText(row.change_7d)}</td>
        <td class="value-cell" title="${escapeHtml(wholeUsd.format(row.implied_value_usd))}">
          ${compactUsd(row.implied_value_usd)}
          <div class="value-track" aria-hidden="true"><span class="value-fill" style="width:${barWidth}%"></span></div>
        </td>
      </tr>`;
    }).join('');
    emptyState.hidden = rows.length !== 0;
    const watchCount = rows.filter((row) => row.watchlist).length;
    resultLabel.textContent = `${rows.length} of ${allRows.length} entries · ${watchCount} watchlist marks`;
  }

  function factor(value) {
    return Number(value).toFixed(6);
  }

  function farmStep(step) {
    const match = step.match(/^Cost: (.+?) · Duration: (.+?) · ([\s\S]+)$/);
    if (!match) return `<li><p class="step-copy">${escapeHtml(step)}</p></li>`;
    return `<li>
      <div class="step-badges"><span class="step-badge">Cost · ${escapeHtml(match[1])}</span><span class="step-badge time">Time · ${escapeHtml(match[2])}</span></div>
      <p class="step-copy">${escapeHtml(match[3])}</p>
    </li>`;
  }

  function renderDetail(row) {
    if (!row) {
      detailContent.innerHTML = '<h2 id="detailTitle">Select a ledger entry</h2><p class="detail-empty">No protocol is selected in this filtered view. Clear a filter or choose a row to reopen its file.</p>';
      return;
    }
    const model = row.model;
    const listed = row.listed_at || 'Unknown listing date';
    const change = row.change_7d === null ? 'No 7d reading' : changeText(row.change_7d);
    detailContent.innerHTML = `
      <div class="detail-kicker"><span>File ${String(row.rank).padStart(3, '0')} · ${escapeHtml(row.category)}</span><span>${row.watchlist ? '★ Watchlist' : 'Open radar'}</span></div>
      <h2 id="detailTitle">${escapeHtml(row.name)}</h2>
      <p class="detail-slug">${escapeHtml(row.slug)} · PRE-TOKEN · ${escapeHtml(listed)}</p>
      <div class="detail-chains">${row.chains.map((chain) => `<span>${escapeHtml(chain)}</span>`).join('')}</div>
      <div class="detail-metrics">
        <div><span>Total value locked</span><strong>${compactUsd(row.tvl_usd)}</strong></div>
        <div><span>Seven-day change</span><strong>${change}</strong></div>
        <div><span>Protocol age</span><strong>${number.format(row.age_days)} days</strong></div>
      </div>

      <section class="detail-section" aria-labelledby="mathTitle">
        <h3 id="mathTitle">The model, with numbers</h3>
        <p class="formula-note">Every figure on the ledger resolves to this same five-part calculation.</p>
        <div class="formula-box">
          <span class="formula-label">Yieldline-v1.1 / substituted formula</span>
          <div class="formula-general">max(1, round(TVL × base × growth × freshness × chain))</div>
          <div class="formula-substituted">max(1, round(${escapeHtml(preciseUsd.format(row.tvl_usd))} × ${factor(model.base_multiple)} × ${factor(model.growth_mult)} × ${factor(model.freshness_mult)} × ${factor(model.chain_mult)}))</div>
          <strong class="formula-result">= ${escapeHtml(wholeUsd.format(row.implied_value_usd))}</strong>
          <div class="factor-grid">
            <span>Growth / 60% weight<b>${change} → ×${factor(model.growth_mult)}</b></span>
            <span>Freshness / 540d decay<b>${number.format(row.age_days)}d → ×${factor(model.freshness_mult)}</b></span>
            <span>Chain footprint / 5% each<b>${Math.min(row.chains.length, 6)} counted → ×${factor(model.chain_mult)}</b></span>
          </div>
        </div>
      </section>

      <section class="detail-section" aria-labelledby="bridgeTitle">
        <h3 id="bridgeTitle">Value bridge</h3>
        <div class="value-bridge">
          <div class="bridge-item"><span>Observed TVL</span><strong>${compactUsd(row.tvl_usd)}</strong></div>
          <span class="bridge-arrow" aria-hidden="true">→</span>
          <div class="bridge-item"><span>Implied value</span><strong>${compactUsd(row.implied_value_usd)}</strong></div>
        </div>
      </section>

      <section class="detail-section" aria-labelledby="farmTitle">
        <h3 id="farmTitle">The 30-day field plan</h3>
        <p class="farm-intro">A category-and-chain-specific test with fixed costs, defined holding periods and an explicit exit.</p>
        <ol class="farm-list">${row.farm_steps.map(farmStep).join('')}</ol>
        <p class="risk-note">Research template only. Verify contracts and eligibility independently. Rewards are uncertain; never commit funds you cannot afford to lose.</p>
      </section>`;
  }

  function selectedRow(rows) {
    return rows.find((row) => row.slug === state.selectedSlug) || null;
  }

  function render(scrollSelection = false) {
    const rows = filteredRows();
    if (!selectedRow(rows)) state.selectedSlug = rows.length ? rows[0].slug : null;
    renderStats(rows);
    renderBoard(rows);
    renderDetail(selectedRow(rows));
    if (scrollSelection && state.selectedSlug) {
      const selected = [...boardBody.querySelectorAll('tr')].find((row) => row.dataset.slug === state.selectedSlug);
      if (selected) selected.scrollIntoView({ block: 'nearest' });
    }
  }

  function selectRow(slug, scrollSelection = false) {
    if (!allRows.some((row) => row.slug === slug)) return;
    state.selectedSlug = slug;
    render(scrollSelection);
  }

  function moveSelection(direction) {
    const rows = filteredRows();
    if (!rows.length) return;
    const current = rows.findIndex((row) => row.slug === state.selectedSlug);
    const next = Math.max(0, Math.min(rows.length - 1, (current < 0 ? 0 : current) + direction));
    selectRow(rows[next].slug, true);
  }

  search.addEventListener('input', () => { state.query = search.value; render(); });
  category.addEventListener('change', () => { state.category = category.value; render(); });
  watchlist.addEventListener('change', () => { state.watchlist = watchlist.checked; render(); });

  chainFilters.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.more) {
      chainsExpanded = !chainsExpanded;
    } else {
      state.chain = button.dataset.chain || '';
      render();
    }
    renderChainFilters();
  });

  boardBody.addEventListener('click', (event) => {
    const row = event.target.closest('tr[data-slug]');
    if (row) selectRow(row.dataset.slug);
  });
  boardBody.addEventListener('keydown', (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('tr[data-slug]')) {
      event.preventDefault();
      selectRow(event.target.dataset.slug);
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLSelectElement) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveSelection(event.key === 'ArrowDown' ? 1 : -1);
    }
  });

  renderChainFilters();
  render();
})();
