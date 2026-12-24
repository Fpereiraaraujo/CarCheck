import ExpoModulesCore
import UIKit

private let connectTimeout: TimeInterval = 15
private let operationTimeout: TimeInterval = 8
/** O iOS dá cerca de 30 s ao app que sai da tela; depois congela tudo, inclusive o JavaScript. */
private let backgroundGrace: TimeInterval = 20

/**
 Porta serial Bluetooth LE do iPhone (ADR 0027). Quem decide o que é escrito é o núcleo
 TypeScript, pela allowlist (ADR 0004); o `CommandGuard` confere de novo antes do rádio.
 */
public final class BleSerialModule: Module {
  private let scanner = ScannerCentral()
  private var backgroundTask: UIBackgroundTaskIdentifier = .invalid
  private var backgroundTimer: Timer?

  public func definition() -> ModuleDefinition {
    Name("CarcheckBleSerial")
    Events("onDiscover", "onValue", "onDisconnect")

    OnCreate {
      self.scanner.onDiscover = { [weak self] id, name, rssi in
        self?.sendEvent("onDiscover", ["id": id, "name": name as Any, "rssi": rssi])
      }
      self.scanner.onValue = { [weak self] id, characteristic, value in
        self?.sendEvent(
          "onValue",
          ["peripheral": id, "characteristic": characteristic, "value": value.map { Int($0) }])
      }
      self.scanner.onDisconnect = { [weak self] id in
        self?.sendEvent("onDisconnect", ["peripheral": id])
      }
    }

    AsyncFunction("adapterState") { (promise: Promise) in
      self.scanner.adapterState { promise.resolve($0) }
    }.runOnQueue(.main)

    AsyncFunction("startScan") {
      self.scanner.startScan()
    }.runOnQueue(.main)

    AsyncFunction("stopScan") {
      self.scanner.stopScan()
    }.runOnQueue(.main)

    AsyncFunction("connect") { (id: String, promise: Promise) in
      self.scanner.connect(id, timeout: connectTimeout) { Self.finish(promise, $0) }
    }.runOnQueue(.main)

    AsyncFunction("disconnect") {
      self.scanner.disconnect()
    }.runOnQueue(.main)

    AsyncFunction("characteristics") { (promise: Promise) in
      self.scanner.discover(timeout: operationTimeout) { error in
        if error == nil {
          promise.resolve(self.scanner.characteristics())
        } else {
          Self.finish(promise, error)
        }
      }
    }.runOnQueue(.main)

    AsyncFunction("setNotify") {
      (service: String, characteristic: String, on: Bool, promise: Promise) in
      self.scanner.setNotify(
        on, service: service, characteristic: characteristic, timeout: operationTimeout
      ) { Self.finish(promise, $0) }
    }.runOnQueue(.main)

    AsyncFunction("write") {
      (service: String, characteristic: String, bytes: [Int], withResponse: Bool, promise: Promise)
      in
      let line = bytes.compactMap { UInt8(exactly: $0) }
      guard line.count == bytes.count, CommandGuard.allows(line) else {
        promise.reject("FORBIDDEN_COMMAND", "Comando fora da lista permitida")
        return
      }
      self.scanner.write(
        line, service: service, characteristic: characteristic, withResponse: withResponse,
        timeout: operationTimeout
      ) { Self.finish(promise, $0) }
    }.runOnQueue(.main)

    OnAppEntersBackground {
      DispatchQueue.main.async { self.releaseScannerSoon() }
    }

    OnAppEntersForeground {
      DispatchQueue.main.async { self.keepScanner() }
    }

    OnDestroy {
      let scanner = self.scanner
      DispatchQueue.main.async { scanner.disconnect() }
    }
  }

  private static func finish(_ promise: Promise, _ error: ScannerError?) {
    if let error {
      promise.reject(error.rawValue, "Bluetooth: \(error.rawValue)")
    } else {
      promise.resolve(nil)
    }
  }

  /**
   "Bluetooth esquecido" (ADR 0026): congelado, o app não consegue mais encerrar a conexão e o
   scanner ficaria preso, gastando a bateria do carro. Solta antes de o iOS congelar.
   */
  private func releaseScannerSoon() {
    keepScanner()
    backgroundTask = UIApplication.shared.beginBackgroundTask { [weak self] in
      self?.releaseScanner()
    }
    let timer = Timer(timeInterval: backgroundGrace, repeats: false) { [weak self] _ in
      self?.releaseScanner()
    }
    RunLoop.main.add(timer, forMode: .common)
    backgroundTimer = timer
  }

  private func releaseScanner() {
    scanner.releaseForBackground()
    keepScanner()
  }

  private func keepScanner() {
    backgroundTimer?.invalidate()
    backgroundTimer = nil
    if backgroundTask != .invalid {
      UIApplication.shared.endBackgroundTask(backgroundTask)
      backgroundTask = .invalid
    }
  }
}
