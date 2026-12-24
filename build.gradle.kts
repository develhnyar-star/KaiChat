plugins {id("com.google.gms.google-services")
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.example.kaichat"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.example.kaichat"
        minSdk = 23
        targetSdk = 35
        versionCode = 2
        versionName = "1.0"
    }
}