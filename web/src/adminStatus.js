// Keep the same contact window as the existing frame view. A contact is
// neither a guarantee of connectivity nor a receipt for any particular photo.
export const CONTACT_MINUTES = 25;
const waiting = new Set(['queued', 'received', 'checking', 'downloading', 'installing']);
const attention = new Set(['manual_required', 'retry_required', 'expired', 'error']);

function summarizeFrame(frame, enabled, now) {
  const command = frame.remoteUpdate;
  let update = command?.state;
  if (waiting.has(update) && command.expiresAt <= now) update = 'expired';
  const seen = frame.lastSeen;
  const contact = !seen ? 'never' : seen > now ? 'unknown'
    : now - seen < CONTACT_MINUTES * 60000 ? 'recent' : 'old';
  const active = enabled && frame.active;
  return {
    frame, active, contact, update,
    needsReview: Boolean(active && (contact !== 'recent' || !frame.lastSync || frame.syncError || attention.has(update)))
  };
}

export function summarizeHomes({ households, members, frames }, now) {
  const homes = households.map(home => {
    const people = members.filter(member => member.householdId === home.id);
    const devices = frames.filter(frame => frame.householdId === home.id)
      .map(frame => summarizeFrame(frame, home.active, now));
    const activePeople = people.filter(person => home.active && person.active);
    const activeFrames = devices.filter(device => device.active);
    const needsReview = Boolean(home.active && (!activePeople.length || !activeFrames.length ||
      activeFrames.some(device => device.needsReview)));
    return { home, people, devices, activePeople, activeFrames, needsReview };
  });
  const enabledFrames = homes.flatMap(item => item.activeFrames);
  return {
    homes,
    enabledHomes: homes.filter(item => item.home.active).length,
    enabledPeople: homes.reduce((count, item) => count + item.activePeople.length, 0),
    enabledFrames: enabledFrames.length,
    recent: enabledFrames.filter(device => device.contact === 'recent').length,
    review: homes.filter(item => item.needsReview)
  };
}
