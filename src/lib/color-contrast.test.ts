import { contrastRatio } from './color-contrast';

describe('contrastRatio', () => {
  it('gives 21:1 for black on white', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
  });

  it('gives 1:1 for identical colors', () => {
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  });

  it('does not depend on argument order', () => {
    expect(contrastRatio('#1F4D3F', '#F3F5F2')).toBeCloseTo(
      contrastRatio('#F3F5F2', '#1F4D3F'),
      10,
    );
  });
});
