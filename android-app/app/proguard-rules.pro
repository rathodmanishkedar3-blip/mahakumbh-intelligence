# Keep MainActivity and WebView interfaces intact
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
