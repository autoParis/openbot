package run.openbot.quickactions

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.voice.VoiceInteractionSession
import android.util.Log
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import java.io.File
import java.lang.ref.WeakReference

private const val TAG = "OpenBotAssist"
internal const val ASSIST_COMPONENT = "OpenBotAssist"
private const val APP_CLOSE_TIMEOUT_MS = 2_000L
private const val NOTES_FILE = "openbot-assist-notes.txt"
private const val NOTES_MAX_BYTES = 32_000L

/**
 * Keeps track of the app's activities. The assistant panel and the full app run the same JavaScript
 * app, so only one of them is open at a time: each closes the other before it starts.
 */
object AssistBridge {
  private var watching = false
  private val live = mutableListOf<WeakReference<Activity>>()
  private var afterClose: (() -> Unit)? = null
  @Volatile var session: WeakReference<AssistSession>? = null
  @Volatile var panel: WeakReference<AssistActivity>? = null
  @Volatile private var notesDir: File? = null

  fun note(text: String) {
    Log.i(TAG, text)
    val dir = notesDir ?: return
    try {
      val file = File(dir, NOTES_FILE)
      if (file.length() > NOTES_MAX_BYTES) file.delete()
      file.appendText("${stamp()} $text\n")
    } catch (_: Exception) {
    }
  }

  private fun stamp(): String =
    java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", java.util.Locale.US)
      .apply { timeZone = java.util.TimeZone.getTimeZone("UTC") }
      .format(java.util.Date())

  fun takeNotes(context: Context): String {
    val file = File(context.filesDir, NOTES_FILE)
    if (!file.exists()) return ""
    return try {
      file.readText().also { file.delete() }
    } catch (_: Exception) {
      ""
    }
  }

  fun watchActivities(application: Application) {
    if (watching) return
    watching = true
    notesDir = application.filesDir
    val previous = Thread.getDefaultUncaughtExceptionHandler()
    Thread.setDefaultUncaughtExceptionHandler { thread, error ->
      note("crash on ${thread.name}: ${Log.getStackTraceString(error).lineSequence().take(25).joinToString(" | ")}")
      previous?.uncaughtException(thread, error)
    }
    application.registerActivityLifecycleCallbacks(object : Application.ActivityLifecycleCallbacks {
      override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
        note("activity created: ${activity.javaClass.simpleName}")
        noteActivity(activity)
      }

      override fun onActivityDestroyed(activity: Activity) {
        note("activity destroyed: ${activity.javaClass.simpleName}, finishing ${activity.isFinishing}")
        live.removeAll { it.get() == null || it.get() === activity }
        if (others(null).isEmpty()) {
          afterClose?.let {
            afterClose = null
            it()
          }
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
    live.removeAll { it.get() == null }
    if (live.none { it.get() === activity }) live.add(WeakReference(activity))
  }

  private var keeping: Activity? = null

  private fun others(keep: Activity?): List<Activity> {
    val kept = keep ?: keeping
    return live.mapNotNull { it.get() }.filter { it !== kept && !it.isDestroyed }
  }

  fun closeOpenActivity(then: () -> Unit) = closeOthers(null, then)

  fun closeOthers(keep: Activity?, then: () -> Unit) {
    keeping = keep
    val open = others(keep)
    if (open.isEmpty()) {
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
    note("closing ${open.joinToString { it.javaClass.simpleName }} first")
    afterClose = once
    open.forEach { if (!it.isFinishing) it.finish() }
    Handler(Looper.getMainLooper()).postDelayed({
      if (!done) note("close timed out")
      afterClose = null
      once()
    }, APP_CLOSE_TIMEOUT_MS)
  }

  fun closePanel() {
    note("close panel")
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
    AssistBridge.note("session shown, flags $showFlags")
    AssistBridge.session = WeakReference(this)
    try {
      startAssistantActivity(Intent(context, AssistActivity::class.java))
      AssistBridge.note("panel started")
      hide()
    } catch (error: Exception) {
      AssistBridge.note("panel failed: $error")
      AssistBridge.openApp(context, null)
      finish()
    }
  }

  override fun onHide() {
    AssistBridge.note("session hidden")
    super.onHide()
  }

  override fun onDestroy() {
    AssistBridge.note("session ended")
    if (AssistBridge.session?.get() === this) AssistBridge.session = null
    super.onDestroy()
  }
}

/** The see-through window over the current app. It runs the app in assist mode (`OpenBotAssist`). */
class AssistActivity : ReactActivity() {
  private var ownerSession: WeakReference<AssistSession>? = null
  private var loaded = false

  override fun getMainComponentName(): String = ASSIST_COMPONENT

  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, ASSIST_COMPONENT) {
      override fun loadApp(appKey: String?) {
        val panel = this@AssistActivity
        AssistBridge.note("panel loading")
        super.loadApp(appKey)
        loaded = true
        AssistBridge.closeOthers(panel) { AssistBridge.note("other windows closed") }
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      overrideActivityTransition(OVERRIDE_TRANSITION_OPEN, R.anim.openbot_assist_in, R.anim.openbot_assist_none)
      overrideActivityTransition(OVERRIDE_TRANSITION_CLOSE, R.anim.openbot_assist_none, R.anim.openbot_assist_out)
    }
    AssistBridge.watchActivities(application)
    AssistBridge.panel = WeakReference(this)
    ownerSession = AssistBridge.session
    super.onCreate(null)
  }

  override fun onNewIntent(intent: Intent) {
    AssistBridge.note("panel asked again")
    AssistBridge.panel = WeakReference(this)
    ownerSession = AssistBridge.session
    intent.action = Intent.ACTION_ASSIST
    setIntent(intent)
    super.onNewIntent(intent)
  }

  override fun finish() {
    super.finish()
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      @Suppress("DEPRECATION")
      overridePendingTransition(R.anim.openbot_assist_none, R.anim.openbot_assist_out)
    }
  }

  override fun onStop() {
    super.onStop()
    if (loaded && !isChangingConfigurations && !isFinishing) {
      AssistBridge.note("panel left, closing")
      finish()
    }
  }

  override fun onDestroy() {
    if (AssistBridge.panel?.get() === this) AssistBridge.panel = null
    val owner = ownerSession?.get()
    if (owner != null && owner === AssistBridge.session?.get()) owner.finish()
    super.onDestroy()
  }
}
