# بناء APK — وصلها (أندرويد أصلي، Java)

المسار ده مبني على نفس أسلوب كورة: Java أصلي + framework widgets، بدون AndroidX Startup وبدون Firebase InitProvider في الإقلاع، وأي إعدادات حساسة (Firebase/الإشعارات) متغلفة بـ try/catch عشان التطبيق مايقعش لو حصل خطأ في التهيئة.

## الأدوات (اتظبطت مرة، ولو الجهاز اتصفّر يتعاد)

```
/tmp/sdk/android/cmdline-tools/latest/bin/sdkmanager   # Android SDK
/tmp/sdk/android/build-tools/33.0.2                    # aapt2, d8, zipalign, apksigner
/tmp/sdk/android/platforms/android-33/android.jar
/tmp/sdk/jdk-17.0.21.1+2                                # JDK 17 (sdkmanager محتاج 17)
```

إعادة التجهيز:

```
mkdir -p /tmp/sdk && cd /tmp/sdk
curl -sL -o cmdtools.zip https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip
unzip -q cmdtools.zip && mkdir -p android/cmdline-tools && mv cmdline-tools android/cmdline-tools/latest
curl -sL -o jdk17.tar.gz "https://api.adoptium.net/v3/binary/latest/17/ga/linux/x64/jdk/hotspot/normal/eclipse?project=jdk" && tar xzf jdk17.tar.gz
export JAVA_HOME=$(ls -d /tmp/sdk/jdk-17*)
yes | ./android/cmdline-tools/latest/bin/sdkmanager --sdk_root=/tmp/sdk/android "platforms;android-33" "build-tools;33.0.2"
```

## خطوات البناء بدون Gradle

```
BT=/tmp/sdk/android/build-tools/33.0.2
AJ=/tmp/sdk/android/platforms/android-33/android.jar
export JAVA_HOME=$(ls -d /tmp/sdk/jdk-17*)

# 1) الموارد
$BT/aapt2 compile --dir res -o res.zip
$BT/aapt2 link -o base.apk -I $AJ --manifest AndroidManifest.xml \
  -R res.zip --java gen --auto-add-overlay

# 2) الكود
$JAVA_HOME/bin/javac -source 8 -target 8 -bootclasspath $AJ -cp $AJ \
  -d classes $(find src gen -name '*.java')

# 3) dex
$BT/d8 --release --min-api 21 --lib $AJ --output dexout $(find classes -name '*.class')

# 4) تجميع + توقيع
cd dexout && zip -q ../base.apk classes.dex && cd ..
$BT/zipalign -f 4 base.apk aligned.apk
keytool -genkeypair -keystore wasalha.jks -alias wasalha -keyalg RSA -keysize 2048 \
  -validity 10000 -storepass wasalha2026 -keypass wasalha2026 \
  -dname "CN=Wasalha, OU=VIZORA, O=VIZORA, L=Kafr El Zayat, C=EG"   # مرة واحدة بس وبعدين احتفظ بالملف
$BT/apksigner sign --ks wasalha.jks --ks-pass pass:wasalha2026 --out wasalha-1.0.apk aligned.apk
$BT/apksigner verify wasalha-1.0.apk
```

الملف النهائي يتحط في `assets/wasalha.apk` ويترفع، وبعدها `CONFIG.app.url = 'assets/wasalha.apk'` في `assets/data.js`.

## الشاشات المطلوبة

1. **المحلات**: بحث + تصنيفات + كروت المحلات (نفس بيانات الموقع).
2. **المحل والمنيو**: أقسام وأصناف بالسعر + إضافة للسلة + شريط سلة سفلي.
3. **السلة**: تعديل الكميات + الإجمالي.
4. **إتمام الطلب**: اسم، موبايل، عنوان، ملاحظات، طريقة الدفع (كاش / فودافون كاش برقم المحل + رقم العملية).
5. **التأكيد**: رقم الطلب + زرار واتساب المحل.

## البيانات

- `data/stores.json` على لينك ثابت (GitHub Pages) + نسخة في `assets/` تعمل أوفلاين.
- السلة في SharedPreferences.
- الطلب: يتحفظ في Firestore (`orders`) ويتبعت للمحل على واتساب برسالة جاهزة.
- رقم الطلب فريد، ومنع تكرار الطلب بالضغط مرتين (قفل الزرار + نفس رقم الطلب).

## لسه مطلوب من أحمد/الجلسة الجاية

- Firebase: Authorized domain `volex960.github.io` + مزوّد Google + Firestore (مشروع `wasalha-beaf7`).
- `google-services.json` بعد إضافة تطبيق أندرويد في المشروع (package المقترح: `com.vizora.wasalha`).
- تحديث ذاتي: `version.json` + FileProvider + intent التثبيت.
- إشعارات FCM (توكن يتسجل بعد تفعيل المستخدم للإشعارات).
