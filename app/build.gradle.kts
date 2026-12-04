import java.util.Base64
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) file.inputStream().use(::load)
}

fun configValue(name: String, fallback: String = ""): String =
    listOf(
        providers.environmentVariable(name).orNull,
        providers.gradleProperty(name).orNull,
        localProperties.getProperty(name)
    ).firstOrNull { !it.isNullOrBlank() } ?: fallback

fun String.asBuildConfigString(): String =
    "\"${replace("\\", "\\\\").replace("\"", "\\\"")}\""

val generatedFirebaseAssetsDir = layout.buildDirectory.dir("generated/firebaseAssets")
val prepareStudyLockFirebaseConfig by tasks.registering {
    val parentConfigFile = generatedFirebaseAssetsDir.map { it.file("studylock-firebase-parent-config.js") }
    outputs.file(parentConfigFile)
    doLast {
        // No AI provider key is bundled in the APK. AI goes through Firebase AI Logic / the
        // managed backend only. The Firebase web API key comes from the build environment.
        val apiKey = configValue("STUDYLOCK_FIREBASE_API_KEY").asBuildConfigString()
        val projectId = configValue("STUDYLOCK_FIREBASE_PROJECT_ID", "studylock-family").asBuildConfigString()
        val storageBucket = configValue(
            "STUDYLOCK_FIREBASE_STORAGE_BUCKET",
            "studylock-family.firebasestorage.app"
        ).asBuildConfigString()
        val configDestination = parentConfigFile.get().asFile
        configDestination.parentFile.mkdirs()
        configDestination.writeText(
            "window.__STUDYLOCK_FIREBASE_PARENT_CONFIG={" +
                "apiKey:$apiKey," +
                "authDomain:\"studylock-family.firebaseapp.com\"," +
                "projectId:$projectId," +
                "storageBucket:$storageBucket" +
            "};"
        )
    }
}

val generatedLauncherResDir = layout.buildDirectory.dir("generated/studylockLauncherRes")
val launcherIconSource = rootProject.file("app/icon/studylock_icon_proper.webp.b64")
val launcherIconFile = generatedLauncherResDir.get()
    .file("drawable-nodpi/studylock_icon_proper.webp")
    .asFile
launcherIconFile.parentFile.mkdirs()
launcherIconFile.writeBytes(
    Base64.getDecoder().decode(launcherIconSource.readText().trim())
)

android {
    namespace = "com.cyberpulse.studylock"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.studylock.student"
        minSdk = 26
        targetSdk = 35
        versionCode = 20
        versionName = "1.0.18-widget-wear"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        buildConfigField(
            "String",
            "FIREBASE_API_KEY",
            configValue("STUDYLOCK_FIREBASE_API_KEY").asBuildConfigString()
        )
        buildConfigField(
            "String",
            "FIREBASE_APP_ID",
            configValue(
                "STUDYLOCK_FIREBASE_APP_ID",
                "1:126746983812:android:05e571925837aafa98b1d1"
            ).asBuildConfigString()
        )
        buildConfigField(
            "String",
            "FIREBASE_PROJECT_ID",
            configValue("STUDYLOCK_FIREBASE_PROJECT_ID", "studylock-family").asBuildConfigString()
        )
        buildConfigField(
            "String",
            "FIREBASE_STORAGE_BUCKET",
            configValue(
                "STUDYLOCK_FIREBASE_STORAGE_BUCKET",
                "studylock-family.firebasestorage.app"
            ).asBuildConfigString()
        )
        // Ads: Google's test IDs unless STUDYLOCK_ADS_LIVE=true (set it only for real release builds;
        // clicking your own live ads can get the AdMob account suspended).
        val adsLive = configValue("STUDYLOCK_ADS_LIVE", "false").equals("true", ignoreCase = true)
        manifestPlaceholders["admobAppId"] =
            if (adsLive) "ca-app-pub-5159975921711205~9295388045" else "ca-app-pub-3940256099942544~3347511713"
        buildConfigField(
            "String",
            "ADMOB_BANNER_ID",
            (if (adsLive) "ca-app-pub-5159975921711205/1553675574" else "ca-app-pub-3940256099942544/6300978111")
                .asBuildConfigString()
        )
        buildConfigField(
            "String",
            "ADMOB_INTERSTITIAL_ID",
            (if (adsLive) "ca-app-pub-5159975921711205/8262554157" else "ca-app-pub-3940256099942544/1033173712")
                .asBuildConfigString()
        )
        // Rewarded ad unit: create a "Rewarded" unit in AdMob and pass its ID as STUDYLOCK_ADMOB_REWARDED_ID.
        // Without it, live builds simply hide the "watch an ad" button.
        buildConfigField(
            "String",
            "ADMOB_REWARDED_ID",
            (if (adsLive) configValue("STUDYLOCK_ADMOB_REWARDED_ID", "") else "ca-app-pub-3940256099942544/5224354917")
                .asBuildConfigString()
        )
        buildConfigField("int", "DICTIONARY_ASSET_VERSION", "1")
        buildConfigField(
            "String",
            "OFFLINE_LIBRARY_STORAGE_PATH",
            configValue(
                "STUDYLOCK_OFFLINE_LIBRARY_STORAGE_PATH",
                "offline-tutor-library/studylock-reference-library-v1.db"
            ).asBuildConfigString()
        )
        buildConfigField("int", "OFFLINE_LIBRARY_VERSION", "1")
    }

    sourceSets["main"].assets.srcDir(generatedFirebaseAssetsDir)
    sourceSets["main"].res.srcDir(generatedLauncherResDir)

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        buildConfig = true
    }

    packaging {
        resources.excludes += "/META-INF/{AL2.0,LGPL2.1}"
    }
}

tasks.matching {
    it.name.contains("Assets", ignoreCase = true) ||
        it.name.contains("Lint", ignoreCase = true)
}.configureEach {
    dependsOn(prepareStudyLockFirebaseConfig)
}

kotlin {
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
    }
}

dependencies {
    implementation("com.google.android.gms:play-services-ads:23.6.0")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.fragment:fragment-ktx:1.8.6")
    implementation("androidx.webkit:webkit:1.14.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.10.2")
    implementation("com.google.android.gms:play-services-wearable:20.0.1")

    implementation(platform("com.google.firebase:firebase-bom:34.18.0"))
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")
    implementation("com.google.firebase:firebase-functions")
    implementation("com.google.firebase:firebase-ai")
    implementation("com.google.firebase:firebase-storage")
    implementation("com.google.firebase:firebase-appcheck-playintegrity")
    implementation("com.google.firebase:firebase-appcheck-debug")

    testImplementation("junit:junit:4.13.2")
}
