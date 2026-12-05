package app.mosa.frame;

/** A cached album refresh must preserve the deadline of an already scheduled slide. */
final class SlideSchedule {
    private int scheduledSeconds;

    boolean update(int seconds) {
        if (seconds == scheduledSeconds) return false;
        scheduledSeconds = seconds;
        return true;
    }

    void elapsed() {
        scheduledSeconds = 0;
    }
}
