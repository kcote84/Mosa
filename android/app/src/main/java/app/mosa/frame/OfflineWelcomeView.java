package app.mosa.frame;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.MultiFormatWriter;
import com.google.zxing.common.BitMatrix;

/** Entirely local: the tutorial QR is available before the frame's first network connection. */
final class OfflineWelcomeView extends LinearLayout {
    static final String VIDEO_FR = "https://youtu.be/tC78mqCiFAQ";
    static final String VIDEO_EN = "https://youtu.be/YosTNFRKhJs";
    private static final int GREEN = Color.rgb(23,62,49), BLUE = Color.rgb(32,94,135), CREAM = Color.rgb(255,248,239);
    private final boolean english;
    OfflineWelcomeView(Context context, String locale, String household, boolean hasPhotos, Runnable wifi, Runnable photos, Runnable french, Runnable englishLanguage) {
        super(context); english = "en".equals(locale);
        setOrientation(VERTICAL); setGravity(Gravity.CENTER); setBackgroundColor(CREAM); setPadding(dp(24), dp(16), dp(24), dp(16));
        boolean compact = getResources().getConfiguration().screenHeightDp < 550;
        LinearLayout body = new LinearLayout(context); body.setGravity(Gravity.CENTER); body.setOrientation(HORIZONTAL);
        addView(body, new LayoutParams(-1, 0, 1f));
        LinearLayout left = new LinearLayout(context); left.setGravity(Gravity.CENTER); left.setOrientation(VERTICAL); left.setPadding(0, 0, dp(20), 0);
        body.addView(left, new LayoutParams(0, -2, 1.2f));
        ImageView mascot = new ImageView(context); mascot.setImageResource(R.drawable.mascot); mascot.setScaleType(ImageView.ScaleType.FIT_CENTER);
        left.addView(mascot, new LayoutParams(dp(compact ? 72 : 110), dp(compact ? 72 : 110)));
        left.addView(label("Mosa", compact ? 34 : 42, true));
        left.addView(label(t("Nos moments, chez vous.", "Our moments, in your home."), 22, true));
        left.addView(label(household, 18, false));
        LinearLayout languages = new LinearLayout(context); languages.setOrientation(HORIZONTAL);
        Button fr = button(english ? "Français" : "FRANÇAIS ✓", french, false);
        Button en = button(english ? "ENGLISH ✓" : "ENGLISH", englishLanguage, true);
        fr.setContentDescription("Passer en français"); en.setContentDescription("Switch to English");
        LayoutParams fl = new LayoutParams(0, -1, 1f); fl.rightMargin = dp(6); languages.addView(fr, fl);
        LayoutParams el = new LayoutParams(0, -1, 1f); el.leftMargin = dp(6); languages.addView(en, el);
        LayoutParams lp = new LayoutParams(-1, dp(48)); lp.topMargin = dp(12); left.addView(languages, lp);
        Button connect = button(t("Connexion Wi-Fi", "Connect to Wi-Fi"), wifi, true); connect.setTextSize(22);
        LayoutParams cp = new LayoutParams(-1, dp(82)); cp.topMargin = dp(12); left.addView(connect, cp);
        if (hasPhotos) {
            Button continuePhotos = button(t("Voir mes photos hors ligne", "View my offline photos"), photos, false);
            LayoutParams pp = new LayoutParams(-1, dp(48)); pp.topMargin = dp(10); left.addView(continuePhotos, pp);
        }
        LinearLayout right = new LinearLayout(context); right.setOrientation(VERTICAL); right.setGravity(Gravity.CENTER);
        body.addView(right, new LayoutParams(0, -2, 1f));
        right.addView(label(t("Votre cadeau, en vidéo", "Meet your gift"), 24, true));
        right.addView(label(english ? "English" : "Français", 18, false));
        ImageView qr = new ImageView(context); qr.setScaleType(ImageView.ScaleType.FIT_CENTER); qr.setBackgroundColor(Color.WHITE);
        qr.setContentDescription(t("Code QR de la vidéo de présentation en français", "QR code for the introduction video in English"));
        int qrDp = compact ? 208 : 260;
        LayoutParams qp = new LayoutParams(dp(qrDp), dp(qrDp)); qp.topMargin = dp(12); qp.bottomMargin = dp(12);
        right.addView(qr, qp);
        try {
            int size = dp(qrDp);
            BitMatrix matrix = new MultiFormatWriter().encode(english ? VIDEO_EN : VIDEO_FR, BarcodeFormat.QR_CODE, size, size);
            Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
            for (int y = 0; y < size; y++) for (int x = 0; x < size; x++) bitmap.setPixel(x, y, matrix.get(x, y) ? Color.BLACK : Color.WHITE);
            qr.setImageBitmap(bitmap);
        } catch (Exception e) { right.addView(label(english ? VIDEO_EN : VIDEO_FR, 18, false)); }
        right.addView(label(t("Scannez avec votre téléphone.", "Scan with your phone."), 18, false));
        right.addView(label(t("Même sans Wi-Fi sur le cadre.", "Even before connecting your frame."), 16, false));
        TextView instruction = label(t("Connectez votre cadre au Wi-Fi pour continuer.", "Connect your frame to Wi-Fi to continue."), 22, true);
        LayoutParams ip = new LayoutParams(-1, -2); ip.topMargin = dp(12); addView(instruction, ip);
    }
    private int dp(float value) { return Math.round(value * getResources().getDisplayMetrics().density); }
    private String t(String fr, String en) { return english ? en : fr; }
    private TextView label(String text, int size, boolean bold) {
        TextView label = new TextView(getContext()); label.setText(text); label.setTextSize(size); label.setTextColor(GREEN); label.setGravity(Gravity.CENTER);
        if (bold) label.setTypeface(Typeface.DEFAULT_BOLD); return label;
    }
    private Button button(String text, Runnable action, boolean primary) {
        Button button = new Button(getContext()); button.setText(text); button.setAllCaps(false); button.setTextSize(18); button.setTypeface(Typeface.DEFAULT_BOLD);
        button.setTextColor(primary ? Color.WHITE : GREEN); button.setPadding(dp(8), 0, dp(8), 0); button.setMinHeight(0); button.setMinimumHeight(0);
        GradientDrawable background = new GradientDrawable(); background.setColor(primary ? BLUE : Color.rgb(231,237,224)); background.setCornerRadius(dp(12));
        button.setBackground(background); button.setOnClickListener(v -> action.run()); return button;
    }
}
