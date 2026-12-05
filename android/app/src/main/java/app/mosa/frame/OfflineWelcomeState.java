package app.mosa.frame;

/** A choice to view cached photos lasts until the next Wi-Fi connection change or fresh start. */
final class OfflineWelcomeState {
    private boolean connected, dismissed;
    boolean connected() { return connected; }
    boolean showWelcome() { return !connected && !dismissed; }
    boolean updateConnection(boolean value) {
        if (connected == value) return false;
        connected = value; dismissed = false; return true;
    }
    void continuePhotos() { if (!connected) dismissed = true; }
}
