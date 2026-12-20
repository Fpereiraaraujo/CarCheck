import { act, render } from '@testing-library/react-native';
import { AppState } from 'react-native';

import { ObdProvider } from '@/obd/ObdProvider';
import { UnavailableObdService } from '@/obd/UnavailableObdService';

describe('Safety Engine no ciclo de vida', () => {
  it('background cancela operações e desconecta; retorno não reconecta', async () => {
    const service = new UnavailableObdService('ADAPTER_NOT_VALIDATED');
    const cancel = jest.spyOn(service, 'cancel');
    const stopLive = jest.spyOn(service, 'stopLive');
    const disconnect = jest.spyOn(service, 'disconnect');
    const connect = jest.spyOn(service, 'connect');
    const listenerSpy = jest.spyOn(AppState, 'addEventListener');
    const view = await render(
      <ObdProvider service={service} isDev={false}>
        <></>
      </ObdProvider>,
    );
    const listener = listenerSpy.mock.calls.find(([event]) => event === 'change')?.[1];
    expect(listener).toBeDefined();
    await act(async () => listener?.('background'));
    expect(cancel).toHaveBeenCalled();
    expect(stopLive).toHaveBeenCalled();
    expect(disconnect).toHaveBeenCalled();
    await act(async () => listener?.('active'));
    expect(connect).not.toHaveBeenCalled();
    await view.unmount();
    listenerSpy.mockRestore();
  });
});
