// Checks src/data. Structural problems fail the run; content that needs a human is only reported.
// Usage: npm run check:data [-- --verbose]
import { readFileSync } from 'node:fs';
import { validateDataSchema } from '../src/config/security.js';

const load = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}.json`, import.meta.url), 'utf8'));
const [nodes, edges, clusters] = ['nodes', 'edges', 'clusters'].map(load);
const byId = new Map(nodes.map((n) => [n.id, n]));
const verbose = process.argv.includes('--verbose');

const duplicates = (keys) => keys.filter((k, i) => keys.indexOf(k) !== i);
const name = (e) => `${e.source} -> ${e.target}`;
const connected = new Set(edges.flatMap((e) => [e.source, e.target]));
const types = ['forward', 'accelerates', 'backlink'];

const errors = {
  'duplicate node id': duplicates(nodes.map((n) => n.id)),
  'unknown cluster': nodes.filter((n) => !clusters[n.cluster]).map((n) => n.id),
  'link to a missing node': edges.filter((e) => !byId.has(e.source) || !byId.has(e.target)).map(name),
  'self-link': edges.filter((e) => e.source === e.target).map(name),
  'duplicate link': duplicates(edges.map(name)),
  'unknown link type': edges.filter((e) => !types.includes(e.type)).map(name),
  'invalid source on a link': validateDataSchema(edges, 'edges').errors.filter((e) => e.includes('refs')),
};

const review = {
  'no year': nodes.filter((n) => n.year === undefined).map((n) => n.id),
  'no description': nodes.filter((n) => !n.description).map((n) => n.id),
  'cut-off description': nodes.filter((n) => /(\.\.\.|…)$/.test(n.description || '')).map((n) => n.id),
  'no links': nodes.filter((n) => !connected.has(n.id)).map((n) => n.id),
  'effect dated before its cause': edges
    .filter((e) => e.type !== 'backlink' && byId.get(e.source)?.year > byId.get(e.target)?.year)
    .map((e) => `${e.source} (${byId.get(e.source).year}) -> ${e.target} (${byId.get(e.target).year})`),
  'link without a source': edges.filter((e) => !e.refs?.length).map(name),
  'ambiguous description': nodes.filter((n) => /^.{0,80}\b(may refer to\b|refers? to:)/i.test(n.description || '')).map((n) => n.id),
  'shared label': duplicates(nodes.map((n) => n.label.toLowerCase())),
};

const print = (title, groups) => {
  console.log(`\n${title}`);
  Object.entries(groups).forEach(([label, items]) => {
    console.log(`  ${String(items.length).padStart(4)}  ${label}`);
    if (verbose) items.forEach((item) => console.log(`          ${item}`));
  });
};

console.log(`${nodes.length} nodes, ${edges.length} links`);
print('Errors', errors);
print('Needs human review (not a failure)', review);
if (Object.values(errors).some((items) => items.length)) process.exit(1);
