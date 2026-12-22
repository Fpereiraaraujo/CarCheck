import { xrayHtml } from '@/features/xray/xrayHtml.generated';

describe('página do Raio-X', () => {
  it('não acessa a internet', () => {
    expect(xrayHtml).toContain("default-src 'none'");
    expect(xrayHtml).not.toMatch(/(src|href)="https?:/);
  });
});
