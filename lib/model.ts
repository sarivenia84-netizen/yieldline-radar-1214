export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

export interface ModelBreakdown {
  base_multiple: number;
  growth_mult: number;
  freshness_mult: number;
  chain_mult: number;
}

export interface BoardRow extends SnapshotProtocol {
  rank: number;
  token_status: 'pre-token';
  age_days: number;
  implied_value_usd: number;
  model: ModelBreakdown;
  watchlist: boolean;
  farm_steps: string[];
}

export const HALFLIFE = 540;
export const MODEL_VERSION = 'yieldline-v1.1';
export const MODEL = Object.freeze({
  base_multiple: 0.22,
  growth_weight: 0.6,
  growth_floor: -60,
  growth_cap: 120,
  age_decay: 1 / HALFLIFE,
  halflife_days: HALFLIFE,
  freshness_weight: 0.35,
  unknown_age_days: 365,
  chain_fee_weight: 0.05,
});

const DAY_MS = 86_400_000;
const MIN_ROWS = 150;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, path: string): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${path} must be a non-empty string`);
  }
  return value;
}

function nullableString(value: unknown, path: string): string | null {
  if (value === null) return null;
  return requiredString(value, path);
}

function requiredNumber(value: unknown, path: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${path} must be a finite number`);
  }
  return value;
}

function nullableNumber(value: unknown, path: string): number | null {
  if (value === null) return null;
  return requiredNumber(value, path);
}

function parseProtocol(value: unknown, index: number): SnapshotProtocol {
  if (!isRecord(value)) throw new Error(`protocols[${index}] must be an object`);
  const path = `protocols[${index}]`;
  if (!Array.isArray(value.chains)) throw new Error(`${path}.chains must be an array`);
  return {
    slug: requiredString(value.slug, `${path}.slug`),
    name: requiredString(value.name, `${path}.name`),
    category: requiredString(value.category, `${path}.category`),
    chains: value.chains.map((chain, chainIndex) => requiredString(chain, `${path}.chains[${chainIndex}]`)),
    tvl_usd: requiredNumber(value.tvl_usd, `${path}.tvl_usd`),
    change_7d: nullableNumber(value.change_7d, `${path}.change_7d`),
    mcap_usd: nullableNumber(value.mcap_usd, `${path}.mcap_usd`),
    listed_at: nullableString(value.listed_at, `${path}.listed_at`),
    gecko_id: nullableString(value.gecko_id, `${path}.gecko_id`),
    symbol: nullableString(value.symbol, `${path}.symbol`),
  };
}

