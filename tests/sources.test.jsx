import { expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import DetailPanel from '../src/components/DetailPanel';
import { validateDataSchema } from '../src/config/security';

const node = (id) => ({ id, label: id, cluster: 'c' });

it('shows a source only on connections that have one, for the right direction', () => {
  const refs = new Map([['a>b', [{ title: 'Article', url: 'https://example.org/x' }]], ['b>a', undefined]]);
  render(<DetailPanel node={node('b')} builtOn={[node('a')]} ledTo={[node('a')]} refs={refs} />);
  expect(screen.getAllByRole('link').map((a) => a.href)).toEqual(['https://example.org/x']);
});

it('rejects source urls that are not https', () => {
  const edge = (url) => [{ source: 'a', target: 'b', type: 'forward', refs: [{ title: 't', url }] }];
  expect(validateDataSchema(edge('https://example.org'), 'edges').valid).toBe(true);
  expect(validateDataSchema(edge('javascript:alert(1)'), 'edges').valid).toBe(false);
});
