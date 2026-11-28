package com.thirteenthhour.game;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.agesignals.AgeSignalsAccessRequest;
import com.google.android.play.agesignals.AgeSignalsManager;
import com.google.android.play.agesignals.AgeSignalsManagerFactory;
import com.google.android.play.agesignals.AgeSignalsRequest;
import com.google.android.play.agesignals.ApplicableAgeFeaturesRequest;
import com.google.android.play.agesignals.model.AgeSignalsStatus;
import com.google.android.play.agesignals.model.ApplicableAgeFeature;
import com.google.android.play.core.review.ReviewManager;
import com.google.android.play.core.review.ReviewManagerFactory;

/**
 * The Thirteenth Hour (ship round 9): the two things the game needs from the store it came from.
 *
 * 1. THE AGE RANGE. Some places (several US states) make app stores pass a player's age range to every app, and make
 *    every app ask for it. The game is the same for every age and keeps nothing, so the answer is asked for once at
 *    start and then dropped: it is never saved, never sent anywhere, and never given to the page. Only one word about
 *    how the asking went is kept in memory ("none", "asked", "shared", "declined", "off"), for the tests.
 *    - On a Fire tablet the Amazon Appstore is asked (a content provider, no library).
 *    - Everywhere else Google Play is asked (Play Age Signals), and only where Play says sharing is the law, so
 *      nobody else ever sees a question from the store.
 * 2. A RATING. The page asks for the store's own rating card (Google Play) or the game's page in the Amazon Appstore.
 *    The page only calls this from the grown-ups' page, after its grown-up check.
 *
 * One file serves both stores: whichever store is not on the tablet simply does not answer.
 */
@CapacitorPlugin(name = "Store")
public class StorePlugin extends Plugin {

    private static final String AMAZON_STORE = "com.amazon.venezia";
    private static final Uri AMAZON_AGE = Uri.parse("content://amzn_appstore/getUserAgeData");

    private volatile String ageState = "waiting";

    @Override
    public void load() {
        // a few seconds after the app opens, so that anything the store wants to show comes up over the title
        new Handler(Looper.getMainLooper()).postDelayed(this::askAge, 6000);
    }

    // ---------- the age range ----------

    private void askAge() {
        new Thread(() -> {
            boolean amazonAnswered = false;
            try {
                amazonAnswered = askAmazon();
            } catch (Throwable ignored) {
                // no Amazon Appstore here
            }
            if (amazonAnswered) return;
            new Handler(Looper.getMainLooper()).post(() -> {
                try {
                    askPlay();
                } catch (Throwable t) {
                    ageState = "off";
                }
            });
        }, "tth-age").start();
    }

    /** true when the Amazon Appstore answered at all (so Google Play is not asked as well) */
    private boolean askAmazon() {
        Context context = getContext();
        if (context == null) return false;
        Cursor cursor = null;
        try {
            cursor = context.getContentResolver().query(AMAZON_AGE, null, null, null, null);
            if (cursor == null) return false;
            String status = "";
            if (cursor.moveToFirst()) {
                int column = cursor.getColumnIndex("responseStatus");
                if (column >= 0 && !cursor.isNull(column)) status = cursor.getString(column);
            }
            // nothing else in the row is read: the game has no use for it
            ageState = "SUCCESS".equals(status) ? "shared" : "none";
            return true;
        } finally {
            if (cursor != null) cursor.close();
        }
    }

    private void askPlay() {
        Activity activity = getActivity();
        Context context = getContext();
        if (activity == null || context == null) {
            ageState = "off";
            return;
        }
        final AgeSignalsManager manager = AgeSignalsManagerFactory.create(context.getApplicationContext());
        manager
            .getApplicableAgeFeatures(ApplicableAgeFeaturesRequest.builder().build())
            .addOnSuccessListener(features -> {
                if (features == null || features.features() == null || !features.features().contains(ApplicableAgeFeature.MANDATORY_SHARING)) {
                    ageState = "none";      // no such law where this player is: nothing is asked
                    return;
                }
                ageState = "asked";
                manager
                    .requestAgeSignalsAccess(AgeSignalsAccessRequest.builder().setActivity(activity).build())
                    .addOnSuccessListener(access -> {
                        Integer status = access == null ? null : access.ageSignalsStatus();
                        if (status == null || status != AgeSignalsStatus.SHARED) {
                            ageState = "declined";
                            return;
                        }
                        manager
                            .checkAgeSignals(AgeSignalsRequest.builder().build())
                            .addOnSuccessListener(signals -> ageState = "shared")   // read by nobody, kept nowhere
                            .addOnFailureListener(e -> ageState = "off");
                    })
                    .addOnFailureListener(e -> ageState = "off");
            })
            .addOnFailureListener(e -> ageState = "off");
    }

    /** One word about how the asking went. Never an age. */
    @PluginMethod
    public void age(PluginCall call) {
        JSObject out = new JSObject();
        out.put("state", ageState);
        call.resolve(out);
    }

    // ---------- a rating ----------

    private boolean fromAmazon() {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            String installer = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? pm.getInstallSourceInfo(context.getPackageName()).getInstallingPackageName()
                : pm.getInstallerPackageName(context.getPackageName());
            if (AMAZON_STORE.equals(installer)) return true;
            if (installer != null && !installer.isEmpty()) return false;
        } catch (Throwable ignored) {
            // fall through to the maker's name
        }
        return "Amazon".equalsIgnoreCase(Build.MANUFACTURER);
    }

    @PluginMethod
    public void review(PluginCall call) {
        final JSObject out = new JSObject();
        final Activity activity = getActivity();
        if (activity == null) {
            out.put("how", "");
            call.resolve(out);
            return;
        }
        if (fromAmazon()) {
            try {
                Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse("amzn://apps/android?p=" + activity.getPackageName()));
                page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(page);
                out.put("how", "store");
            } catch (Throwable t) {
                out.put("how", "");
            }
            call.resolve(out);
            return;
        }
        try {
            final ReviewManager manager = ReviewManagerFactory.create(activity);
            manager.requestReviewFlow().addOnCompleteListener(asked -> {
                if (!asked.isSuccessful()) {
                    out.put("how", "");
                    call.resolve(out);
                    return;
                }
                manager.launchReviewFlow(activity, asked.getResult()).addOnCompleteListener(done -> {
                    out.put("how", "asked");
                    call.resolve(out);
                });
            });
        } catch (Throwable t) {
            out.put("how", "");
            call.resolve(out);
        }
    }
}
