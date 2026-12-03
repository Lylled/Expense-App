import { chartValues, describeChart, pieSlices } from '@/lib/chart';

describe('chartValues', () => {
  it('draws a negative or non-finite value as zero, not as its absolute value', () => {
    expect(chartValues([10, -50, Number.NaN, 2.5])).toEqual([10, 0, 0, 2.5]);
  });
});

describe('pieSlices', () => {
  it('splits the circle in proportion, starting from the top', () => {
    const slices = pieSlices([1, 1]);
    expect(slices).toHaveLength(2);
    expect(slices[0].start).toBeCloseTo(-Math.PI / 2);
    expect(slices[0].end).toBeCloseTo(Math.PI / 2);
    expect(slices[1].end).toBeCloseTo((3 * Math.PI) / 2);
  });

  it('leaves out zero slices, so one value among zeros is a full circle', () => {
    const slices = pieSlices([0, 40, 0]);
    expect(slices).toEqual([expect.objectContaining({ index: 1, isFullCircle: true })]);
  });

  it('has nothing to draw when every value is zero', () => {
    expect(pieSlices([0, 0])).toEqual([]);
  });
});

describe('describeChart', () => {
  it('reads out the title and every label with its value, Finnish style', () => {
    expect(
      describeChart({ type: 'bar', title: 'Kulut kuukausittain', labels: ['Loka', 'Marras'], values: [1234.5, 80] })
    ).toBe('Kuvaaja: Kulut kuukausittain. Loka 1 234,50, Marras 80,00.');
  });
});
