package expo.modules.carcheckmonitor

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class StartFailedException(cause: Throwable?) :
  CodedException("START_FAILED", "O Android não deixou começar o monitoramento", cause)

/**
 * Ponte do serviço de monitoramento (ADR 0019). Além do serviço, abre uma tarefa "headless" do
 * React Native: sem ela, os temporizadores do JavaScript param quando o app sai da tela e o laço
 * de leitura do scanner congela. A tarefa só termina quando o monitoramento para.
 */
class CarcheckMonitorModule : Module() {
  private var taskId: Int? = null

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("sem contexto")

  override fun definition() = ModuleDefinition {
    Name("CarcheckMonitor")
    Events("onStop")

    OnCreate {
      MonitorService.listener = { reason ->
        finishTask()
        sendEvent("onStop", mapOf("reason" to reason))
      }
    }

    OnDestroy {
      MonitorService.listener = null
      finishTask()
    }

    AsyncFunction("start") { title: String, text: String, stopLabel: String, channelName: String ->
      val ctx = context
      val intent = Intent(ctx, MonitorService::class.java).apply {
        action = MonitorService.ACTION_START
        putExtra(MonitorService.EXTRA_TITLE, title)
        putExtra(MonitorService.EXTRA_TEXT, text)
        putExtra(MonitorService.EXTRA_STOP, stopLabel)
        putExtra(MonitorService.EXTRA_CHANNEL, channelName)
      }
      try {
        // Só funciona com o app visível (Android 12+); quem chama é um toque na tela.
        ContextCompat.startForegroundService(ctx, intent)
      } catch (e: Exception) {
        throw StartFailedException(e)
      }
      startTask()
      true
    }

    AsyncFunction("update") { text: String ->
      if (!MonitorService.running) return@AsyncFunction false
      val ctx = context
      ctx.startService(
        Intent(ctx, MonitorService::class.java).apply {
          action = MonitorService.ACTION_UPDATE
          putExtra(MonitorService.EXTRA_TEXT, text)
        },
      )
      true
    }

    AsyncFunction("stop") {
      val ctx = context
      ctx.stopService(Intent(ctx, MonitorService::class.java))
      MonitorService.running = false
      finishTask()
      true
    }

    /**
     * Espera que não depende dos quadros da tela: a Samsung para o Choreographer (e com ele os
     * temporizadores do JavaScript) segundos depois de o app sair da tela.
     */
    AsyncFunction("delay") { ms: Int, promise: Promise ->
      val posted = Handler(Looper.getMainLooper())
        .postDelayed({ promise.resolve(true) }, ms.toLong().coerceAtLeast(0))
      if (!posted) promise.resolve(false)
    }

    Function("isRunning") { MonitorService.running }

    Function("lastError") { MonitorService.lastError }

    /** O Android está economizando bateria do app? (Samsung e outros podem matar o serviço.) */
    Function("ignoresBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      Build.VERSION.SDK_INT < Build.VERSION_CODES.M || pm.isIgnoringBatteryOptimizations(context.packageName)
    }
  }

  private fun startTask() {
    val react = appContext.reactContext as? ReactContext ?: return
    UiThreadUtil.runOnUiThread {
      if (taskId != null) return@runOnUiThread
      try {
        taskId = HeadlessJsTaskContext.getInstance(react).startTask(
          HeadlessJsTaskConfig(TASK_KEY, Arguments.createMap(), 0, true),
        )
      } catch (_: Exception) {
        // Sem a tarefa, o monitoramento ainda funciona com o app na tela.
      }
    }
  }

  private fun finishTask() {
    val react = appContext.reactContext as? ReactContext ?: return
    UiThreadUtil.runOnUiThread {
      val id = taskId ?: return@runOnUiThread
      taskId = null
      try {
        val tasks = HeadlessJsTaskContext.getInstance(react)
        if (tasks.isTaskRunning(id)) tasks.finishTask(id)
      } catch (_: Exception) {
      }
    }
  }

  companion object {
    const val TASK_KEY = "CarCheckMonitor"
  }
}
