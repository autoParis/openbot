package run.openbot.quickactions

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.voice.VoiceInteractionSession
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import com.facebook.react.ReactApplication
import com.facebook.react.interfaces.fabric.ReactSurface
import java.lang.ref.WeakReference

private const val TAG = "OpenBotAssist"
private const val ASSIST_COMPONENT = "OpenBotAssist"
private const val APP_CLOSE_TIMEOUT_MS = 2_000L

/**
 * Keeps track of the app's activity. The assistant panel and the full app run the same JavaScript
 * app, so the panel closes the full app first and the full app opens only after the panel closes.
 */
object AssistBridge {
  private var watching = false
  private var activity: WeakReference<Activity>? = null
  private var afterClose: (() -> Unit)? = null
  @Volatile var session: WeakReference<AssistSession>? = null

  fun watchActivities(application: Application) {
    if (watching) return
    watching = true
    application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        this@AssistBridge.activity = WeakReference(activity)
      }

      override fun onActivityDestroyed(activity: Activity) {
        if (this@AssistBridge.activity?.get() !== activity) return
        this@AssistBridge.activity = null
        afterClose?.let {
          afterClose = null
          it()
        }
      }

      override fun onActivityStarted(activity: Activity) = Unit
      override fun onActivityResumed(activity: Activity) = Unit
      override fun onActivityPaused(activity: Activity) = Unit
      override fun onActivityStopped(activity: Activity) = Unit
      override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit
    })
  }

  fun noteActivity(activity: Activity) {
    this.activity = WeakReference(activity)
  }

  fun closeApp(then: () -> Unit) {
    val current = activity?.get()
    if (current == null || current.isDestroyed) {
      then()
      return
    }
    var done = false
    val once = {
      if (!done) {
        done = true
        then()
      }
    }
    afterClose = once
    current.finish()
    Handler(Looper.getMainLooper()).postDelayed({
      afterClose = null
      once()
    }, APP_CLOSE_TIMEOUT_MS)
  }
}

/** The panel that Android shows over the current app when the user holds the power button. */
class AssistSession(context: Context) : VoiceInteractionSession(context) {
  private var surface: ReactSurface? = null
  private var container: FrameLayout? = null

  override fun onCreate() {
    super.onCreate()
    window.window?.apply {
      setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
      setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
    }
  }

  override fun onCreateContentView(): View = FrameLayout(context).also { container = it }

  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    AssistBridge.session = WeakReference(this)
    AssistBridge.closeApp { mount() }
  }

  override fun onHide() {
    unmount()
    super.onHide()
  }

  override fun onBackPressed() {
    close()
  }

  fun close() {
    unmount()
    finish()
  }

  fun openApp(shortcutId: String?) {
    unmount()
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName)
    if (intent != null) {
      intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      if (shortcutId != null) {
        intent.action = SHORTCUT_ACTION
        intent.putExtra(SHORTCUT_ID, shortcutId)
      }
      try {
        context.startActivity(intent)
      } catch (error: Exception) {
        Log.w(TAG, "Could not open the app", error)
      }
    }
    finish()
  }

  private fun mount() {
    if (surface != null) return
    val host = (context.applicationContext as? ReactApplication)?.reactHost
    val target = container
    if (host == null || target == null) {
      openAppForAssist()
      return
    }
    try {
      host.onHostResume(null)
      val created = host.createSurface(context, ASSIST_COMPONENT, null)
      surface = created
      created.start()
      created.view?.let {
        (it.parent as? ViewGroup)?.removeView(it)
        target.addView(it, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
      }
    } catch (error: Exception) {
      Log.w(TAG, "Could not show the assistant panel", error)
      surface = null
      openAppForAssist()
    }
  }

  private fun openAppForAssist() {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return finish()
    intent.action = Intent.ACTION_ASSIST
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    try {
      context.startActivity(intent)
    } catch (error: Exception) {
      Log.w(TAG, "Could not open the app", error)
    }
    finish()
  }

  private fun unmount() {
    val current = surface ?: return
    surface = null
    try {
      current.stop()
      current.view?.let { container?.removeView(it) }
      current.clear()
      (context.applicationContext as? ReactApplication)?.reactHost?.onHostPause()
    } catch (error: Exception) {
      Log.w(TAG, "Could not stop the assistant panel", error)
    }
    if (AssistBridge.session?.get() === this) AssistBridge.session = null
  }
}
