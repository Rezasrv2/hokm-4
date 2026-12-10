# راهنمای ساخت خروجی APK اندروید — حکم رویال ۶ نفره جوکر (نسخه 2.0.0)

این پوشه شامل پروژه آماده Android Studio / Gradle (Kotlin + WebViewAssetLoader) برای بسته نرم‌افزاری `ir.hokm.joker.royal` است.

## پیش‌نیازها
- **Android Studio** (یا Android SDK Platform 35 + Java 17)
- **Node.js 20+** (فقط در صورت ویرایش سورس وب)

## روش سریع ساخت APK
1. فایل ZIP پروژه را از پنل مدیریت دانلود و اکسترکت کنید. (اگر پروژه پیش‌ساخته باشد، فایل‌های `dist/` به صورت خودکار در مسیر `android-app/app/src/main/assets/www/` قرار گرفته‌اند.)
2. پوشه `android-app` را در **Android Studio** باز کنید (**Open Project**).
3. از منوی بالا: **Build > Build Bundle(s) / APK(s) > Build APK(s)** را انتخاب کنید.
4. یا از ترمینال داخل پوشه اصلی پروژه دستور زیر را اجرا کنید:
   ```bash
   bash android-app/build-apk.sh
   ```
5. فایل خروجی APK در مسیر زیر ساخته می‌شود:
   `android-app/app/build/outputs/apk/debug/app-debug.apk`
