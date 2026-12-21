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

class SafetyBlockedException : CodedException("ADAPTER_NOT_VALIDATED", "Transmissão física bloqueada", null)
class NotConnectedException : CodedException("NOT_CONNECTED", "Sem conexão com o scanner", null)
class PermissionException : CodedException("PERMISSION_DENIED", "Sem permissão de Bluetooth", null)
class ConnectException(cause: Throwable?) :
  CodedException("CONNECT_FAILED", "Não foi possível abrir a porta serial", cause)

/**
 * Porta serial Bluetooth clássica (RFCOMM/SPP). Só transporta bytes: não conhece comandos.
 * Quem decide o que é escrito é o núcleo TypeScript, pela allowlist (ADR 0004).
 * Lista apenas aparelhos já pareados nas configurações do Android: não faz descoberta,
 * então não precisa de permissão de localização.
 */
class ClassicSerialModule : Module() {
  private val lock = Any()
  private var socket: BluetoothSocket? = null
  private val experimentalReadLines = setOf(
    "ATZ", "ATI", "ATE0", "ATL0", "ATS0", "ATH0", "ATH1", "ATSP0",
    "ATDP", "ATRV", "0100", "0120", "0140", "0101", "0104", "0105",
    "010C", "010D", "0111", "0142", "0121", "0131", "014E", "010B",
    "010F", "0110", "010E", "0106", "0107", "0133", "012F", "03",
    "07", "0A", "020200", "020000", "020400", "020500", "020600", "020700",
    "020B00", "020C00", "020D00", "020F00", "021100", "0600", "0620", "0640",
    "0660", "0680", "06A0", "06C0", "06E0", "0601", "0602", "0603",
    "0604", "0605", "0606", "0607", "0608", "0609", "060A", "060B",
    "060C", "060D", "060E", "060F", "0610", "0621", "0622", "0623",
    "0624", "0631", "0632", "0633", "0634", "0635", "0636", "0637",
    "0638", "0639", "063A", "063B", "063C", "063D", "06A1", "06A2",
    "06A3", "06A4", "06A5", "06A6", "06A7", "06A8",
  )

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("sem contexto")

  private val adapter: BluetoothAdapter?
    get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

  private fun hasConnectPermission(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.S ||
      context.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) ==
      PackageManager.PERMISSION_GRANTED

  private fun requireValidatedPhysicalAdapter(): Unit {
    throw SafetyBlockedException()
  }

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

    AsyncFunction("bondedDevices") {
      if (!hasConnectPermission()) throw PermissionException()
      bonded()
    }

    // P0: no physical adapter has a validated profile. Do not open sockets or emit bytes.
    AsyncFunction("connect") { _: String ->
      requireValidatedPhysicalAdapter()
    }

    AsyncFunction("write") { _: List<Int> ->
      requireValidatedPhysicalAdapter()
    }
    // Experimental entry point. The old raw bridge stays blocked.
    AsyncFunction("connectExperimental") { address: String ->
      if (!BuildConfig.CERATO_EXPERIMENTAL) throw SafetyBlockedException()
      if (!hasConnectPermission()) throw PermissionException()
      open(address)
    }

    AsyncFunction("writeExperimental") { bytes: List<Int> ->
      if (!BuildConfig.CERATO_EXPERIMENTAL) throw SafetyBlockedException()
      if (bytes.size !in 2..16 || bytes.last() != 13 || bytes.any { it !in 0..127 })
        throw SafetyBlockedException()
      val line = bytes.dropLast(1).map { it.toChar() }.joinToString("")
      if (line !in experimentalReadLines) throw SafetyBlockedException()
      val s = synchronized(lock) { socket } ?: throw NotConnectedException()
      try {
        s.outputStream.write(ByteArray(bytes.size) { bytes[it].toByte() })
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
