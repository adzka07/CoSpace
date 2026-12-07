beforeSettings {
    pluginManagement {
        repositories {
            maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2/") }
            google()
            gradlePluginPortal()
        }
    }
    dependencyResolutionManagement {
        repositories {
            maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2/") }
            google()
        }
    }
}
