/* Adds what Unplugged needs to the Android project that `npx cap add android`
   generates: permissions, the "I need help now" home screen shortcut, and the
   unplugged:// link it opens. Safe to run more than once. */
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "android", "app", "src", "main");
const manifestPath = path.join(root, "AndroidManifest.xml");
if (!fs.existsSync(manifestPath)) { console.error("No Android project found. Run `npx cap add android` first."); process.exit(1); }
let m = fs.readFileSync(manifestPath, "utf8");

/* permissions: vibration, notifications, and re-scheduling reminders after a restart */
["android.permission.VIBRATE", "android.permission.POST_NOTIFICATIONS", "android.permission.RECEIVE_BOOT_COMPLETED"].forEach((p) => {
  if (!m.includes('"' + p + '"')) m = m.replace("</manifest>", '    <uses-permission android:name="' + p + '" />\n</manifest>');
});

/* the main activity: open unplugged:// links and declare the shortcuts */
const act = /<activity[\s\S]*?android:name="\.MainActivity"[\s\S]*?>/;
if (!act.test(m)) { console.error("Couldn't find MainActivity in AndroidManifest.xml"); process.exit(1); }
if (!m.includes('android:scheme="unplugged"')) {
  m = m.replace(act, (tag) => tag + `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="unplugged" />
            </intent-filter>
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />`);
}
fs.writeFileSync(manifestPath, m);

/* the shortcut itself (long-press the app icon) */
const pkg = (fs.readFileSync(path.join(__dirname, "..", "capacitor.config.json"), "utf8").match(/"appId"\s*:\s*"([^"]+)"/) || [])[1] || "io.github.yyoaavv.unplugged";
fs.mkdirSync(path.join(root, "res", "xml"), { recursive: true });
fs.writeFileSync(path.join(root, "res", "xml", "shortcuts.xml"), `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android">
    <shortcut
        android:shortcutId="help"
        android:enabled="true"
        android:icon="@mipmap/ic_launcher"
        android:shortcutShortLabel="@string/shortcut_help_short"
        android:shortcutLongLabel="@string/shortcut_help_long">
        <intent
            android:action="android.intent.action.VIEW"
            android:data="unplugged://help"
            android:targetPackage="${pkg}"
            android:targetClass="${pkg}.MainActivity" />
    </shortcut>
</shortcuts>
`);

const stringsPath = path.join(root, "res", "values", "strings.xml");
let s = fs.readFileSync(stringsPath, "utf8");
if (!s.includes("shortcut_help_short")) {
  s = s.replace("</resources>", '    <string name="shortcut_help_short">Help now</string>\n    <string name="shortcut_help_long">I need help now</string>\n</resources>');
  fs.writeFileSync(stringsPath, s);
}
console.log("Android project patched: permissions, help shortcut and unplugged:// links.");
