package run.openbot.quickactions

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.voice.VoiceInteractionSession
import android.util.Log
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.lang.ref.WeakReference

private const val TAG = "OpenBotAssist"
internal const val ASSIST_COMPONENT = "OpenBotAssist"
private const val APP_CLOSE_TIMEOUT_MS = 2_000L

/**
 * Keeps track of the app's activities. The assistant panel and the full app run the same JavaScript
 * app, so only one of them is open at a time: each closes the other before it starts.
 */
object AssistBridge {
  private var watching = false
  private var activity: WeakReference<Activity>? = null
  private var afterClose: (() -> Unit)? = null
  @Volatile var session: WeakReference<AssistSession>? = null
  @Volatile var panel: WeakReference<AssistActivity>? = null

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

  fun closeOpenActivity(then: () -> Unit) {
    val current = activity?.get()
    if (current == null || current.isDestroyed || current.isFinishing) {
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

  fun closePanel() {
    val current = panel?.get()
    if (current != null) current.finish() else session?.get()?.finish()
  }

  fun openApp(context: Context, shortcutId: String?) {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return
    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    if (shortcutId != null) {
      intent.action = SHORTCUT_ACTION
      intent.putExtra(SHORTCUT_ID, shortcutId)
    } else {
      intent.action = Intent.ACTION_ASSIST
    }
    closeOpenActivity {
      try {
        context.applicationContext.startActivity(intent)
      } catch (error: Exception) {
        Log.w(TAG, "Could not open the app", error)
      }
    }
  }
}

/** Starts the see-through panel when the user holds the power button. Has no window of its own. */
class AssistSession(context: Context) : VoiceInteractionSession(context) {
  override fun onShow(args: Bundle?, showFlags: Int) {
    super.onShow(args, showFlags)
    AssistBridge.session = WeakReference(this)
    AssistBridge.closeOpenActivity {
      try {
        startAssistantActivity(Intent(context, AssistActivity::class.java))
        hide()
      } catch (error: Exception) {
        Log.w(TAG, "Could not show the assistant panel", error)
        AssistBridge.openApp(context, null)
        finish()
      }
    }
  }

  override fun onDestroy() {
    if (AssistBridge.session?.get() === this) AssistBridge.session = null
    super.onDestroy()
  }
}

/** The see-through window over the current app. It runs the app in assist mode (`OpenBotAssist`). */
class AssistActivity : ReactActivity() {
  override fun getMainComponentName(): String = ASSIST_COMPONENT

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    DefaultReactActivityDelegate(this, ASSIST_COMPONENT)

  override fun onCreate(savedInstanceState: Bundle?) {
    AssistBridge.watchActivities(application)
    AssistBridge.panel = WeakReference(this)
    super.onCreate(null)
  }

  override fun onDestroy() {
    if (AssistBridge.panel?.get() === this) AssistBridge.panel = null
    AssistBridge.session?.get()?.finish()
    super.onDestroy()
  }
}
