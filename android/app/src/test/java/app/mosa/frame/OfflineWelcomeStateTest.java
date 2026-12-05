package app.mosa.frame;

import org.junit.Test;
import static org.junit.Assert.*;

public class OfflineWelcomeStateTest {
    @Test public void offlineStartupPromptsEvenWhenPhotosHaveAlreadyBeenDownloaded() {
        OfflineWelcomeState state = new OfflineWelcomeState();
        assertTrue(state.showWelcome());
        state.continuePhotos();
        assertFalse(state.showWelcome());
        // Periodic failed sync, language changes and returning from Wi-Fi settings must not trap the user.
        for (int i = 0; i < 10; i++) { state.updateConnection(false); assertFalse(state.showWelcome()); }
    }
    @Test public void connectionDismissesWelcomeAndNextDisconnectionOffersHelpAgain() {
        OfflineWelcomeState state = new OfflineWelcomeState();
        state.continuePhotos(); state.updateConnection(true);
        assertTrue(state.connected()); assertFalse(state.showWelcome());
        state.updateConnection(false);
        assertTrue(state.showWelcome());
    }
    @Test public void onlineStartupDoesNotInterruptTheSlideshow() {
        OfflineWelcomeState state = new OfflineWelcomeState(); state.updateConnection(true);
        assertFalse(state.showWelcome()); state.continuePhotos(); state.updateConnection(true);
        assertFalse(state.showWelcome());
    }
}