/** Parse and validate the sealed snapshot without adding runtime dependencies. */
export function parseSnapshot(raw: string): Snapshot {
  const value: unknown = JSON.parse(raw);
  if (!isRecord(value)) throw new Error('snapshot must be a JSON object');
  if (!Array.isArray(value.protocols)) throw new Error('snapshot.protocols must be an array');
  if (!Array.isArray(value.watchlist)) throw new Error('snapshot.watchlist must be an array');

  const asOf = requiredString(value.as_of, 'snapshot.as_of');
  if (!Number.isFinite(Date.parse(`${asOf}T00:00:00Z`))) {
    throw new Error('snapshot.as_of must be an ISO calendar date');
  }

  return {
    as_of: asOf,
    source: requiredString(value.source, 'snapshot.source'),
    floor_usd: requiredNumber(value.floor_usd, 'snapshot.floor_usd'),
    protocols: value.protocols.map(parseProtocol),
    watchlist: value.watchlist.map((slug, index) => requiredString(slug, `watchlist[${index}]`)),
  };
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function compareSlug(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function formatStep(cost: string, duration: string, action: string): string {
  const step = `Cost: ${cost} · Duration: ${duration} · ${action}`.trim();
  if (step.length < 40 || step.length > 400) {
    throw new Error(`internal farm-step length violation: ${step.length}`);
  }
  return step;
}

function gasBudget(chain: string): number {
  return new Set([
    'Arbitrum', 'Arbitrum Nova', 'Base', 'Optimism', 'Polygon', 'Solana', 'Sui',
    'Aptos', 'Avalanche', 'Binance', 'Hyperliquid L1', 'TON', 'Near', 'Sei',
  ]).has(chain) ? 3 : 12;
}

function categoryAction(protocol: SnapshotProtocol, chain: string): string {
  const { category, name } = protocol;
  if (/Lending|CDP|Collateral Markets/i.test(category)) {
    return formatStep(
      `200 USDC supplied plus up to ${gasBudget(chain)} USD gas`,
      '21 days, with utilization reviews on days 7, 14, and 21',
      `Supply exactly 200 USDC to ${name}'s primary lending market on ${chain}, leave borrowing disabled, and record utilization at each scheduled review without adding leverage.`,
    );
  }
  if (/Dexs|Liquidity Manager/i.test(category)) {
    return formatStep(
      '100 USDC plus 100 USD of the paired asset and 3 USD gas',
      '14 days',
      `Deposit both assets into one official ${name} liquidity pool on ${chain}; use a wide range where available and record fees against impermanent loss.`,
    );
  }
  if (/Staking|Restaking|BTC/i.test(category)) {
    return formatStep(
      '200 USD of the accepted staking asset plus 3 USD gas',
      '21 days',
      `Stake through ${name}'s official ${chain} contract, keep the position unleased and unlevered, and note the exact unlock period before committing funds.`,
    );
  }
  if (/Bridge/i.test(category)) {
    return formatStep(
      '100 USDC plus 8 USD gas',
      '7 days',
      `Bridge 100 USDC through ${name}'s documented ${chain} route, verify the destination receipt, then complete one genuine return transfer after day three.`,
    );
  }
  if (/Derivatives|Options|Basis Trading/i.test(category)) {
    return formatStep(
      '150 USDC plus 3 USD gas',
      '14 days',
      `Place 150 USDC in ${name}'s unlevered vault or hedged product on ${chain}; avoid perpetual leverage and record funding, fees, and drawdown daily.`,
    );
  }
  if (/Yield|Farm|Indexes|RWA|Capital Allocator|Risk Curators|Governance Incentives/i.test(category)) {
    return formatStep(
      '200 USDC plus 3 USD gas',
      '21 days',
      `Deposit 200 USDC into one official ${name} vault on ${chain}; verify the underlying ${category} exposure and leave leverage at zero throughout the test.`,
    );
  }
  return formatStep(
    '100 USDC plus 4 USD gas',
    '14 days',
    `Complete one genuine 100 USDC deposit or payment through ${name}'s official ${chain} app for this ${category} strategy; retain receipts and avoid artificial volume.`,
  );
}

/** Five concrete, bounded plans: every step states both a cost and a duration. */
function farmSteps(protocol: SnapshotProtocol): string[] {
  const chain = protocol.chains[0] ?? 'Ethereum';
  const gas = gasBudget(chain);
  return [
    formatStep(
      `250 USDC plus ${gas} USD gas`,
      '30 minutes',
      `On ${chain}, prepare a separate wallet, verify ${protocol.name}'s official app and contract addresses, fund the stated amount, and keep the gas reserve unspent.`,
    ),
    categoryAction(protocol, chain),
    formatStep(
      '4 USD gas reserve',
      '14 days, checking twice weekly',
      `Review the ${protocol.name} position on ${chain}, save dated balance and reward records, and pause if contracts, audits, or withdrawal terms change.`,
    ),
    formatStep(
      '25 USDC plus 2 USD gas',
      '7 days',
      `Make one additional genuine 25 USDC interaction through the official ${protocol.name} app on ${chain}; check published eligibility tasks and never use wash transactions.`,
    ),
    formatStep(
      'up to 8 USD gas',
      '45 minutes on day 30',
      `Review net fees, rewards, and withdrawal liquidity for ${protocol.name}; claim only verified rewards, withdraw the test position, and reconcile the wallet balance.`,
    ),
  ];
}

function ageInDays(protocol: SnapshotProtocol, asOfMs: number): { days: number; known: boolean } {
  if (protocol.listed_at === null) return { days: MODEL.unknown_age_days, known: false };
  const listedMs = Date.parse(`${protocol.listed_at}T00:00:00Z`);
  if (!Number.isFinite(listedMs)) return { days: MODEL.unknown_age_days, known: false };
  return { days: Math.max(0, Math.floor((asOfMs - listedMs) / DAY_MS)), known: true };
}

function scoreProtocol(protocol: SnapshotProtocol, asOfMs: number, watchlist: Set<string>): BoardRow {
  const age = ageInDays(protocol, asOfMs);
  const growthMult = protocol.change_7d === null
    ? 1
    : clamp(1 + (protocol.change_7d / 100) * MODEL.growth_weight, 0.5, 2.2);
  const freshnessMult = age.known
    ? 1 + MODEL.freshness_weight * Math.exp(-age.days * MODEL.age_decay)
    : 0.85;
  const chainMult = 1 + MODEL.chain_fee_weight * Math.min(protocol.chains.length, 6);
  const impliedValue = Math.max(1, Math.round(
    protocol.tvl_usd * MODEL.base_multiple * growthMult * freshnessMult * chainMult,
  ));

  return {
    ...protocol,
    rank: 0,
    token_status: 'pre-token',
    age_days: age.days,
    implied_value_usd: impliedValue,
    model: {
      base_multiple: MODEL.base_multiple,
      growth_mult: growthMult,
      freshness_mult: freshnessMult,
      chain_mult: chainMult,
    },
    watchlist: watchlist.has(protocol.slug),
    farm_steps: farmSteps(protocol),
  };
}

/** Select the mandated universe, score it, and assign stable sequential ranks. */
export function buildRadar(snapshot: Snapshot): { rows: BoardRow[]; dataJs: string } {
  const watchlist = new Set(snapshot.watchlist);
  const bySlug = new Map(snapshot.protocols.map((protocol) => [protocol.slug, protocol]));
  const preToken = snapshot.protocols.filter((protocol) => protocol.gecko_id === null && protocol.symbol === null);
  const selected = new Map<string, SnapshotProtocol>();

  for (const slug of snapshot.watchlist) {
    const protocol = bySlug.get(slug);
    if (!protocol) throw new Error(`watchlist slug is absent from protocols: ${slug}`);
    selected.set(slug, protocol);
  }

  const belowFloor = preToken
    .filter((protocol) => protocol.tvl_usd < snapshot.floor_usd)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || compareSlug(a.slug, b.slug));
  for (const protocol of belowFloor) {
    if (selected.size >= MIN_ROWS) break;
    if (!selected.has(protocol.slug)) selected.set(protocol.slug, protocol);
  }

  const asOfMs = Date.parse(`${snapshot.as_of}T00:00:00Z`);
  const scored = [...selected.values()].map((protocol) => scoreProtocol(protocol, asOfMs, watchlist));
  scored.sort((a, b) => b.implied_value_usd - a.implied_value_usd || compareSlug(a.slug, b.slug));
  const rows = scored.map((row, index) => ({ ...row, rank: index + 1 }));

  return { rows, dataJs: dataScript(rows) };
}

/** A deterministic, whitespace-free browser payload; the dashboard needs no network. */
export function dataScript(rows: BoardRow[]): string {
  return `window.RADAR = ${JSON.stringify({ version: MODEL_VERSION, constants: MODEL, rows })};\n`;
}
