/* Adds what Unplugged needs to the Android project that `npx cap add android`
   generates: permissions, the "I need help now" home screen shortcut, and the
   unplugged:// link it opens. Safe to run more than once. */
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..", "android", "app", "src", "main");
const manifestPath = path.join(root, "AndroidManifest.xml");
if (!fs.existsSync(manifestPath)) {
  console.error("No Android project found. Run `npx cap add android` first.");
  process.exit(1);
}
let m = fs.readFileSync(manifestPath, "utf8");

/* permissions: vibration, notifications, re-scheduling reminders after a restart,
   and exact alarms so reminders come on time (Android 12+) */
[
  "android.permission.VIBRATE",
  "android.permission.POST_NOTIFICATIONS",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.SCHEDULE_EXACT_ALARM"
].forEach((p) => {
  if (!m.includes('"' + p + '"'))
    m = m.replace("</manifest>", '    <uses-permission android:name="' + p + '" />\n</manifest>');
});

/* the main activity: open unplugged:// links and declare the shortcuts */
const act = /<activity[\s\S]*?android:name="\.MainActivity"[\s\S]*?>/;
if (!act.test(m)) {
  console.error("Couldn't find MainActivity in AndroidManifest.xml");
  process.exit(1);
}
if (!m.includes('android:scheme="unplugged"')) {
  m = m.replace(
    act,
    (tag) =>
      tag +
      `
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="unplugged" />
            </intent-filter>
            <meta-data android:name="android.app.shortcuts" android:resource="@xml/shortcuts" />`
  );
}
fs.writeFileSync(manifestPath, m);

/* the shortcut itself (long-press the app icon) */
const pkg =
  (fs.readFileSync(path.join(__dirname, "..", "capacitor.config.json"), "utf8").match(/"appId"\s*:\s*"([^"]+)"/) ||
    [])[1] || "io.github.yyoaavv.unplugged";
