import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import DataEditor from '../src/components/DataEditor';

describe('DataEditor', () => {
  test('loads clusters JSON into editor on initial render', () => {
    const mockData = {
      clusters: [{ id: 1, name: 'Cluster A' }],
      nodes: [],
      edges: [],
      descriptions: {}
    };

    const onDataUpdate = vi.fn();

    render(<DataEditor data={mockData} onDataUpdate={onDataUpdate} />);

    const textarea = screen.getByRole('textbox');

    expect(textarea.value).toContain('"name": "Cluster A"');
  });

  test('rejects JSON of the wrong shape and applies valid JSON', () => {
    const onDataUpdate = vi.fn();
    const data = { clusters: {}, nodes: [], edges: [], descriptions: {} };
    render(<DataEditor data={data} onDataUpdate={onDataUpdate} />);
    const textarea = screen.getByRole('textbox');

    ['[1]', 'null', '{"a": null}'].forEach((value) => {
      fireEvent.change(textarea, { target: { value } });
      fireEvent.click(screen.getByText('Apply Changes'));
    });
    expect(onDataUpdate).not.toHaveBeenCalled();

    fireEvent.change(textarea, { target: { value: '{"a": {"color": "#fff", "label": "A"}}' } });
    fireEvent.click(screen.getByText('Apply Changes'));
    expect(onDataUpdate).toHaveBeenCalledWith('clusters', { a: { color: '#fff', label: 'A' } });
  });
});
