package app.mosa.frame;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import java.util.HashSet;
import java.util.Set;

final class WifiConnection {
    private WifiConnection() { }
    static Set<Network> networks(Context context) {
        Set<Network> result = new HashSet<>();
        ConnectivityManager cm = context.getSystemService(ConnectivityManager.class);
        if (cm != null) for (Network network : cm.getAllNetworks()) {
            NetworkCapabilities caps = cm.getNetworkCapabilities(network);
            // Association, not internet validation: a captive portal is still a connected Wi-Fi network.
            if (caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) result.add(network);
        }
        return result;
    }
}
