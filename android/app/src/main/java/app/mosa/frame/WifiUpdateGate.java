package app.mosa.frame;

import java.util.HashSet;
import java.util.Set;

/** One check per usable Wi-Fi connection, independent of the daily/nightly check. */
final class WifiUpdateGate {
    private final Set<String> usable = new HashSet<>();
    boolean update(String network, boolean internetReady) {
        boolean before = !usable.isEmpty();
        if (internetReady) usable.add(network); else usable.remove(network);
        return !before && !usable.isEmpty();
    }
}
