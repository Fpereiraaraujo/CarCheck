package expo.modules.classicserial

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.IOException
import java.util.UUID

/** UUID padrão do Serial Port Profile (SPP), usado pelos ELM327 Bluetooth clássicos. */
private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")

class NotConnectedException : CodedException("NOT_CONNECTED", "Sem conexão com o scanner", null)
class ForbiddenCommandException :
  CodedException("FORBIDDEN_COMMAND", "Comando fora da lista permitida", null)
class PermissionException : CodedException("PERMISSION_DENIED", "Sem permissão de Bluetooth", null)
class ConnectException(cause: Throwable?) :
  CodedException("CONNECT_FAILED", "Não foi possível abrir a porta serial", cause)

/**
 * Porta serial Bluetooth clássica (RFCOMM/SPP). Quem decide o que é
 * escrito é o núcleo TypeScript, pela allowlist (ADR 0004); o `CommandGuard` confere de novo.
 * Lista apenas aparelhos já pareados nas configurações do Android: não faz descoberta,
 * então não precisa de permissão de localização.
 */
class ClassicSerialModule : Module() {
  private val lock = Any()
  private var socket: BluetoothSocket? = null

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("sem contexto")

  private val adapter: BluetoothAdapter?
    get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  private fun hasConnectPermission(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) ==
      PackageManager.PERMISSION_GRANTED

  override fun definition() = ModuleDefinition {
    Name("CarcheckClassicSerial")
    Events("onData", "onDisconnect")

    AsyncFunction("adapterState") {
      val a = adapter
      when {
        a == null -> "UNSUPPORTED"
        !hasConnectPermission() -> "UNAUTHORIZED"
        a.isEnabled -> "ON"
        else -> "OFF"
      }
    }

    // Só leitura, para a tela de "Bluetooth desligado". Nomes, nunca endereços.
    AsyncFunction("adapterInfo") {
      val a = adapter
      val allowed = hasConnectPermission()
      mapOf(
        "present" to (a != null),
        "state" to if (a != null && allowed) a.state else -1,
        "paired" to if (allowed) pairedNames() else emptyList<String>(),
      )
    }

    AsyncFunction("turnOn") { turnOn() }

    AsyncFunction("bondedDevices") {
      if (!hasConnectPermission()) throw PermissionException()
      bonded()
    }

    AsyncFunction("connect") { address: String ->
      if (!hasConnectPermission()) throw PermissionException()
      open(address)
    }

    AsyncFunction("write") { bytes: List<Int> ->
      val s = synchronized(lock) { socket } ?: throw NotConnectedException()
      val line = ByteArray(bytes.size) { bytes[it].toByte() }
      if (!CommandGuard.allows(line)) throw ForbiddenCommandException()
      try {
        s.outputStream.write(line)
        s.outputStream.flush()
      } catch (e: IOException) {
        closeIfCurrent(s, notify = true)
        throw NotConnectedException()
      }
    }

    AsyncFunction("disconnect") {
      synchronized(lock) { socket }?.let { closeIfCurrent(it, notify = false) }
    }

    OnDestroy {
      synchronized(lock) { socket }?.let { closeIfCurrent(it, notify = false) }
    }
  }

  @SuppressLint("MissingPermission") // verificado em hasConnectPermission()
  private fun bonded(): List<Map<String, String>> {
    val a = adapter ?: return emptyList()
    return a.bondedDevices
      .filter { it.type != BluetoothDevice.DEVICE_TYPE_LE }
      .map { mapOf("address" to it.address, "name" to (it.name ?: "")) }
  }

  @SuppressLint("MissingPermission") // verificado em quem chama
  private fun pairedNames(): List<String> =
    try {
      adapter?.bondedDevices.orEmpty().map { it.name ?: "" }
    } catch (_: SecurityException) {
      emptyList()
    }

