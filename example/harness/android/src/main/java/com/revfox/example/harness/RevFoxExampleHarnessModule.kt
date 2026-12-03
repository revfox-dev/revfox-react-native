package com.revfox.example.harness

import android.content.Context
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap

class RevFoxExampleHarnessModule(private val reactContext: ReactApplicationContext) :
    NativeRevFoxExampleHarnessSpec(reactContext) {

    /** Wipes what the SDK persists, so an anonymous first launch can be reproduced without reinstalling the app. */
    override fun resetLocalState(promise: Promise) {
        reactContext.getSharedPreferences(SDK_PREFERENCES, Context.MODE_PRIVATE).edit().clear().commit()
        promise.resolve(null)
    }

    override fun log(level: String, message: String) {
        when (level) {
            "error" -> Log.e(TAG, message)
            "warn" -> Log.w(TAG, message)
            else -> Log.i(TAG, message)
        }
    }

    /** The `REVFOX_*` intent extras the app was launched with, as the native sample reads them. */
    override fun launchOptions(): WritableMap {
        val options = Arguments.createMap()
        val extras = reactContext.currentActivity?.intent?.extras ?: return options
        for (key in extras.keySet()) {
            if (key.startsWith("REVFOX_")) {
                @Suppress("DEPRECATION")
                options.putString(key, extras.get(key)?.toString())
            }
        }
        return options
    }

    companion object {
        const val NAME = NativeRevFoxExampleHarnessSpec.NAME
        const val TAG = "RevFoxExample"

        /** Where the SDK keeps everything it stores. */
        const val SDK_PREFERENCES = "com.revfox.sdk"
    }
}
