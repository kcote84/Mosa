package app.mosa.frame;

/** One sync at a time, with one trailing sync if a change arrives during a download. */
final class SyncGate {
    private boolean running, pending, changed;
    synchronized boolean begin() {
        return begin(false);
    }
    synchronized boolean begin(boolean albumSignal) {
        if (running) { pending = true; changed |= albumSignal; return false; }
        running = true; return true;
    }
    synchronized boolean finish() {
        running = false;
        boolean again = pending; pending = false; changed = false;
        return again;
    }
    synchronized boolean hasPending() { return pending; }
    synchronized boolean albumChanged() { return changed; }
}
