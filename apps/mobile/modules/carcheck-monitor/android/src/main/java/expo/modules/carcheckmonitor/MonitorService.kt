package expo.modules.carcheckmonitor

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat

/**
 * Serviço em primeiro plano do tipo connectedDevice (ADR 0019). Não lê nada do carro: só mantém
 * o processo do app vivo, com a notificação fixa e um wake lock parcial, enquanto o JavaScript
 * conversa com o scanner. Começa só por um toque da pessoa no app (o Android 12+ proíbe começar
 * em segundo plano) e para pelo botão "Parar", pelo app ou se a pessoa fechar o app.
 */
class MonitorService : Service() {
  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    when (intent?.action) {
      ACTION_STOP -> {
        listener?.invoke("notification")
        shutdown()
        return START_NOT_STICKY
      }
      ACTION_UPDATE -> {
        val text = intent.getStringExtra(EXTRA_TEXT) ?: current.text
        current = current.copy(text = text)
        notificationManager().notify(NOTIFICATION_ID, build(current))
        return START_NOT_STICKY
      }
      else -> {
        current = Content(
          title = intent?.getStringExtra(EXTRA_TITLE) ?: "RaioX Motor",
          text = intent?.getStringExtra(EXTRA_TEXT) ?: "",
          stopLabel = intent?.getStringExtra(EXTRA_STOP) ?: "Parar",
          channelName = intent?.getStringExtra(EXTRA_CHANNEL) ?: "Monitoramento",
          startedAt = System.currentTimeMillis(),
        )
        ensureChannel(current.channelName)
        try {
          ServiceCompat.startForeground(
            this,
            NOTIFICATION_ID,
            build(current),
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q)
              ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE
            else 0,
          )
        } catch (e: Exception) {
          // Android 14+: sem BLUETOOTH_CONNECT concedida, o tipo connectedDevice é recusado.
          lastError = e.javaClass.simpleName
          running = false
          listener?.invoke("start_failed")
          stopSelf()
          return START_NOT_STICKY
        }
        acquireWakeLock()
        running = true
        lastError = null
      }
    }
    // Se o sistema matar o processo, não volta sozinho: sem o app, não há quem leia o scanner.
    return START_NOT_STICKY
  }

  /** A pessoa fechou o app pela lista de recentes: o monitoramento para junto. */
  override fun onTaskRemoved(rootIntent: Intent?) {
    listener?.invoke("task_removed")
    shutdown()
    super.onTaskRemoved(rootIntent)
  }

  override fun onDestroy() {
    releaseWakeLock()
    running = false
    super.onDestroy()
  }

  private fun shutdown() {
    releaseWakeLock()
    running = false
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    stopSelf()
  }

  private fun acquireWakeLock() {
    if (wakeLock?.isHeld == true) return
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CarCheck:monitor").apply {
      setReferenceCounted(false)
      // Limite de segurança: uma sessão esquecida não segura o processador para sempre.
      acquire(MAX_SESSION_MS)
    }
  }

  private fun releaseWakeLock() {
    wakeLock?.let { if (it.isHeld) it.release() }
    wakeLock = null
  }

  private fun notificationManager() =
    getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

  private fun ensureChannel(name: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val channel = NotificationChannel(CHANNEL_ID, name, NotificationManager.IMPORTANCE_LOW).apply {
      setShowBadge(false)
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    }
    notificationManager().createNotificationChannel(channel)
  }

  private fun build(content: Content): Notification {
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = Intent(Intent.ACTION_VIEW, Uri.parse(OPEN_URL)).apply {
      setPackage(packageName)
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    }
    val stop = Intent(this, MonitorService::class.java).setAction(ACTION_STOP)
    val icon = resources.getIdentifier("notification_icon", "drawable", packageName)
      .takeIf { it != 0 } ?: applicationInfo.icon
    return NotificationCompat.Builder(this, CHANNEL_ID)
      .setSmallIcon(icon)
      .setContentTitle(content.title)
      .setContentText(content.text)
      .setStyle(NotificationCompat.BigTextStyle().bigText(content.text))
      // Cronômetro do próprio Android: mostra há quanto tempo está ligado sem acordar o app.
      .setShowWhen(true)
      .setWhen(content.startedAt)
      .setUsesChronometer(true)
      .setColor(ACCENT)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setContentIntent(PendingIntent.getActivity(this, 0, open, flags))
      .addAction(0, content.stopLabel, PendingIntent.getService(this, 1, stop, flags))
      .build()
  }

  data class Content(val title: String, val text: String, val stopLabel: String, val channelName: String, val startedAt: Long)

  companion object {
    /** Coral da marca. */
    const val ACCENT = 0xFFFF5A66.toInt()
    const val CHANNEL_ID = "monitoramento"
    const val NOTIFICATION_ID = 4107
    const val ACTION_START = "br.carcheck.monitor.START"
    const val ACTION_UPDATE = "br.carcheck.monitor.UPDATE"
    const val ACTION_STOP = "br.carcheck.monitor.STOP"
    const val EXTRA_TITLE = "title"
    const val EXTRA_TEXT = "text"
    const val EXTRA_STOP = "stop"
    const val EXTRA_CHANNEL = "channel"
    const val OPEN_URL = "carcheck://monitoramento"
    /** Sessão mais longa que isto perde o wake lock (o Android pode adormecer o processador). */
    const val MAX_SESSION_MS = 6L * 60 * 60 * 1000

    @Volatile var running = false
    @Volatile var lastError: String? = null
    @Volatile var current = Content("RaioX Motor", "", "Parar", "Monitoramento", 0L)

    /** Avisa o módulo (e o JavaScript) que o serviço parou por fora: botão, app fechado, erro. */
    @Volatile var listener: ((String) -> Unit)? = null
  }
}
