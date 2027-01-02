import CoreBluetooth
import Foundation

enum ScannerError: String, Error {
  case notConnected = "NOT_CONNECTED"
  case unknownDevice = "UNKNOWN_DEVICE"
  case connectFailed = "CONNECT_FAILED"
  case timeout = "TIMEOUT"
  case unknownCharacteristic = "UNKNOWN_CHARACTERISTIC"
  case operationFailed = "OPERATION_FAILED"
  case superseded = "SUPERSEDED"
}

/**
 Conversa com um único scanner por CoreBluetooth. Tudo roda na fila principal: as chamadas do
 módulo e os retornos do sistema, então não há trava. Uma operação por vez, sempre com prazo:
 o iOS não desiste sozinho de uma conexão.
 */
final class ScannerCentral: NSObject {
  typealias Completion = (ScannerError?) -> Void

  var onDiscover: ((_ id: String, _ name: String?, _ rssi: Int) -> Void)?
  var onValue: ((_ id: String, _ characteristic: String, _ value: [UInt8]) -> Void)?
  var onDisconnect: ((_ id: String) -> Void)?

  private enum Operation { case connect, discover, notify, write }
  private struct Pending {
    let operation: Operation
    let timer: Timer
    let finish: Completion
  }

  private var central: CBCentralManager?
  private var stateWaiters: [(String) -> Void] = []
  private var found: [UUID: CBPeripheral] = [:]
  private var current: CBPeripheral?
  private var pending: Pending?
  private var servicesLeft = 0
  /** Escrita sem resposta que espera o iOS liberar espaço na fila dele. */
  private var deferredWrite: (() -> Void)?

  // MARK: Estado do Bluetooth

  /** A primeira chamada mostra o pedido de permissão do iOS; responde quando a pessoa decide. */
  func adapterState(_ done: @escaping (String) -> Void) {
    let manager = ready()
    if let state = Self.name(of: manager.state) {
      done(state)
    } else {
      stateWaiters.append(done)
    }
  }

  private func ready() -> CBCentralManager {
    if let central { return central }
    let manager = CBCentralManager(
      delegate: self, queue: .main, options: [CBCentralManagerOptionShowPowerAlertKey: false])
    central = manager
    return manager
  }

  /** Nulo enquanto o sistema ainda não decidiu. */
  private static func name(of state: CBManagerState) -> String? {
    switch state {
    case .poweredOn: return "ON"
    case .poweredOff: return "OFF"
    case .unauthorized: return "UNAUTHORIZED"
    case .unsupported: return "UNSUPPORTED"
    case .unknown, .resetting: return nil
    @unknown default: return "UNKNOWN"
    }
  }

  // MARK: Busca

  func startScan() {
    let manager = ready()
    guard manager.state == .poweredOn else { return }
    manager.scanForPeripherals(withServices: nil, options: nil)
  }

  func stopScan() {
    guard let central, central.state == .poweredOn else { return }
    central.stopScan()
  }

  // MARK: Conexão

  func connect(_ id: String, timeout: TimeInterval, _ done: @escaping Completion) {
    let manager = ready()
    guard manager.state == .poweredOn else { return done(.connectFailed) }
    // Scanner já usado antes (conectar sozinho): o iOS o conhece pelo id, sem nova busca.
    guard let uuid = UUID(uuidString: id),
      let target = found[uuid] ?? manager.retrievePeripherals(withIdentifiers: [uuid]).first
    else { return done(.unknownDevice) }
    disconnect()
    found[uuid] = target
    current = target
    target.delegate = self
    begin(.connect, timeout, done)
    manager.connect(target, options: nil)
  }

  func disconnect() {
    drop(.notConnected, notify: false)
  }

  /** App fora da tela: para a busca, solta o scanner e avisa a sessão. */
  func releaseForBackground() {
    stopScan()
    drop(.notConnected, notify: true)
  }

  /** Solta o scanner. `current` fica nulo antes do cancelamento: o retorno do iOS é ignorado. */
  private func drop(_ reason: ScannerError, notify: Bool) {
    guard let peripheral = current else { return }
    current = nil
    deferredWrite = nil
    if let central, central.state == .poweredOn { central.cancelPeripheralConnection(peripheral) }
    settle(reason)
    if notify { onDisconnect?(peripheral.identifier.uuidString) }
  }

  // MARK: Serviços e notificação

  func discover(timeout: TimeInterval, _ done: @escaping Completion) {
    guard let peripheral = connected() else { return done(.notConnected) }
    begin(.discover, timeout, done)
    peripheral.discoverServices(nil)
  }

  func characteristics() -> [[String: Any]] {
    (current?.services ?? []).flatMap { service in
      (service.characteristics ?? []).map { item in
        [
          "service": service.uuid.uuidString,
          "characteristic": item.uuid.uuidString,
          "properties": Self.names(of: item.properties),
        ]
      }
    }
  }

  private static func names(of properties: CBCharacteristicProperties) -> [String] {
    var names: [String] = []
    if properties.contains(.notify) { names.append("Notify") }
    if properties.contains(.indicate) { names.append("Indicate") }
    if properties.contains(.write) { names.append("Write") }
    if properties.contains(.writeWithoutResponse) { names.append("WriteWithoutResponse") }
    return names
  }

