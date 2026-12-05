package app.mosa.frame;

import org.junit.Test;
import static org.junit.Assert.*;

public class SlideScheduleTest {
    @Test public void offlineRetriesDoNotPostponeCurrentOrFollowingSlides() {
        SlideSchedule schedule = new SlideSchedule();
        for (int slide = 0; slide < 3; slide++) {
            assertTrue(schedule.update(60));
            // A failed sync can reload the album repeatedly, even just before a slide is due.
            for (int second = 1; second <= 60; second++) assertFalse(schedule.update(60));
            schedule.elapsed();
        }
    }

    @Test public void pauseWelcomeAndIntervalChangeReplaceOnlyTheAffectedDeadline() {
        SlideSchedule schedule = new SlideSchedule();
        assertFalse(schedule.update(0));
        assertTrue(schedule.update(60));
        assertTrue(schedule.update(30));
        assertFalse(schedule.update(30));
        assertTrue(schedule.update(0));
        assertFalse(schedule.update(0));
        assertTrue(schedule.update(30));
    }
}
