# R8 rules for S2C CRM.

# The web page calls window.S2CApp.* (JavascriptInterface). These must keep their names.
-keepattributes JavascriptInterface,Signature,*Annotation*,SourceFile,LineNumberTable
-keep class com.s2c.crm.MainActivity$Bridge { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Readable crash stack traces in Play Console / logcat without exposing original file names.
-renamesourcefileattribute SourceFile