  func setNotify(
    _ on: Bool, service: String, characteristic: String, timeout: TimeInterval,
    _ done: @escaping Completion
  ) {
    guard let peripheral = connected() else { return done(.notConnected) }
    guard let target = find(service, characteristic) else { return done(.unknownCharacteristic) }
    begin(.notify, timeout, done)
    peripheral.setNotifyValue(on, for: target)
  }

  // MARK: Escrita

  /** Só o módulo chama, depois do `CommandGuard`. */
  func write(
    _ line: [UInt8], service: String, characteristic: String, withResponse: Bool,
    timeout: TimeInterval, _ done: @escaping Completion
  ) {
    guard let peripheral = connected() else { return done(.notConnected) }
    guard let target = find(service, characteristic) else { return done(.unknownCharacteristic) }
    begin(.write, timeout, done)
    if withResponse {
      peripheral.writeValue(Data(line), for: target, type: .withResponse)
      return
    }
    let send = { [weak self] in
      peripheral.writeValue(Data(line), for: target, type: .withoutResponse)
      self?.settle(nil, only: .write)
    }
    if peripheral.canSendWriteWithoutResponse { send() } else { deferredWrite = send }
  }

  // MARK: Apoio

  private func connected() -> CBPeripheral? {
    guard let current, current.state == .connected else { return nil }
    return current
  }

  private func find(_ service: String, _ characteristic: String) -> CBCharacteristic? {
    let same = { (uuid: CBUUID, text: String) in
      uuid.uuidString.caseInsensitiveCompare(text) == .orderedSame
    }
    return current?.services?.first { same($0.uuid, service) }?
      .characteristics?.first { same($0.uuid, characteristic) }
  }

  private func begin(
    _ operation: Operation, _ timeout: TimeInterval, _ finish: @escaping Completion
  ) {
    settle(.superseded)
    let timer = Timer(timeInterval: timeout, repeats: false) { [weak self] _ in
      self?.expire(operation)
    }
    RunLoop.main.add(timer, forMode: .common)
    pending = Pending(operation: operation, timer: timer, finish: finish)
  }

  /** Sem retorno no prazo não se sabe em que ponto a conversa parou: encerra a conexão. */
  private func expire(_ operation: Operation) {
    let wasConnecting = operation == .connect
    settle(.timeout, only: operation)
    drop(.timeout, notify: !wasConnecting)
  }

  private func settle(_ error: ScannerError?, only operation: Operation? = nil) {
    guard let done = pending, operation == nil || done.operation == operation else { return }
    pending = nil
    done.timer.invalidate()
    done.finish(error)
  }
}

extension ScannerCentral: CBCentralManagerDelegate {
  func centralManagerDidUpdateState(_ central: CBCentralManager) {
    guard let state = Self.name(of: central.state) else { return }
    let waiters = stateWaiters
    stateWaiters = []
    waiters.forEach { $0(state) }
    // Bluetooth desligado: o iOS não avisa a queda de cada aparelho.
    if central.state != .poweredOn {
      found = [:]
      drop(.notConnected, notify: true)
    }
  }

  func centralManager(
    _ central: CBCentralManager, didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any], rssi: NSNumber
  ) {
    found[peripheral.identifier] = peripheral
    let advertised = advertisementData[CBAdvertisementDataLocalNameKey] as? String
    onDiscover?(peripheral.identifier.uuidString, advertised ?? peripheral.name, rssi.intValue)
  }

  func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    guard peripheral === current else {
      central.cancelPeripheralConnection(peripheral)
      return
    }
    settle(nil, only: .connect)
  }

  func centralManager(
    _ central: CBCentralManager, didFailToConnect peripheral: CBPeripheral, error: Error?
  ) {
    guard peripheral === current else { return }
    drop(.connectFailed, notify: false)
  }

  func centralManager(
    _ central: CBCentralManager, didDisconnectPeripheral peripheral: CBPeripheral, error: Error?
  ) {
    guard peripheral === current else { return }
    drop(.notConnected, notify: true)
  }
}

extension ScannerCentral: CBPeripheralDelegate {
  func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard peripheral === current else { return }
    let services = peripheral.services ?? []
    guard error == nil, !services.isEmpty else { return settle(.operationFailed, only: .discover) }
    servicesLeft = services.count
    services.forEach { peripheral.discoverCharacteristics(nil, for: $0) }
  }

  func peripheral(
    _ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: Error?
  ) {
    guard peripheral === current else { return }
    // Um serviço que falhou só fica sem características; quem escolhe o canal é o TypeScript.
    servicesLeft -= 1
    if servicesLeft == 0 { settle(nil, only: .discover) }
  }

  func peripheral(
    _ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic,
    error: Error?
  ) {
    guard peripheral === current else { return }
    settle(error == nil ? nil : .operationFailed, only: .notify)
  }

  func peripheral(
    _ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: Error?
  ) {
    guard peripheral === current, error == nil, let data = characteristic.value else { return }
    onValue?(peripheral.identifier.uuidString, characteristic.uuid.uuidString, [UInt8](data))
  }

  func peripheral(
    _ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: Error?
  ) {
    guard peripheral === current else { return }
    settle(error == nil ? nil : .operationFailed, only: .write)
  }

  func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral) {
    guard peripheral === current else { return }
    let send = deferredWrite
    deferredWrite = nil
    send?()
  }
}