fs.mkdirSync(path.join(root, "res", "xml"), { recursive: true });
fs.writeFileSync(
  path.join(root, "res", "xml", "shortcuts.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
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
`
);

/* ---------- strings for the shortcut and the widget, in every language ---------- */
const T = {
  en: [
    "Help now",
    "I need help now",
    "Your streak, with Clean and Slipped buttons",
    "Clean",
    "Slipped",
    "days",
    "Logged clean ✓",
    "Slip logged ✓",
    "Open Unplugged to set up your widget",
    "Good day",
    "Hard day",
    "Logged ✓",
    "today"
  ],
  he: [
    "עזרה עכשיו",
    "אני צריך/ה עזרה עכשיו",
    "הרצף שלך, עם כפתורי נקי ונפלתי",
    "נקי",
    "נפלתי",
    "ימים",
    "נרשם: נקי ✓",
    "נרשמה נפילה ✓",
    "פתחו את Unplugged כדי להגדיר את הווידג׳ט",
    "יום טוב",
    "יום קשה",
    "נרשם ✓",
    "היום"
  ],
  es: [
    "Ayuda ya",
    "Necesito ayuda ahora",
    "Tu racha, con botones Limpio y Recaí",
    "Limpio",
    "Recaí",
    "días",
    "Registrado: limpio ✓",
    "Recaída registrada ✓",
    "Abre Unplugged para configurar el widget",
    "Buen día",
    "Día difícil",
    "Registrado ✓",
    "hoy"
  ],
  zh: [
    "现在求助",
    "我现在需要帮助",
    "你的连续天数，附带“坚持”和“失误”按钮",
    "坚持",
    "失误",
    "天",
    "已记录：坚持 ✓",
    "已记录失误 ✓",
    "打开 Unplugged 完成小组件设置",
    "顺利的一天",
    "艰难的一天",
    "已记录 ✓",
    "今天"
  ],
  hi: [
    "अभी मदद",
    "मुझे अभी मदद चाहिए",
    "आपकी लगातार दिनों की गिनती, ‘साफ़’ और ‘फिसला’ बटनों के साथ",
    "साफ़",
    "फिसला",
    "दिन",
    "साफ़ दर्ज ✓",
    "फिसलना दर्ज ✓",
    "विजेट सेट करने के लिए Unplugged खोलें",
    "अच्छा दिन",
    "मुश्किल दिन",
    "दर्ज ✓",
    "आज"
  ],
  ar: [
    "مساعدة الآن",
    "أحتاج إلى مساعدة الآن",
    "سلسلة أيامك، مع زرّي «نظيف» و«انتكست»",
    "نظيف",
    "انتكست",
    "يوم",
    "سُجّل: نظيف ✓",
    "سُجّلت انتكاسة ✓",
    "افتح Unplugged لإعداد الأداة",
    "يوم جيد",
    "يوم صعب",
    "سُجّل ✓",
    "اليوم"
  ],
  fr: [
    "Aide",
    "J’ai besoin d’aide maintenant",
    "Votre série, avec les boutons Propre et Rechute",
    "Propre",
    "Rechute",
    "jours",
    "Enregistré : propre ✓",
    "Rechute enregistrée ✓",
    "Ouvrez Unplugged pour configurer le widget",
    "Bonne journée",
    "Journée difficile",
    "Enregistré ✓",
    "aujourd’hui"
  ],
  pt: [
    "Ajuda agora",
    "Preciso de ajuda agora",
    "Sua sequência, com botões Limpo e Recaí",
    "Limpo",
    "Recaí",
    "dias",
    "Registrado: limpo ✓",
    "Recaída registrada ✓",
    "Abra o Unplugged para configurar o widget",
    "Dia bom",
    "Dia difícil",
    "Registrado ✓",
    "hoje"
  ],
  ru: [
    "Помощь",
    "Мне нужна помощь сейчас",
    "Ваша серия с кнопками «Чисто» и «Сорвался»",
    "Чисто",
    "Сорвался",
    "дн.",
    "Записано: чисто ✓",
    "Срыв записан ✓",
    "Откройте Unplugged, чтобы настроить виджет",
    "Хороший день",
    "Трудный день",
    "Записано ✓",
    "сегодня"
  ],
  bn: [
    "এখনই সাহায্য",
    "আমার এখনই সাহায্য দরকার",
    "আপনার ধারাবাহিক দিন, ‘পরিষ্কার’ ও ‘পিছলে গেছি’ বোতামসহ",
    "পরিষ্কার",
    "পিছলে গেছি",
    "দিন",
    "নথিভুক্ত: পরিষ্কার ✓",
    "পদস্খলন নথিভুক্ত ✓",
    "উইজেট সেট করতে Unplugged খুলুন",
    "ভালো দিন",
    "কঠিন দিন",
    "নথিভুক্ত ✓",
    "আজ"
  ]
};
const NAMES = [
  "shortcut_help_short",
  "shortcut_help_long",
  "widget_desc",
  "widget_clean",
  "widget_slip",
  "widget_days",
  "widget_done_clean",
  "widget_done_slip",
  "widget_open",
  "widget_good",
  "widget_hard",
  "widget_done",
  "widget_today"
];
const esc = (x) => x.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "\\'").replace(/"/g, '\\"');
function writeStrings(folder, list) {
  const dir = path.join(root, "res", folder);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "strings.xml");
  let body = NAMES.map((n, i) => `    <string name="${n}">${esc(list[i])}</string>`).join("\n");
  if (folder === "values" && fs.existsSync(file)) {
    let x = fs.readFileSync(file, "utf8");
    NAMES.forEach((n) => {
      x = x.replace(new RegExp('\\s*<string name="' + n + '">[\\s\\S]*?</string>'), "");
    });
    fs.writeFileSync(file, x.replace("</resources>", body + "\n</resources>"));
  } else fs.writeFileSync(file, `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${body}\n</resources>\n`);
}
Object.keys(T).forEach((l) => {
  if (l === "en") writeStrings("values", T.en);
  else if (l === "he") {
    writeStrings("values-he", T.he);
    writeStrings("values-iw", T.he);
  } else writeStrings("values-" + l, T[l]);
});

/* ---------- home-screen widget ----------
   A widget layout may only use the views RemoteViews allows (LinearLayout,
   FrameLayout, TextView, ImageView, Button and a few more). A plain <View>
   makes Android refuse the whole widget ("Couldn't add widget"). */
const javaDir = path.join(root, "java", ...pkg.split("."));
fs.mkdirSync(javaDir, { recursive: true });
fs.mkdirSync(path.join(root, "res", "layout"), { recursive: true });
fs.mkdirSync(path.join(root, "res", "drawable"), { recursive: true });
const shape = (c, r) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle"><solid android:color="${c}" /><corners android:radius="${r}dp" /></shape>\n`;
fs.writeFileSync(path.join(root, "res", "drawable", "widget_bg.xml"), shape("#1F2421", 22));
fs.writeFileSync(path.join(root, "res", "drawable", "widget_btn_clean.xml"), shape("#7DA487", 14));
fs.writeFileSync(path.join(root, "res", "drawable", "widget_btn_slip.xml"), shape("#3A413D", 14));
fs.writeFileSync(
  path.join(root, "res", "layout", "unplugged_widget.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root" android:layout_width="match_parent" android:layout_height="match_parent"
    android:orientation="vertical" android:padding="14dp" android:background="@drawable/widget_bg">
    <TextView android:id="@+id/widget_name" android:layout_width="match_parent" android:layout_height="wrap_content"
        android:textSize="13sp" android:textColor="#C9D1CC" android:maxLines="1" android:ellipsize="end" />
    <LinearLayout android:layout_width="match_parent" android:layout_height="0dp" android:layout_weight="1"
        android:orientation="horizontal" android:gravity="center_vertical">
        <TextView android:id="@+id/widget_num" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:textSize="38sp" android:textStyle="bold" android:textColor="#F3F4F2" />
        <TextView android:id="@+id/widget_lbl" android:layout_width="wrap_content" android:layout_height="wrap_content"
            android:layout_marginStart="8dp" android:textSize="15sp" android:textColor="#C9D1CC" />
    </LinearLayout>
    <LinearLayout android:id="@+id/widget_btns" android:layout_width="match_parent" android:layout_height="40dp" android:orientation="horizontal">
        <TextView android:id="@+id/widget_clean" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1"
            android:gravity="center" android:textSize="14sp" android:textStyle="bold" android:textColor="#11140F" android:background="@drawable/widget_btn_clean" />
        <TextView android:id="@+id/widget_slip" android:layout_width="0dp" android:layout_height="match_parent" android:layout_weight="1"
            android:layout_marginStart="8dp"
            android:gravity="center" android:textSize="14sp" android:textStyle="bold" android:textColor="#F3F4F2" android:background="@drawable/widget_btn_slip" />
    </LinearLayout>
    <TextView android:id="@+id/widget_done" android:layout_width="match_parent" android:layout_height="40dp"
        android:gravity="center_vertical" android:textSize="14sp" android:textColor="#9FC3AA" android:visibility="gone" />
</LinearLayout>
`
);
fs.writeFileSync(
  path.join(root, "res", "xml", "unplugged_widget_info.xml"),
  `<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:minWidth="250dp" android:minHeight="110dp" android:targetCellWidth="4" android:targetCellHeight="2"
    android:updatePeriodMillis="1800000" android:initialLayout="@layout/unplugged_widget"
    android:resizeMode="horizontal|vertical" android:widgetCategory="home_screen" android:description="@string/widget_desc" />
`
);
fs.writeFileSync(
  path.join(javaDir, "UnpluggedWidget.java"),
  `package ${pkg};

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;
import java.time.Instant;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/* Home-screen widget. Reads the summary the web app saves with the Capacitor
   Preferences plugin, and records Clean / Slipped taps in a pending list that
   the app applies the next time it opens. */
public class UnpluggedWidget extends AppWidgetProvider {
    static final String PREFS = "CapacitorStorage";
    static final String ACTION = "${pkg}.WIDGET_LOG";

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) draw(c, m, id);
    }

    @Override
    public void onReceive(Context c, Intent i) {
        super.onReceive(c, i);
        if (i != null && ACTION.equals(i.getAction())) {
            log(c, i.getStringExtra("s"));
            refreshAll(c);
        }
    }

    /* redraw every widget now: called by the app after it saves, and when it's left */
    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        for (int id : m.getAppWidgetIds(new ComponentName(c, UnpluggedWidget.class))) draw(c, m, id);
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static JSONObject pick(JSONObject root) throws Exception {
        JSONArray items = root.getJSONArray("items");
        String sel = root.optString("sel", "");
        for (int k = 0; k < items.length(); k++) if (items.getJSONObject(k).optString("id").equals(sel)) return items.getJSONObject(k);
        return items.length() > 0 ? items.getJSONObject(0) : null;
    }

    static boolean loggedToday(SharedPreferences p, JSONObject it, String day) throws Exception {
        if (!it.optString("today", "").isEmpty()) return true;
        JSONArray pend = new JSONArray(p.getString("up_pending", "[]"));
        for (int k = 0; k < pend.length(); k++) {
            JSONObject e = pend.getJSONObject(k);
            if (e.optString("id").equals(it.optString("id")) && day.equals(e.optString("day"))) return true;
        }
        return false;
    }

    static void log(Context c, String s) {
        if (!"clean".equals(s) && !"slip".equals(s)) return;
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONObject root = new JSONObject(p.getString("up_widget", "{}"));
            JSONObject it = pick(root);
            if (it == null) return;
            String day = today();
            /* the summary may be from yesterday: treat that day's state as unknown */
            if (!day.equals(root.optString("day"))) it.put("today", "");
            if (loggedToday(p, it, day)) return;
            JSONArray pend = new JSONArray(p.getString("up_pending", "[]"));
            JSONObject e = new JSONObject();
            e.put("id", it.optString("id")); e.put("day", day); e.put("s", s); e.put("at", System.currentTimeMillis());
            pend.put(e);
            p.edit().putString("up_pending", pend.toString()).apply();
        } catch (Exception ex) { /* ignore */ }
    }

    static void draw(Context c, AppWidgetManager m, int id) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.unplugged_widget);
        Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        PendingIntent openPi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        v.setOnClickPendingIntent(R.id.widget_root, openPi);
        try {
            SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
            JSONObject root = new JSONObject(p.getString("up_widget", "{}"));
            JSONObject it = root.has("items") ? pick(root) : null;
            if (it == null) {
                v.setTextViewText(R.id.widget_name, c.getString(R.string.widget_open));
                v.setTextViewText(R.id.widget_num, "");
                v.setTextViewText(R.id.widget_lbl, "");
                v.setViewVisibility(R.id.widget_btns, View.GONE);
                v.setViewVisibility(R.id.widget_done, View.GONE);
            } else {
                String day = today();
                if (!day.equals(root.optString("day"))) it.put("today", "");
                long since = it.optLong("since", System.currentTimeMillis());
                long now = System.currentTimeMillis();
                /* whole days on the clock, the same count the app shows */
                ZoneId zone = ZoneId.systemDefault();
                long days = Math.max(0, ChronoUnit.DAYS.between(Instant.ofEpochMilli(Math.min(since, now)).atZone(zone), Instant.ofEpochMilli(now).atZone(zone)));
                /* names only if the person chose to show them in the app */
                boolean named = root.optInt("names", 0) == 1 && !it.optString("name").isEmpty();
                v.setTextViewText(R.id.widget_name, named ? it.optString("name") : "Unplugged");
                v.setTextViewText(R.id.widget_num, String.valueOf(days));
                v.setTextViewText(R.id.widget_lbl, c.getString(R.string.widget_days));
                String state = it.optString("today", "");
                String doneKind = "";
                if (!state.isEmpty() && day.equals(root.optString("day"))) doneKind = state;
                else {
                    JSONArray pend = new JSONArray(p.getString("up_pending", "[]"));
                    for (int k = 0; k < pend.length(); k++) {
                        JSONObject e = pend.getJSONObject(k);
                        if (e.optString("id").equals(it.optString("id")) && day.equals(e.optString("day"))) doneKind = e.optString("s");
                    }
                }
                JSONArray cut = it.optJSONArray("cut");
                if (cut != null && cut.length() == 2) {
                    /* cut down: show today's count against the limit; tap opens the app */
                    v.setViewVisibility(R.id.widget_btns, View.GONE);
                    v.setViewVisibility(R.id.widget_done, View.VISIBLE);
                    int cn = day.equals(root.optString("day")) ? cut.optInt(0) : 0;
                    v.setTextViewText(R.id.widget_done, cn + " / " + cut.optInt(1) + " " + c.getString(R.string.widget_today));
                } else if (doneKind.isEmpty()) {
                    v.setViewVisibility(R.id.widget_btns, View.VISIBLE);
                    v.setViewVisibility(R.id.widget_done, View.GONE);
                    v.setTextViewText(R.id.widget_clean, c.getString(named ? R.string.widget_clean : R.string.widget_good));
                    v.setTextViewText(R.id.widget_slip, c.getString(named ? R.string.widget_slip : R.string.widget_hard));
                    v.setOnClickPendingIntent(R.id.widget_clean, action(c, "clean", 1));
                    v.setOnClickPendingIntent(R.id.widget_slip, action(c, "slip", 2));
                } else {
                    v.setViewVisibility(R.id.widget_btns, View.GONE);
                    v.setViewVisibility(R.id.widget_done, View.VISIBLE);
                    v.setTextViewText(R.id.widget_done, c.getString(!named ? R.string.widget_done : "slip".equals(doneKind) ? R.string.widget_done_slip : R.string.widget_done_clean));
                }
            }
        } catch (Exception ex) {
            v.setTextViewText(R.id.widget_name, c.getString(R.string.widget_open));
            v.setViewVisibility(R.id.widget_btns, View.GONE);
        }
        m.updateAppWidget(id, v);
    }

    static PendingIntent action(Context c, String s, int code) {
        Intent i = new Intent(c, UnpluggedWidget.class);
        i.setAction(ACTION);
        i.putExtra("s", s);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }
}
`
);
/* a small plugin so the app can ask for a redraw right after it saves */
fs.writeFileSync(
  path.join(javaDir, "WidgetBridge.java"),
  `package ${pkg};

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "WidgetBridge")
public class WidgetBridge extends Plugin {
    @PluginMethod
    public void refresh(PluginCall call) {
        try {
            UnpluggedWidget.refreshAll(getContext());
        } catch (Exception ex) { /* no widget on the home screen */ }
        call.resolve();
    }
}
`
);
/* the main activity: register that plugin, and redraw the widget when the app is left */
fs.writeFileSync(
  path.join(javaDir, "MainActivity.java"),
  `package ${pkg};

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WidgetBridge.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    public void onPause() {
        super.onPause();
        try {
            UnpluggedWidget.refreshAll(this);
        } catch (Exception ex) { /* ignore */ }
    }
}
`
);

/* register the widget in the manifest */
let mf = fs.readFileSync(manifestPath, "utf8");
if (!mf.includes("UnpluggedWidget")) {
  mf = mf.replace(
    "</application>",
    `        <receiver android:name=".UnpluggedWidget" android:exported="true">
            <intent-filter><action android:name="android.appwidget.action.APPWIDGET_UPDATE" /></intent-filter>
            <meta-data android:name="android.appwidget.provider" android:resource="@xml/unplugged_widget_info" />
        </receiver>
    </application>`
  );
  fs.writeFileSync(manifestPath, mf);
}
console.log("Android project patched: permissions, help shortcut, unplugged:// links, widget and translated labels.");
