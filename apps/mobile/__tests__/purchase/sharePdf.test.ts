import { Share } from 'react-native';

type SharePdfModule = typeof import('@/features/purchase/sharePdf');
/** Carrega o módulo depois do jest.doMock de cada teste. */
function load(): SharePdfModule {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('@/features/purchase/sharePdf') as SharePdfModule;
}

describe('compartilhar o laudo', () => {
  afterEach(() => {
    jest.resetModules();
    jest.restoreAllMocks();
  });

  it('com os módulos nativos: gera PDF A4 e abre o compartilhar como PDF', async () => {
    const printToFileAsync = jest.fn(() => Promise.resolve({ uri: 'file:///laudo.pdf' }));
    const shareAsync = jest.fn(() => Promise.resolve());
    jest.doMock('expo-print', () => ({ printToFileAsync }));
    jest.doMock('expo-sharing', () => ({
      isAvailableAsync: () => Promise.resolve(true),
      shareAsync,
    }));
    const { shareReportPdf } = load();
    expect(await shareReportPdf('<html></html>', 'texto', 'Laudo')).toBe('PDF');
    expect(printToFileAsync).toHaveBeenCalledWith({
      html: '<html></html>',
      width: 595,
      height: 842,
    });
    expect(shareAsync).toHaveBeenCalledWith('file:///laudo.pdf', {
      mimeType: 'application/pdf',
      UTI: 'com.adobe.pdf',
      dialogTitle: 'Laudo',
    });
  });

  it('build antigo sem expo-print: compartilha o texto e não quebra', async () => {
    jest.doMock('expo-print', () => {
      throw new Error("Cannot find native module 'ExpoPrint'");
    });
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    const { shareReportPdf } = load();
    expect(await shareReportPdf('<html></html>', 'texto do laudo', 'Laudo')).toBe('TEXT_FALLBACK');
    expect(share).toHaveBeenCalledWith({ message: 'texto do laudo' });
  });

  it('falha ao gerar o PDF: devolve FAILED (a tela avisa)', async () => {
    jest.doMock('expo-print', () => ({ printToFileAsync: () => Promise.reject(new Error('x')) }));
    jest.doMock('expo-sharing', () => ({
      isAvailableAsync: () => Promise.resolve(true),
      shareAsync: jest.fn(),
    }));
    const { shareReportPdf } = load();
    expect(await shareReportPdf('<html></html>', 'texto', 'Laudo')).toBe('FAILED');
  });
});
