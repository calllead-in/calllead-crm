# R8 rules for the CallLead app.

# The web page calls window.CallLeadApp.* (JavascriptInterface). These must keep their names.
-keepattributes JavascriptInterface,Signature,*Annotation*,SourceFile,LineNumberTable
-keep class com.calllead.crm.MainActivity$Bridge { *; }
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Readable crash stack traces in Play Console / logcat without exposing original file names.
-renamesourcefileattribute SourceFile
