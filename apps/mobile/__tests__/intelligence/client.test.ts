import { verifiedGatewayUrl } from '@/intelligence/client';

describe('endereço do gateway CarCheck AI', () => {
  it('exige HTTPS em uma versão normal distribuída', () => {
    expect(verifiedGatewayUrl('https://carcheck.example/', false, false)).toBe(
      'https://carcheck.example',
    );
    expect(verifiedGatewayUrl('http://127.0.0.1:4317', false, false)).toBeNull();
    expect(verifiedGatewayUrl('http://192.168.1.10:4317', false, false)).toBeNull();
  });

  it('permite apenas o loopback e a porta definidos para o piloto Android', () => {
    expect(verifiedGatewayUrl('http://127.0.0.1:4317/', false, true)).toBe('http://127.0.0.1:4317');
    expect(verifiedGatewayUrl('http://127.0.0.1:4318', false, true)).toBeNull();
    expect(verifiedGatewayUrl('http://192.168.1.10:4317', false, true)).toBeNull();
    expect(verifiedGatewayUrl('http://127.0.0.1:4317/outro', false, true)).toBeNull();
  });
});