  /**
   * Liga o Bluetooth a pedido da pessoa (botão na tela) e espera até 8 s. Só até o Android 11:
   * centrais multimídia antigas não têm a tela do sistema que faz isso. Do 12 em diante, quem
   * liga é a pessoa, nas configurações.
   */
  @SuppressLint("MissingPermission") // BLUETOOTH_ADMIN é concedida na instalação até o Android 11
  private fun turnOn(): Boolean {
    val a = adapter ?: return false
    if (a.isEnabled) return true
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return false
    try {
      @Suppress("DEPRECATION")
      if (!a.enable()) return false
    } catch (_: SecurityException) {
      return false
    }
    repeat(32) {
      if (a.isEnabled) return true
      Thread.sleep(250)
    }
    return a.isEnabled
  }

  @SuppressLint("MissingPermission") // verificado em hasConnectPermission()
  private fun open(address: String) {
    val a = adapter ?: throw ConnectException(null)
    synchronized(lock) { socket }?.let { closeIfCurrent(it, notify = false) }
    cancelDiscoveryIfAllowed(a)
    val device = try {
      a.getRemoteDevice(address)
    } catch (e: IllegalArgumentException) {
      throw ConnectException(e)
    }
    // Alguns clones só aceitam a conexão "insegura" (sem criptografia do link).
    val s = connectSocket { device.createRfcommSocketToServiceRecord(SPP_UUID) }
      ?: connectSocket { device.createInsecureRfcommSocketToServiceRecord(SPP_UUID) }
      ?: throw ConnectException(null)
    synchronized(lock) { socket = s }
    startReader(s)
  }

  /**
   * Uma descoberta em andamento (de qualquer app) deixa o RFCOMM lento, então o Android
   * recomenda cancelá-la antes de conectar. Mas cancelDiscovery() exige BLUETOOTH_SCAN no
   * Android 12+ (BLUETOOTH_ADMIN antes), e o módulo clássico só pede BLUETOOTH_CONNECT
   * (parecer M2–M4, P2; ADR 0008). Sem a permissão, não cancela e conecta assim mesmo:
   * nunca lança SecurityException no meio da conexão.
   */
  @SuppressLint("MissingPermission") // verificado logo abaixo
  private fun cancelDiscoveryIfAllowed(a: BluetoothAdapter) {
    val permission =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) Manifest.permission.BLUETOOTH_SCAN
      else Manifest.permission.BLUETOOTH_ADMIN
    if (context.checkSelfPermission(permission) != PackageManager.PERMISSION_GRANTED) return
    try {
      if (a.isDiscovering) a.cancelDiscovery()
    } catch (_: SecurityException) {
      // Permissão revogada entre a checagem e a chamada: segue sem cancelar.
    }
  }

  private fun connectSocket(create: () -> BluetoothSocket): BluetoothSocket? {
    var s: BluetoothSocket? = null
    return try {
      s = create()
      s.connect()
      s
    } catch (e: IOException) {
      try { s?.close() } catch (_: IOException) {}
      null
    }
  }

  private fun startReader(s: BluetoothSocket) {
    Thread({
      val buffer = ByteArray(512)
      try {
        val input = s.inputStream
        while (true) {
          val n = input.read(buffer)
          if (n < 0) break
          if (n > 0) {
            val bytes = (0 until n).map { buffer[it].toInt() and 0xff }
            sendEvent("onData", mapOf("bytes" to bytes))
          }
        }
      } catch (_: IOException) {
        // Link caiu ou foi fechado.
      }
      closeIfCurrent(s, notify = true)
    }, "carcheck-classic-reader").apply { isDaemon = true }.start()
  }

  private fun closeIfCurrent(s: BluetoothSocket, notify: Boolean) {
    val wasCurrent = synchronized(lock) {
      if (socket === s) { socket = null; true } else false
    }
    try { s.close() } catch (_: IOException) {}
    if (wasCurrent && notify) sendEvent("onDisconnect", emptyMap<String, Any>())
  }
}
