plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// ---------------------------------------------------------------------------------------------
// CENTRAL CONFIG - the only place the server address lives on the Android side.
// Switching from the Vercel URL to your own domain = change this default, or build with
//   -PapiBaseUrl=https://crm.yourdomain.com   (or env API_BASE_URL). No Kotlin changes needed.
// ---------------------------------------------------------------------------------------------
val defaultApiBaseUrl = "https://s2c-telecalling-crm.vercel.app"

val apiBaseUrl: String = (
    (project.findProperty("apiBaseUrl") as String?)
        ?: System.getenv("API_BASE_URL")
        ?: (project.findProperty("baseUrl") as String?)   // legacy flag, still accepted
        ?: defaultApiBaseUrl
    ).trim().trimEnd('/')

require(apiBaseUrl.startsWith("https://")) {
    "API base URL must start with https:// (cleartext traffic is disabled). Got: $apiBaseUrl"
}

val appVersionCode: Int = (project.findProperty("appVersionCode") as String?)?.toIntOrNull() ?: 1
val appVersionName: String = (project.findProperty("appVersionName") as String?) ?: "1.0.0"

// Release signing: a real keystore is REQUIRED. Debug-signed APKs are what banking/UPI apps and
// Play Protect treat as untrusted. Pass -PallowDebugSigning=true only for throw-away test builds.
val keystorePath: String? = System.getenv("KEYSTORE_FILE")
val allowDebugSigning: Boolean = (project.findProperty("allowDebugSigning") as String?) == "true"

android {
    namespace = "com.s2c.crm"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.s2c.crm"
        minSdk = 26
        targetSdk = 35
        versionCode = appVersionCode
        versionName = appVersionName
        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
    }

    buildFeatures { buildConfig = true }

    // Lint is not needed to produce the APK and can fail the release build on warnings-as-errors.
    lint {
        checkReleaseBuilds = false
        abortOnError = false
    }

    signingConfigs {
        if (keystorePath != null) {
            create("release") {
                storeFile = file(keystorePath)
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isDebuggable = false
            isMinifyEnabled = true        // R8: shrink + obfuscate
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            signingConfig = when {
                keystorePath != null -> signingConfigs.getByName("release")
                allowDebugSigning -> signingConfigs.getByName("debug")
                else -> null
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

// Push notifications (FCM): enabled only when app/google-services.json exists (download it from Firebase console).
if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

// Fail fast (with a clear message) instead of producing an unsigned or debug-signed release.
gradle.taskGraph.whenReady {
    val releaseRequested = hasTask(":app:assembleRelease") || hasTask(":app:bundleRelease")
    if (releaseRequested && keystorePath == null && !allowDebugSigning) {
        throw GradleException(
            "Release build needs a signing keystore. Set KEYSTORE_FILE, KEYSTORE_PASSWORD, KEY_ALIAS and " +
                "KEY_PASSWORD (see doc/ANDROID_APP_SETUP.md), or pass -PallowDebugSigning=true for a test-only build."
        )
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.work:work-runtime:2.9.1")   // background sync with retry + backoff
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")   // notification-bar actions while the app is closed
}
