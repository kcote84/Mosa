package app.mosa.frame;

import java.util.LinkedHashSet;
import java.util.Set;

/** Reconcile a server-ordered album against verified local files, including files from an interrupted run. */
final class AlbumProgress {
    interface Files {
        boolean verified(String id) throws Exception;
        void fetch(String id) throws Exception;
        void checkpoint(Set<String> available, boolean initial) throws Exception;
        boolean albumChanged();
    }
    static boolean reconcile(Set<String> target, Files files) throws Exception {
        Set<String> available = new LinkedHashSet<>();
        for (String id : target) if (files.verified(id)) available.add(id);
        files.checkpoint(available, true);
        for (String id : target) {
            if (available.contains(id)) continue;
            files.fetch(id);
            available.add(id);
            files.checkpoint(available, false);
            // Always finish at least one missing photo before yielding to a burst of signals.
            if (files.albumChanged()) return false;
        }
        return true;
    }
}
