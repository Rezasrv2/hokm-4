
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val keystorePath = System.getenv("KEYSTORE_PATH")
val keystorePasswordValue = System.getenv("KEYSTORE_PASSWORD")
val keyAliasValue = System.getenv("KEY_ALIAS")
val keyPasswordValue = System.getenv("KEY_PASSWORD")

android {
    namespace = "ir.hokm.joker.royal"
    compileSdk = 35

    defaultConfig {
        applicationId = "ir.hokm.joker.royal"
        minSdk = 24
        targetSdk = 35
        versionCode = 220
        versionName = "2.2.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    signingConfigs {
        create("release") {
            storeType = "JKS"
            storeFile = file(keystorePath ?: "missing-keystore.jks")
            storePassword = keystorePasswordValue ?: ""
            keyAlias = keyAliasValue ?: ""
            keyPassword = keyPasswordValue ?: ""
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }

        debug {
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.activity:activity-ktx:1.9.3")
}

val syncProjectAssetsToWww by tasks.registering(Copy::class) {
    val srcAssetsDir = rootProject.projectDir.parentFile.resolve("src/assets")
    onlyIf { srcAssetsDir.exists() }
    from(srcAssetsDir)
    into(layout.projectDirectory.dir("src/main/assets/www/src/assets"))
}

tasks.named("preBuild").configure {
    dependsOn(syncProjectAssetsToWww)
}
