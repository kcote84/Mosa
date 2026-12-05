package app.mosa.frame;

/** Main-thread service queue: ordinary duplicates are ignored; urgent/reconnection requests coalesce. */
final class UpdateRequestQueue {
    static final class Request {
        final boolean forceNow, connection;
        Request(boolean forceNow, boolean connection) { this.forceNow = forceNow; this.connection = connection; }
    }
    private boolean active, pending, forceNow, connection;
    Request offer(boolean force, boolean wifi, boolean midnight) {
        if (!active) { active = true; return new Request(force, wifi); }
        if (force || wifi || midnight) { pending = true; forceNow |= force; connection |= wifi; }
        return null;
    }
    Request finish(boolean installing) {
        if (pending && !installing) {
            Request result = new Request(forceNow, connection);
            pending = forceNow = connection = false; return result;
        }
        active = pending = forceNow = connection = false; return null;
    }
}
