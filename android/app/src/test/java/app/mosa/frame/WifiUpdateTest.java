package app.mosa.frame;

import java.time.Instant;
import org.junit.Test;
import static org.junit.Assert.*;

public class WifiUpdateTest {
    @Test public void daytimeConnectionChecksEvenAfterTodaysSuccessfulCheck() {
        long noon = Instant.parse("2026-12-05T17:00:00Z").toEpochMilli();
        assertFalse(UpdatePolicy.due(noon, noon - 60000, noon - 60000, "America/Toronto"));
        WifiUpdateGate wifi = new WifiUpdateGate();
        assertTrue(wifi.update("wifi-at-boot", true));
        assertTrue(UpdatePolicy.connectionInstallAllowed(noon, "America/Toronto", true, 20, 0, 0));
        assertFalse(UpdatePolicy.automaticAllowed(noon, "America/Toronto", true, noon, 20, 0, 0, false));
    }
    @Test public void duplicateCapabilitiesAndOverlappingNetworksCauseOnlyOneCheck() {
        WifiUpdateGate wifi = new WifiUpdateGate();
        assertTrue(wifi.update("wifi1", true));
        for (int i=0; i<30; i++) assertFalse(wifi.update("wifi1", true));
        assertFalse(wifi.update("wifi2", true));
        assertFalse(wifi.update("wifi1", false));
        assertFalse(wifi.update("wifi2", true));
    }
    @Test public void internetUnavailableThenRestoredAndRealReconnectEachGetACheck() {
        WifiUpdateGate wifi = new WifiUpdateGate();
        assertFalse(wifi.update("wifi1", false));
        assertFalse(wifi.update("wifi1", false));
        assertTrue(wifi.update("wifi1", true));
        assertFalse(wifi.update("wifi1", false));
        assertTrue(wifi.update("wifi1", true));
        assertFalse(wifi.update("wifi1", false));
        assertTrue(wifi.update("wifi-after-reconnection", true));
    }
    @Test public void failedInstallDoesNotLoopButNewVersionOrNextDayCanRetry() {
        long noon = Instant.parse("2026-12-05T17:00:00Z").toEpochMilli();
        assertFalse(UpdatePolicy.connectionInstallAllowed(noon, "America/Toronto", true, 20, 20, noon - 60000));
        assertTrue(UpdatePolicy.connectionInstallAllowed(noon, "America/Toronto", true, 21, 20, noon - 60000));
        assertTrue(UpdatePolicy.connectionInstallAllowed(noon + 86400000L, "America/Toronto", true, 20, 20, noon));
        assertFalse(UpdatePolicy.connectionInstallAllowed(noon, "America/Toronto", false, 20, 0, 0));
        assertFalse(UpdatePolicy.connectionInstallAllowed(noon, "America/Toronto", true, 0, 0, 0));
    }
    @Test public void upToDateAndOlderPackagesNeverStartAnUpgrade() {
        assertFalse(UpdatePolicy.updateAvailable(19, 19));
        assertFalse(UpdatePolicy.updateAvailable(18, 19));
        assertFalse(UpdatePolicy.updateAvailable(0, 19));
        assertTrue(UpdatePolicy.updateAvailable(20, 19));
    }
    @Test public void reconnectWhileBusyIsNotDroppedAndDuplicatesCoalesce() {
        UpdateRequestQueue queue = new UpdateRequestQueue();
        assertNotNull(queue.offer(false, false, false));
        for (int i=0; i<20; i++) assertNull(queue.offer(false, true, false));
        UpdateRequestQueue.Request pending = queue.finish(false);
        assertNotNull(pending); assertTrue(pending.connection); assertFalse(pending.forceNow);
        assertNull(queue.finish(false)); // No self-triggered retry loop after failure or success.
    }
    @Test public void ordinaryDuplicatesDoNotQueueAndCommittedInstallDropsPendingChecks() {
        UpdateRequestQueue queue = new UpdateRequestQueue();
        assertNotNull(queue.offer(false, true, false));
        for (int i=0; i<20; i++) assertNull(queue.offer(false, false, false));
        assertNull(queue.finish(false));
        assertNotNull(queue.offer(false, true, false));
        assertNull(queue.offer(true, false, false));
        assertNull(queue.finish(true));
        assertNotNull(queue.offer(false, true, false));
    }
    @Test public void explicitUrgentRequestRemainsUrgentWhenCoalesced() {
        UpdateRequestQueue queue = new UpdateRequestQueue(); queue.offer(false, false, false);
        queue.offer(true, false, false); queue.offer(false, true, false);
        UpdateRequestQueue.Request next = queue.finish(false);
        assertTrue(next.forceNow); assertTrue(next.connection); assertNull(queue.finish(false));
    }
    @Test public void midnightDuringAnEarlierCheckRequestsOneMoreOrdinaryCheck() {
        UpdateRequestQueue queue = new UpdateRequestQueue();
        assertNotNull(queue.offer(false, false, false));
        for (int i = 0; i < 3; i++) assertNull(queue.offer(false, false, true));
        UpdateRequestQueue.Request midnight = queue.finish(false);
        assertNotNull(midnight);
        assertFalse(midnight.forceNow);
        assertFalse(midnight.connection);
        assertNull(queue.finish(false));
    }
}
