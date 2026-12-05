package app.mosa.frame;

import java.util.*;
import org.junit.Test;
import static org.junit.Assert.*;

public class AlbumProgressTest {
    @Test public void recoverNonPrefixFilesAndFinishDespiteRepeatedRefresh() throws Exception {
        Set<String> disk = new HashSet<>(Arrays.asList("B", "D", "removed"));
        Set<String> target = new LinkedHashSet<>(Arrays.asList("A", "B", "C", "D", "E"));
        List<Set<String>> checkpoints = new ArrayList<>();
        List<String> downloads = new ArrayList<>();
        SyncGate gate = new SyncGate();
        AlbumProgress.Files files = new AlbumProgress.Files() {
            public boolean verified(String id) { return disk.contains(id); }
            public void fetch(String id) { assertTrue(disk.add(id)); downloads.add(id); }
            public void checkpoint(Set<String> available, boolean initial) {
                checkpoints.add(new HashSet<>(available));
                for (int n = 0; n < 20; n++) assertFalse(gate.begin());
                assertFalse(gate.hasPending() && !disk.containsAll(available));
            }
            public boolean albumChanged() { return gate.albumChanged(); }
        };
        assertTrue(gate.begin());
        assertFalse(gate.begin(true));
        assertFalse(AlbumProgress.reconcile(target, files));
        assertEquals(new HashSet<>(Arrays.asList("B", "D")), checkpoints.get(0));
        assertTrue(gate.finish()); assertTrue(gate.begin());
        assertTrue(AlbumProgress.reconcile(target, files));
        int previous = 0;
        for (Set<String> checkpoint : checkpoints) {
            assertTrue(checkpoint.size() >= previous); previous = checkpoint.size();
            assertFalse(checkpoint.contains("removed"));
        }
        assertEquals(Arrays.asList("A", "C", "E"), downloads);
        target.remove("B"); gate.finish(); gate.begin();
        assertTrue(AlbumProgress.reconcile(target, files));
        assertEquals(target, checkpoints.get(checkpoints.size() - 1));
    }
}
