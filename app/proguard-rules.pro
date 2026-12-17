# Keep JS interface methods intact
-keepclassmembers class com.lmmslab.ghostbot.GhostBridge {
    @android.webkit.JavascriptInterface <methods>;
}
