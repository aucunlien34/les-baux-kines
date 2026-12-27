package fr.lesbauxkines.sms;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Toast;

/** Exigé d'une application SMS par défaut ; n'existe que pendant un nettoyage. */
public class Ecrire extends Activity {
    @Override protected void onCreate(Bundle b) { super.onCreate(b); Toast.makeText(this, "Nettoyage des SMS en cours : réessayez dans un instant.", Toast.LENGTH_LONG).show(); finish(); }
}
